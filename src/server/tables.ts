import { randomBytes, randomInt } from 'node:crypto';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { isIP } from 'node:net';
import express, { type Request, type Response } from 'express';
import { Server, type Socket } from 'socket.io';
import { z } from 'zod';
import { deckOf, ranks } from '../game/cards.js';
import { applyGameAction, automatedAction, choiceFor, createGame, seats, type Game, type Seat } from '../game/game.js';
import { moveLabel } from '../game/moves.js';
import { defaultSettings, normalizeRules, presetRules, ruleKeys, type RuleKey, type Settings } from '../game/rules.js';
import { motionMs, roomPattern, setLength, type Ack, type ClientEvents, type Command, type RoomView, type ServerEvents } from '../protocol.js';

type TableSocket = Socket<ClientEvents, ServerEvents, Record<string, never>, { room: Room; seat: Seat }>;
type Participant = {
  name: string;
  cpu: boolean;
  token: string | null;
  socket: TableSocket | null;
  deadline: number | null;
  receipts: Map<string, { payload: string; result: Ack }>;
};
type Room = {
  code: string;
  revision: number;
  version: number;
  host: Seat;
  players: (Participant | null)[];
  settings: Settings;
  setNumber: number;
  gameNumber: number;
  game: Game | null;
  motion?: { kind: 'deal' | 'pass' | 'clear'; seat: Seat; clear: boolean; started: number; timer: ReturnType<typeof setTimeout> };
  cpuTimer: ReturnType<typeof setTimeout> | null;
  lastActivity: number;
};

const normalizedName = z.string().max(80).transform(name => name.trim().normalize('NFC')).refine(
  name => [...name].length >= 1 && [...name].length <= 16 && !/[\p{Cc}\p{Cf}]/u.test(name),
);
const nameSchema = z.strictObject({ name: normalizedName });
const ruleSchema = z.strictObject({
  ...Object.fromEntries(ruleKeys.map(key => [key, z.boolean()])) as Record<RuleKey, z.ZodBoolean>,
  stairEffects: z.boolean().default(false),
  jokers: z.union([z.literal(0), z.literal(1), z.literal(2)]),
});
const boardSettings = z.strictObject({
  preset: z.enum(['basic', 'federation', 'custom']),
  base: z.enum(['basic', 'federation']),
  rules: ruleSchema,
});
const rankSchema = z.custom<typeof ranks[number]>(value => ranks.some(rank => rank === value));
const commandSchema = z.strictObject({
  id: z.string().regex(/^[\w-]{16,64}$/),
  revision: z.number().int().nonnegative(),
  action: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('settings'), settings: boardSettings }),
    z.strictObject({ type: z.literal('start') }),
    z.strictObject({ type: z.literal('next') }),
    z.strictObject({ type: z.literal('newSet') }),
    z.strictObject({ type: z.literal('play'), move: z.string().max(130) }),
    z.strictObject({ type: z.literal('pass') }),
    z.strictObject({ type: z.literal('cards'), cards: z.enum(deckOf(2)).array().max(4) }),
    z.strictObject({ type: z.literal('bomb'), rank: rankSchema }),
    z.strictObject({ type: z.literal('skipFour') }),
  ]),
});

function codeCookie(code: string) { return `dfg_${code}`; }
function seatToken(request: IncomingMessage, code: string) {
  const prefix = `${codeCookie(code)}=`;
  const cookie = request.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith(prefix));
  const token = cookie?.slice(prefix.length);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

function makePlayer(name: string, deadline: number | null, cpu = false): Participant {
  return { name, cpu, token: cpu ? null : randomBytes(32).toString('hex'), socket: null, deadline, receipts: new Map() };
}

function viewFor(room: Room, you: Seat): RoomView {
  const game = room.game;
  const motion = room.motion;
  const phase = motion ? 'playing' : !game ? 'lobby' : game.results ? 'results' : game.exchanges ? 'exchange' : 'playing';
  return {
    motion: motion && { kind: motion.kind, seat: motion.seat, clear: motion.clear, elapsed: Date.now() - motion.started },
    code: room.code, revision: room.revision, version: room.version, phase, you, host: room.host, settings: room.settings,
    setNumber: room.setNumber, gameNumber: room.gameNumber,
    seats: seats.flatMap(seat => {
      const player = room.players[seat];
      if (!player) return [];
      const status = game?.finished.includes(seat) ? 'valid' : game?.fouls.includes(seat) ? 'foul' :
        game?.fallen === seat ? 'downfall' : game?.passed.includes(seat) ? 'passed' : 'active';
      return [{
        seat, name: player.name, cpu: player.cpu, connected: !!player.socket || player.cpu, deadline: player.deadline,
        count: game?.hands[seat].length ?? 0, status, exchangeReady: !!game?.exchanges?.[seat].selected,
        previousRank: game?.previous.find(item => item.seat === seat)?.rank ?? null,
      }];
    }),
    hand: game?.hands[you] ?? [],
    choice: game && !motion ? choiceFor(game, you) : null,
    field: game?.top ? { cards: game.top.cards, label: moveLabel(game.top), seat: game.lead } : null,
    plays: game?.plays ?? [],
    turn: !motion && phase === 'playing' && game ? game.pending?.actor ?? game.turn : null,
    pending: motion ? null : game?.pending?.type ?? null,
    revolution: game?.revolution ?? false, back: game?.back ?? false, direction: game?.direction ?? 1,
    suitLock: game?.suitLock ?? null, numberLock: game?.numberLock ?? false,
    notices: game?.notices ?? [],
    finishedOrder: game ? [...game.finished, ...game.fouls, ...(game.fallen === null ? [] : [game.fallen])] : [],
    results: motion ? null : game?.results ?? null,
  };
}

export type TableOptions = {
  origin?: string;
  secure?: boolean;
  trustLoopbackProxy?: boolean;
  graceMs?: number;
  cpuMs?: number;
  animate?: boolean;
  sweepMs?: number;
};

export function createTables(http: HttpServer, options: TableOptions = {}) {
  const router = express.Router();
  const rooms = new Map<string, Room>();
  const graceMs = options.graceMs ?? 90_000;
  const cpuMs = options.cpuMs ?? 1350;
  const admission = new Map<string, { until: number; count: number }>();
  const connectionCounts = new Map<string, number>();

  function originAllowed(request: IncomingMessage) {
    if (request.headers['sec-fetch-site'] === 'cross-site') return false;
    const origin = request.headers.origin;
    if (!origin) return true;
    if (options.origin) return origin === options.origin;
    return origin === `http://${request.headers.host}`;
  }

  function clientAddress(request: IncomingMessage) {
    const address = request.socket.remoteAddress ?? 'unknown';
    if (!options.trustLoopbackProxy || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)) return address;
    const header = request.headers['x-forwarded-for'];
    const forwarded = typeof header === 'string' ? header.split(',').at(-1)?.trim() : undefined;
    return forwarded && isIP(forwarded) ? forwarded : address;
  }

  const io = new Server<ClientEvents, ServerEvents, Record<string, never>, { room: Room; seat: Seat }>(http, {
    serveClient: false,
    maxHttpBufferSize: 4096,
    allowRequest: (request, done) => done(null, originAllowed(request) && io.engine.clientsCount < 2200),
    connectTimeout: 5000,
    pingInterval: 12_000,
    pingTimeout: 8_000,
  });
  io.engine.on('headers', headers => { headers['cache-control'] = 'no-store'; });

  function admit(key: string) {
    const now = Date.now();
    const record = admission.get(key);
    if (record && record.until > now) {
      return ++record.count <= 30;
    }
    if (!record && admission.size >= 5000) return false;
    admission.set(key, { count: 1, until: now + 60_000 });
    return true;
  }

  function bindCookie(response: Response, room: Room, token: string) {
    response.cookie(codeCookie(room.code), token, { httpOnly: true, secure: options.secure, sameSite: 'strict', path: '/', maxAge: 8 * 60 * 60 * 1000 });
    response.json({ code: room.code });
  }

  function publish(room: Room, changed = true, delay = cpuMs) {
    if (changed) room.version++;
    for (const player of room.players) {
      if (player?.socket?.connected) player.socket.emit('view', viewFor(room, player.socket.data.seat));
    }
    scheduleCpu(room, delay);
  }

  function apply(room: Room, seat: Seat, command: Command['action']): Ack {
    const fail = (error: string): Ack => ({ ok: false, error });
    if (room.motion) return fail('演出が終わるまでお待ちください。');
    if (command.type === 'settings' || command.type === 'start' || command.type === 'next' || command.type === 'newSet') {
      if (seat !== room.host) return fail('ホストだけが操作できます。');
      if (command.type === 'settings' && !room.game) {
        const { preset, base, rules } = command.settings;
        room.settings = preset === 'custom'
          ? { preset, base, rules: normalizeRules(rules) }
          : { preset, base: preset, rules: presetRules(preset) };
      } else if (command.type === 'start' && !room.game) {
        if (room.players.some(player => player && !player.cpu && !player.socket)) return fail('参加者の再接続を待っています。');
        room.players = room.players.map((player, index) => player ?? makePlayer(`CPU ${index + 1}`, null, true));
        room.gameNumber = 1;
        room.game = createGame(room.settings.rules, [], randomInt);
      } else if (command.type === 'next' && room.game?.results && room.gameNumber < setLength) {
        room.game = createGame(room.settings.rules, room.game.results, randomInt, room.game.blind);
        room.gameNumber++;
      } else if (command.type === 'newSet' && room.game?.results) {
        room.game = null;
        room.gameNumber = 0;
        room.setNumber++;
        room.players = room.players.map(player => player?.cpu ? null : player);
      } else return fail('現在はこの操作を行えません。');
      room.revision++;
      return { ok: true };
    }
    if (!room.game) {
      return fail('対戦の準備中です。');
    }
    const game = applyGameAction(room.game, seat, command);
    if (!game) return fail('手番や選択を確認してください。');
    const dealt = game.plays.length > room.game.plays.length;
    const clear = game.pile !== room.game.pile;
    if (options.animate !== false && (dealt || clear || command.type === 'pass')) {
      const kind = dealt ? 'deal' : command.type === 'pass' ? 'pass' : 'clear';
      const flight = dealt ? motionMs.deal : 0;
      const hold = clear || game.results ? motionMs.read : kind === 'pass' ? motionMs.pass : 0;
      // A single room timer gates commands, notifications and CPU scheduling on every device.
      const timer = setTimeout(() => {
        room.motion = undefined;
        publish(room, true, clear ? 600 : Math.max(0, motionMs.read - hold));
      }, flight + hold + (clear ? motionMs.sweep : 0));
      timer.unref();
      room.motion = { kind, seat, clear, started: Date.now(), timer };
    }
    if (!game.exchanges) room.revision++;
    room.game = game;
    return { ok: true };
  }

  function scheduleCpu(room: Room, delay = cpuMs) {
    if (room.motion || room.cpuTimer) return;
    const game = room.game;
    if (!game || game.results) return;
    const eligible = (seat: Seat) => room.players[seat]?.cpu && (!game.exchanges || !game.exchanges[seat].selected);
    const actor = game.exchanges ? seats.find(eligible) : game.pending?.actor ?? game.turn;
    if (actor === undefined || !eligible(actor)) return;
    room.cpuTimer = setTimeout(() => {
      room.cpuTimer = null;
      if (room.game !== game) {
        scheduleCpu(room);
        return;
      }
      const action = automatedAction(game, actor);
      if (action && apply(room, actor, action).ok) publish(room);
    }, delay);
    room.cpuTimer.unref();
  }

  function expire(room: Room, now: number) {
    let changed = false;
    for (const seat of seats) {
      const player = room.players[seat];
      if (player?.deadline && player.deadline <= now) {
        changed = true;
        if (room.game) {
          player.cpu = true;
          player.token = null;
          player.deadline = null;
          player.receipts.clear();
        } else room.players[seat] = null;
      }
    }
    if (!changed) return;
    const replacement = seats.find(seat => room.players[seat] && !room.players[seat]!.cpu && room.players[seat]!.socket) ??
      seats.find(seat => room.players[seat] && !room.players[seat]!.cpu);
    if ((!room.players[room.host] || room.players[room.host]?.cpu) && replacement !== undefined) room.host = replacement;
    if (!room.game) room.revision++;
    if (replacement === undefined) remove(room);
    else publish(room);
  }

  function remove(room: Room) {
    rooms.delete(room.code);
    if (room.motion) clearTimeout(room.motion.timer);
    if (room.cpuTimer) clearTimeout(room.cpuTimer);
    room.cpuTimer = null;
    for (const player of room.players) player?.socket?.disconnect();
  }

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (now - room.lastActivity > 6 * 60 * 60 * 1000) remove(room);
      else expire(room, now);
    }
    for (const [key, value] of admission) if (value.until <= now) admission.delete(key);
  }, options.sweepMs ?? 1000);
  sweep.unref();

  router.get('/health', (_request, response) => { response.json({ ok: true }); });
  router.use('/api', (request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    if (!originAllowed(request)) { response.status(403).json({ error: 'この接続元からは操作できません。' }); return; }
    if (!admit(clientAddress(request))) { response.status(429).json({ error: '少し待ってからお試しください。' }); return; }
    next();
  }, express.json({ limit: '1kb' }));

  function readName(request: Request, response: Response) {
    const parsed = nameSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'ニックネームを1〜16文字で入力してください。' });
      return null;
    }
    return parsed.data.name;
  }

  router.post('/api/rooms', (request, response) => {
    const name = readName(request, response);
    if (!name) return;
    if (rooms.size >= 500) { response.status(503).json({ error: '部屋が混み合っています。' }); return; }
    let code = randomBytes(8).toString('hex');
    while (rooms.has(code)) code = randomBytes(8).toString('hex');
    const host = makePlayer(name, Date.now() + graceMs);
    const room: Room = {
      code, revision: 0, version: 0, host: 0, players: [host, null, null, null], settings: defaultSettings(),
      setNumber: 1, gameNumber: 0, game: null, cpuTimer: null, lastActivity: Date.now(),
    };
    rooms.set(code, room);
    bindCookie(response, room, host.token!);
  });
  router.post('/api/rooms/:code/join', (request, response) => {
    const { code } = request.params;
    const name = readName(request, response);
    if (!name) return;
    const room = roomPattern.test(code) ? rooms.get(code) : undefined;
    if (room) expire(room, Date.now());
    if (!room || !rooms.has(code)) { response.status(404).json({ error: '部屋が見つかりません。新しい招待リンクを確認してください。' }); return; }
    const token = seatToken(request, code);
    const existing = token && room.players.find(player => player?.token === token);
    if (existing) { bindCookie(response, room, token); return; }
    const vacant = room.players.indexOf(null);
    if (room.game || vacant === -1) {
      response.status(409).json({ error: room.game ? 'この部屋では対戦が始まっています。' : '部屋は満席です。' }); return;
    }
    const player = makePlayer(name, Date.now() + graceMs);
    room.players[vacant] = player;
    room.revision++;
    room.lastActivity = Date.now();
    bindCookie(response, room, player.token!);
    publish(room);
  });

  router.use('/api', (error: unknown, _request: Request, response: Response, _next: express.NextFunction) => {
    const status = error && typeof error === 'object' && 'status' in error && error.status === 413 ? 413 : 400;
    response.status(status).json({ error: '入力の形式またはサイズを確認してください。' });
  });

  io.use((socket, next) => {
    const code: unknown = socket.handshake.auth?.code;
    if (typeof code !== 'string' || !roomPattern.test(code)) return next(new Error('INVALID'));
    const room = rooms.get(code);
    if (room) expire(room, Date.now());
    if (!room || !rooms.has(code)) return next(new Error('MISSING'));
    const token = seatToken(socket.request, code);
    const seat = token ? seats.find(candidate => room.players[candidate]?.token === token) : undefined;
    if (seat === undefined) return next(new Error('SEAT'));
    const address = clientAddress(socket.request);
    if ((connectionCounts.get(address) ?? 0) >= 32) return next(new Error('LIMIT'));
    socket.data = { room, seat };
    next();
  });

  io.on('connection', socket => {
    const { room, seat } = socket.data;
    const player = room.players[seat]!;
    const address = clientAddress(socket.request);
    connectionCounts.set(address, (connectionCounts.get(address) ?? 0) + 1);
    const previous = player.socket;
    player.socket = socket;
    player.deadline = null;
    room.lastActivity = Date.now();
    previous?.disconnect();
    publish(room);

    let windowEnd = Date.now() + 1000;
    let packets = 0;
    socket.on('command', (input, reply) => {
      if (typeof reply !== 'function') return;
      if (player.socket !== socket || !rooms.has(room.code)) return reply({ ok: false, error: 'この席には接続していません。' });
      if (Date.now() > windowEnd) { windowEnd = Date.now() + 1000; packets = 0; }
      if (++packets > 16) return reply({ ok: false, error: '操作の間隔を空けてください。' });
      const parsed = commandSchema.safeParse(input);
      if (!parsed.success) return reply({ ok: false, error: '操作の形式が正しくありません。' });
      const command: Command = parsed.data;
      const payload = JSON.stringify(command);
      const receipt = player.receipts.get(command.id);
      if (receipt) return reply(receipt.payload === payload ? receipt.result : { ok: false, error: '操作IDが重複しています。' });
      if (command.revision !== room.revision) {
        socket.emit('view', viewFor(room, seat));
        return reply({ ok: false, error: '対戦が進みました。最新の手番を確認してください。' });
      }
      const result = apply(room, seat, command.action);
      player.receipts.set(command.id, { payload, result });
      if (player.receipts.size > 64) player.receipts.delete(player.receipts.keys().next().value!);
      if (result.ok) {
        room.lastActivity = Date.now();
        publish(room);
      }
      reply(result);
    });

    socket.on('disconnect', () => {
      const count = (connectionCounts.get(address) ?? 1) - 1;
      if (count) connectionCounts.set(address, count);
      else connectionCounts.delete(address);
      if (player.socket !== socket || !rooms.has(room.code)) return;
      player.socket = null;
      player.deadline = Date.now() + graceMs;
      publish(room);
    });
  });

  http.on('close', () => {
    clearInterval(sweep);
    for (const room of rooms.values()) remove(room);
  });
  return { router, io };
}
