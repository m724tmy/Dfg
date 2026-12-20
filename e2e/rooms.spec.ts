import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import express from 'express';
import { io, type Socket } from 'socket.io-client';
import { expect, test } from '@playwright/test';
import { cardRank } from '../src/game/cards.js';
import type { Ack, ClientEvents, RoomAction, RoomView, ServerEvents } from '../src/protocol.js';
import { createTables, type TableOptions } from '../src/server/tables.js';
import { presetRules } from '../src/game/rules.js';

type Client = Socket<ServerEvents, ClientEvents>;
type Player = { socket: Client; view?: RoomView };

async function harness(options: TableOptions = {}) {
  const app = express();
  const http = createServer(app);
  const tables = createTables(http, { animate: false, ...options });
  app.use(tables.router);
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const address = http.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start');
  const origin = `http://127.0.0.1:${address.port}`;
  const sockets: Client[] = [];

  function client(code: string, cookie?: string): Player {
    const socket: Client = io(origin, {
      auth: { code }, transports: ['websocket'], reconnection: false, autoConnect: false,
      extraHeaders: cookie ? { Cookie: cookie } : {},
    });
    const player: Player = { socket };
    socket.on('view', view => { player.view = view; });
    sockets.push(socket);
    return player;
  }

  async function enter(name: string, code?: string) {
    const response = await fetch(`${origin}/api/rooms${code ? `/${code}/join` : ''}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
    });
    expect(response.ok).toBe(true);
    const body: { code: string } = await response.json();
    const header = response.headers.get('set-cookie')!;
    expect(header).toContain('HttpOnly');
    expect(header).toContain('SameSite=Strict');
    const cookie = header.split(';')[0];
    const player = client(body.code, cookie);
    player.socket.connect();
    await waitForView(player, () => true);
    return { ...body, cookie, player };
  }

  async function close() {
    for (const client of sockets) client.disconnect();
    await tables.io.close();
  }

  return { origin, enter, client, close };
}

async function waitForView(player: Player, predicate: (view: RoomView) => boolean): Promise<RoomView> {
  if (player.view && predicate(player.view)) return player.view;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      player.socket.off('view', receive);
      reject(new Error('Expected table state did not arrive'));
    }, 5000);
    function receive(view: RoomView) {
      if (!predicate(view)) return;
      clearTimeout(timer);
      player.socket.off('view', receive);
      resolve(view);
    }
    player.socket.on('view', receive);
  });
}

function emit(player: Player, action: RoomAction): Promise<Ack> {
  return player.socket.timeout(3000).emitWithAck('command', {
    id: randomUUID(), revision: player.view!.revision, action,
  });
}

test('無関係な端末を拒否し、復帰期限内は同じ手札、期限後はCPUと新ホストに引き継ぐ', async () => {
  const server = await harness({ graceMs: 1300, sweepMs: 20, cpuMs: 15 });
  try {
    const { code, player: host, cookie } = await server.enter('ホスト');
    const { player: guest } = await server.enter('ゲスト', code);
    const unauthorized = server.client(code);
    const error = new Promise<Error>(resolve => unauthorized.socket.once('connect_error', resolve));
    unauthorized.socket.connect();
    expect((await error).message).toBe('SEAT');

    const crossOrigin = await fetch(`${server.origin}/api/rooms`, {
      method: 'POST', headers: { Origin: 'https://example.invalid', 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '第三者' }),
    });
    expect(crossOrigin.status).toBe(403);
    const badName = await fetch(`${server.origin}/api/rooms`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '\u0000' }),
    });
    expect(badName.status).toBe(400);

    await waitForView(host, view => view.seats.length === 2);
    expect(await emit(host, { type: 'start' })).toEqual({ ok: true });
    const original = await waitForView(host, view => view.phase === 'playing');
    host.socket.disconnect();
    await waitForView(guest, view => !!view.seats[0].deadline);
    const resumed = server.client(code, cookie);
    resumed.socket.connect();
    const restored = await waitForView(resumed, view => view.phase === 'playing');
    expect(restored.you).toBe(0);
    expect(restored.hand).toEqual(original.hand);
    expect(restored.choice).toEqual(original.choice);
    resumed.socket.disconnect();

    const replaced = await waitForView(guest, view => view.host === 1 && view.seats[0].cpu);
    expect(replaced.seats[0].deadline).toBeNull();
    await waitForView(guest, view => view.seats[0].count < 13);
    const late = server.client(code, cookie);
    const rejected = new Promise<Error>(resolve => late.socket.once('connect_error', resolve));
    late.socket.connect();
    expect((await rejected).message).toBe('SEAT');
  } finally {
    await server.close();
  }
});

test('4ゲームの設定固定、同じ席での階級引き継ぎ、新セットの設定変更', async () => {
  const server = await harness();
  try {
    const { code, player: host } = await server.enter('あき');
    const players = [host];
    for (const name of ['いお', 'うみ', 'えま']) players.push((await server.enter(name, code)).player);
    await waitForView(host, view => view.seats.length === 4);
    expect(await emit(host, { type: 'settings', settings: {
      preset: 'federation', base: 'federation', rules: presetRules('federation'),
    } })).toEqual({ ok: true });
    expect(await emit(host, { type: 'start' })).toEqual({ ok: true });
    let state = await waitForView(host, view => view.phase === 'playing');
    let previous = state.results;
    for (let number = 1; number <= 4; number++) {
      expect(state.gameNumber).toBe(number);
      expect(state.settings.preset).toBe('federation');
      if (previous) {
        expect(state.phase).toBe('exchange');
        for (const player of players) {
          const view = await waitForView(player, view => view.gameNumber === number && view.choice?.type === 'exchange');
          const choice = view.choice!;
          if (choice.type !== 'exchange') throw new Error('Expected simultaneous exchange');
          const cards = [...choice.cards].sort((a, b) => cardRank(b) - cardRank(a)).slice(0, choice.count);
          expect(await emit(player, { type: 'cards', cards })).toEqual({ ok: true });
        }
        state = await waitForView(host, view => view.phase === 'playing' && view.gameNumber === number);
        expect(state.turn).toBe(previous.find(result => result.rank === 4)?.seat);
      } else {
        expect((await emit(host, { type: 'settings', settings: {
          preset: 'basic', base: 'basic', rules: presetRules('basic'),
        } })).ok).toBe(false);
      }
      for (let moves = 0; moves < 250 && state.phase === 'playing'; moves++) {
        const revision = state.revision;
        const player = players[state.turn!];
        const view = await waitForView(player, view => view.revision === revision);
        const choice = view.choice;
        if (choice?.type !== 'turn') throw new Error('Expected a turn');
        const move = [...choice.moves].sort((first, second) => second.cards.length - first.cards.length)[0];
        await delay(70);
        expect(await emit(player, move ? { type: 'play', move: move.id } : { type: 'pass' })).toEqual({ ok: true });
        state = await waitForView(host, view => view.revision > revision);
      }
      expect(state.phase).toBe('results');
      expect(state.results?.map(result => result.seat).sort()).toEqual([0, 1, 2, 3]);
      previous = state.results;
      if (number < 4) {
        expect(await emit(host, { type: 'next' })).toEqual({ ok: true });
        state = await waitForView(host, view => view.gameNumber === number + 1);
      }
    }
    expect((await emit(host, { type: 'next' })).ok).toBe(false);
    expect(await emit(host, { type: 'newSet' })).toEqual({ ok: true });
    const lobby = await waitForView(host, view => view.phase === 'lobby');
    expect(lobby.setNumber).toBe(2);
    expect(lobby.seats.map(seat => seat.seat)).toEqual([0, 1, 2, 3]);
    expect(await emit(host, { type: 'settings', settings: {
      preset: 'basic', base: 'basic', rules: presetRules('basic'),
    } })).toEqual({ ok: true });
    await waitForView(host, view => view.settings.preset === 'basic');
    expect(await emit(host, { type: 'start' })).toEqual({ ok: true });
    const fresh = await waitForView(host, view => view.phase === 'playing' && view.setNumber === 2);
    expect(fresh.turn).toBe(0);
    expect(fresh.seats.every(seat => seat.previousRank === null)).toBe(true);
  } finally {
    await server.close();
  }
});
