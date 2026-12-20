import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { cardRank, type Card } from '../src/game/cards.js';
import type { Ack, Command, RoomView } from '../src/protocol.js';

declare global {
  interface Window { tableTestSocket?: WebSocket; turnNotes?: number }
}

const lastView = new WeakMap<Page, RoomView>();
const viewTime = new WeakMap<Page, number>();

async function openPage(context: BrowserContext, existingPage?: Page) {
  const page = existingPage ?? await context.newPage();
  await page.addInitScript(() => {
    const NativeWebSocket = window.WebSocket;
    window.WebSocket = class extends NativeWebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        if (String(url).includes('/socket.io/')) window.tableTestSocket = this;
      }
    };
  });
  function receive(raw: string) {
    for (const packet of raw.split('\x1e')) {
      if (!packet.startsWith('42[')) continue;
      const [event, view] = JSON.parse(packet.slice(2)) as [string, RoomView];
      if (event === 'view') {
        if (lastView.get(page)?.revision !== view.revision) viewTime.set(page, Date.now());
        lastView.set(page, view);
      }
    }
  }
  page.on('websocket', socket => {
    if (socket.url().includes('/socket.io/')) socket.on('framereceived', event => receive(String(event.payload)));
  });
  page.on('response', async response => {
    if (!response.url().includes('/socket.io/') || !response.url().includes('transport=polling')) return;
    if (response.request().method() === 'GET') {
      let data: string;
      try { data = await response.text(); } catch { return; }
      receive(data);
    }
  });
  return page;
}

async function waitView(page: Page, predicate: (view: RoomView) => boolean) {
  await expect.poll(() => {
    const view = lastView.get(page);
    return !!view && !view.motion && predicate(view);
  }, { intervals: [15, 40, 80, 160], timeout: 6000 }).toBe(true);
  return lastView.get(page)!;
}

async function sendPacket(page: Page, command: Command): Promise<Ack> {
  return page.evaluate(async command => {
    const socket = window.tableTestSocket!;
    const id = 900000 + Math.floor(Math.random() * 99999);
    return await new Promise<Ack>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Socket.IO acknowledgement timed out')), 4000);
      const prefix = `43${id}`;
      function receive(event: MessageEvent) {
        const data = String(event.data);
        if (!data.startsWith(prefix)) return;
        socket.removeEventListener('message', receive);
        clearTimeout(timer);
        resolve(JSON.parse(data.slice(prefix.length))[0]);
      }
      socket.addEventListener('message', receive);
      socket.send(`42${id}${JSON.stringify(['command', command])}`);
    });
  }, command);
}

async function checkMobileWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

async function tapCards(page: Page, cards: Card[]) {
  for (const card of cards) await page.locator(`[data-card="${card}"]`).tap();
}

test('招待した4人で対戦、公開情報と権限、特殊効果中の再接続、階級交換、次のゲーム', async ({ browser, baseURL }, testInfo) => {
  // This scenario plays every turn on four traced mobile browsers, including special actions.
  test.setTimeout(330_000);
  const contexts = await Promise.all(Array.from({ length: 4 }, () =>
    browser.newContext({ ...testInfo.project.use, baseURL })));
  const pages = await Promise.all(contexts.map(context => openPage(context)));
  const [host] = pages;
  await host.goto('/');
  await host.screenshot({ path: testInfo.outputPath('welcome.png') });
  await host.getByLabel('ニックネーム').fill('あき');
  await host.getByRole('button', { name: '部屋を作る' }).tap();
  await expect(host.getByRole('heading', { name: '対戦ロビー' })).toBeVisible();
  const invite = await host.getByLabel('招待リンク').inputValue();

  for (const [index, name] of ['いお', 'うみ', 'えま'].entries()) {
    const page = pages[index + 1];
    await page.goto(invite);
    await page.getByLabel('ニックネーム').fill(name);
    await page.getByRole('button', { name: '入室する' }).tap();
    await expect(page.getByRole('heading', { name: '対戦ロビー' })).toBeVisible();
  }
  await expect(host.getByText('4 / 4 人')).toBeVisible();
  await host.getByRole('button', { name: '連盟4人制ベース' }).tap();
  await expect(pages[1].getByText('連盟4人制ベース', { exact: true })).toBeVisible();
  await host.getByRole('button', { name: 'カスタム' }).tap();
  await expect(host.getByRole('switch', { name: '階段', exact: true })).toBeChecked();
  await host.getByRole('combobox', { name: 'ジョーカー', exact: true }).selectOption('0');
  await expect(host.getByRole('switch', { name: 'スペ3返し', exact: true })).toBeDisabled();
  await expect(host.getByText('ジョーカーが1枚以上必要です。').first()).toBeVisible();
  await host.getByRole('combobox', { name: 'ベース設定' }).selectOption('basic');
  await host.getByRole('combobox', { name: 'ベース設定' }).selectOption('federation');
  for (const label of ['4止め', '7渡し', '10捨て', '12ボンバー']) {
    await host.getByRole('switch', { name: label, exact: true }).tap();
    await expect(host.getByRole('switch', { name: label, exact: true })).toBeChecked();
  }
  await expect(pages[2].getByText('12ボンバー', { exact: true }).first()).toBeVisible();
  await host.screenshot({ path: testInfo.outputPath('settings.png'), fullPage: true });
  await checkMobileWidth(host);

  await expect.poll(() => pages[1].evaluate(() => window.tableTestSocket?.readyState)).toBe(1);
  const guestLobby = await waitView(pages[1], view => !!view.settings.rules.queenBomb);
  expect((await sendPacket(pages[1], { id: 'guest_start_forbidden', revision: guestLobby.revision, action: { type: 'start' } })).ok).toBe(false);
  await host.getByRole('button', { name: '対戦を開始' }).tap();
  const first = await Promise.all(pages.map(page => waitView(page, view => view.phase === 'playing')));
  expect(first.map(view => view.you)).toEqual([0, 1, 2, 3]);
  expect(first.flatMap(view => view.hand)).toHaveLength(52);
  expect(new Set(first.flatMap(view => view.hand)).size).toBe(52);
  for (const [index, view] of first.entries()) {
    const packet = JSON.stringify(view);
    expect(view.seats.map(seat => seat.count)).toEqual([13, 13, 13, 13]);
    expect(view).not.toHaveProperty('hands');
    expect(view).not.toHaveProperty('blind');
    expect(view).not.toHaveProperty('archive');
    expect(view.plays).toEqual([]);
    if (index !== 0) expect(view.choice).toBeNull();
    for (const other of first.filter(item => item.you !== view.you)) {
      for (const card of other.hand) expect(packet).not.toContain(`"${card}"`);
    }
  }
  expect((await sendPacket(pages[1], { id: 'out_of_turn_action', revision: first[1].revision, action: { type: 'pass' } })).ok).toBe(false);
  expect((await sendPacket(host, { id: 'malformed_action_x', revision: first[0].revision, action: {
    type: 'cards', cards: ['S3', 'S3', 'S3', 'S3', 'S3'] as Card[],
  } })).ok).toBe(false);

  const initial = first[0].choice;
  if (initial?.type !== 'turn') throw new Error('Host has no starting turn');
  const firstMove = initial.moves.find(move => move.cards.length === 1 && [7, 8, 10, 12].includes(cardRank(move.cards[0]))) ??
    initial.moves.find(move => move.cards.length === 1)!;
  const command = { id: 'exact_replay_action', revision: first[0].revision, action: { type: 'play', move: firstMove.id } } satisfies Command;
  expect(await sendPacket(host, command)).toEqual({ ok: true });
  expect(await sendPacket(host, command)).toEqual({ ok: true });
  const advanced = await waitView(host, view => view.revision > command.revision);
  expect(advanced.revision).toBe(command.revision + 1);
  expect(advanced.hand).toHaveLength(12);
  expect((await sendPacket(host, { ...command, id: 'stale_action_rejected' })).ok).toBe(false);
  expect((await sendPacket(host, { ...command, action: { type: 'pass' } })).ok).toBe(false);
  await checkMobileWidth(host);

  let restored = false;
  let view = advanced;
  for (let step = 0; step < 180 && view.phase === 'playing'; step++) {
    const seat = view.turn!;
    let page = pages[seat];
    let actor = await waitView(page, update => update.revision === view.revision && update.choice !== null);
    const choice = actor.choice!;
    if (!restored && choice.type !== 'turn') {
      const priorHand = actor.hand;
      await page.close();
      const watcher = pages[seat === 0 ? 1 : 0];
      await expect(watcher.getByText(/の再接続を待っています。残り/)).toBeVisible();
      page = await openPage(contexts[seat]);
      pages[seat] = page;
      await page.goto(invite);
      actor = await waitView(page, update => update.revision === view.revision && update.choice !== null);
      expect(actor.you).toBe(seat);
      expect(actor.hand).toEqual(priorHand);
      expect(actor.choice).toEqual(choice);
      await page.screenshot({ path: testInfo.outputPath('special.png') });
      await checkMobileWidth(page);
      restored = true;
    }
    if (choice.type === 'turn') {
      const singles = choice.moves.filter(move => move.cards.length === 1);
      const chosen = singles.find(move => actor.hand.length > 1 && [7, 8, 10, 12].includes(cardRank(move.cards[0]))) ??
        singles.find(move => ![15, 16].includes(cardRank(move.cards[0])) && move.cards[0] !== 'S3') ??
        singles[0] ?? choice.moves[0];
      if (chosen) {
        await tapCards(page, chosen.cards);
        const declaration = page.getByRole('combobox', { name: '出し方を選ぶ' });
        if (await declaration.count()) await declaration.selectOption(chosen.id);
        await page.getByRole('button', { name: '出す', exact: true }).tap();
      } else await page.getByRole('button', { name: 'パス', exact: true }).tap();
    } else if (choice.type === 'bomb') {
      await page.locator('.bomb-choices button').first().tap();
    } else if (choice.type === 'four' && !choice.cards.length) {
      await page.getByRole('button', { name: '見送る' }).tap();
    } else {
      await tapCards(page, choice.cards.slice(0, choice.count));
      await page.getByRole('button', { name: choice.type === 'four' ? '4を出す' : '確定する' }).tap();
    }
    view = await waitView(pages[0], updated => updated.revision > view.revision);
  }

  expect(restored).toBe(true);
  const ranked = await Promise.all(pages.map(page => waitView(page, state => state.phase === 'results')));
  for (const [index, page] of pages.entries()) {
    await expect(page.getByRole('heading', { name: '対戦結果' })).toBeVisible();
    await expect(page.locator('.placements li')).toHaveCount(4);
    expect(ranked[index].results).toEqual(ranked[0].results);
  }
  await pages[0].screenshot({ path: testInfo.outputPath('results.png') });
  await pages[0].getByRole('button', { name: '次のゲームへ' }).tap();
  const exchanging = await Promise.all(pages.map(page => waitView(page, state => state.phase === 'exchange' && state.gameNumber === 2)));
  const opponentHands = exchanging.map(state => state.hand);
  for (const [index, page] of pages.entries()) {
    const choice = exchanging[index].choice;
    if (choice?.type !== 'exchange') throw new Error('Exchange choice was not restored');
    const selected = [...choice.cards].sort((a, b) => cardRank(b) - cardRank(a)).slice(0, choice.count);
    await tapCards(page, selected);
    await page.getByRole('button', { name: '確定する' }).tap();
    if (index < 3) {
      const ready = await waitView(page, state => !!state.seats.find(player => player.seat === index)?.exchangeReady);
      expect(ready.hand).toEqual(opponentHands[index]);
    }
  }
  const second = await Promise.all(pages.map(page => waitView(page, state => state.phase === 'playing' && state.gameNumber === 2)));
  const last = ranked[0].results?.find(placement => placement.rank === 4);
  expect(second[0].turn).toBe(last?.seat);
  expect(second[0].settings).toEqual(first[0].settings);
  expect(second.map(view => view.hand.length)).toEqual([13, 13, 13, 13]);
  await Promise.all(contexts.map(context => context.close()));
});

test('CPU3人の連続した出札・パスと通知音', async ({ page }, testInfo) => {
  await openPage(page.context(), page);
  await page.addInitScript(() => {
    window.turnNotes = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.turnNotes = (window.turnNotes ?? 0) + 1;
      start.apply(this, args);
    };
  });
  await page.goto('/');
  await page.getByLabel('ニックネーム').fill('ひとり');
  await page.getByRole('button', { name: '部屋を作る' }).tap();
  // Prevent an early eight cut from changing the order of the three CPUs.
  await page.getByRole('button', { name: 'カスタム' }).tap();
  await page.getByRole('switch', { name: '8切り' }).tap();
  await page.getByRole('button', { name: 'CPU 3人を入れて開始' }).tap();
  const starting = await waitView(page, view => view.phase === 'playing');
  await expect(page.locator('.opponent')).toHaveCount(3);
  await expect(page.getByText('あなたの番です', { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.turnNotes)).toBe(2);
  const sound = page.getByRole('button', { name: '手番の通知音' });
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await sound.tap();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  const card = page.locator('.hand-cards button:not([data-card$="8"])').first();
  expect((await card.boundingBox())?.width).toBeGreaterThanOrEqual(48);
  const name = await card.getAttribute('aria-label');
  await card.tap();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: testInfo.outputPath('selected-hand.png'), fullPage: true });
  await page.getByRole('button', { name: '出す', exact: true }).tap();
  const played = await waitView(page, view => view.revision === starting.revision + 1);
  const playedAt = viewTime.get(page)!;
  expect(played.turn).toBe(1);
  await expect(page.locator('.hand-heading')).toContainText('12枚');
  await expect(page.locator('.field-cards [role=img]')).toHaveAttribute('aria-label', name!);
  await expect(page.getByRole('button', { name: '出札履歴' })).toHaveCount(0);
  let previousAt = playedAt;
  let flight = 400;
  for (const seat of [1, 2, 3]) {
    const next = await waitView(page, v => v.revision === played.revision + seat);
    const at = viewTime.get(page)!;
    expect(at - previousAt).toBeGreaterThanOrEqual(flight + 1750);
    previousAt = at;
    flight = next.field?.seat === seat ? 400 : 0;
    if (flight) {
      await expect(page.locator('.bundle[data-depth="0"]')).toHaveAttribute('data-source', String(seat));
      await expect(page.locator('.bundle[data-depth="1"]')).toHaveCount(1);
    }
    await page.screenshot({ path: testInfo.outputPath(`cpu-${seat}.png`), scale: 'css' });
  }
  await page.waitForFunction(() => document.querySelector('[data-testid="turn-status"]')?.textContent?.includes('あなたの番です'), undefined, { timeout: 18_000 });
  expect(await page.evaluate(() => window.turnNotes)).toBe(2);
  await checkMobileWidth(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await checkMobileWidth(page);
});

test('縦画面で4方向に座り、13枚から選択して出札し、全員のパスで場を流す', async ({ browser, baseURL }, testInfo) => {
  const sizes = [[390, 844], [320, 640], [360, 740], [412, 915]];
  const contexts = await Promise.all(sizes.map(([width, height]) =>
    browser.newContext({ ...testInfo.project.use, baseURL, viewport: { width, height } })));
  try {
    const pages = await Promise.all(contexts.map(context => openPage(context)));
    const [host] = pages;
    const names = ['あき', 'はる', 'そら', 'なつ'];
    for (const [seat, page] of pages.entries()) {
      await page.goto(seat ? await host.getByLabel('招待リンク').inputValue() : '/');
      await page.getByLabel('ニックネーム').fill(names[seat]);
      await page.getByRole('button', { name: seat ? '入室する' : '部屋を作る' }).tap();
      await expect(page.getByRole('heading', { name: '対戦ロビー' })).toBeVisible();
    }
    await host.getByRole('button', { name: '対戦を開始' }).tap();
    for (const [seat, page] of pages.entries()) {
      await expect(page.locator('.hand-cards button')).toHaveCount(13);
      await checkMobileWidth(page);
      await expect(page.locator('.hand-actions .primary')).toBeInViewport({ ratio: 1 });
      const center = (await page.locator('.table-center').boundingBox())!;
      for (const [i, side] of ['left', 'across', 'right'].entries()) {
        const opponent = page.locator('.opponent.' + side);
        await expect(opponent.locator('strong')).toHaveText(names[(seat + i + 1) % 4]);
        await expect(opponent.locator('.card-back')).toHaveCount(13);
        await expect(opponent.locator('.card-face')).toHaveCount(0);
        const box = (await opponent.locator('.nameplate').boundingBox())!;
        if (side === 'left') expect(box.x + box.width).toBeLessThan(center.x);
        if (side === 'right') expect(box.x).toBeGreaterThan(center.x + center.width);
        if (side === 'across') expect(box.y + box.height).toBeLessThan(center.y);
      }
      const hand = page.locator('.hand-cards');
      expect((await hand.boundingBox())!.y).toBeGreaterThan(center.y + center.height);
      expect(await hand.locator('button').evaluateAll(cards => cards.every(card => {
        const r = card.getBoundingClientRect();
        return r.width >= 42 && r.height >= 60 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === card;
      }))).toBe(true);
    }
    const view = await waitView(host, v => v.phase === 'playing');
    const play = host.getByRole('button', { name: '出す', exact: true });
    const hand = host.locator('.hand-cards button');
    for (const index of [0, 6, 7, 12]) {
      const card = hand.nth(index);
      const y = (await card.boundingBox())!.y;
      await card.tap();
      await expect(card).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(async () => (await card.boundingBox())!.y).toBeLessThan(y - 5);
      await expect(host.locator('.hand-cards [aria-pressed=true]')).toHaveCount(1);
      await card.tap();
      await expect(play).toBeDisabled();
    }
    const chosen = view.hand.find(card => cardRank(card) !== 8)!;
    const card = host.locator(`[data-card="${chosen}"]`);
    const label = await card.getAttribute('aria-label');
    await card.tap();
    await expect(play).toBeEnabled();
    await expect(host.locator('.field-cards')).toHaveCount(0);
    await host.screenshot({ path: testInfo.outputPath('hand.png'), scale: 'css' });
    await play.tap();
    await waitView(host, v => v.revision > view.revision);
    for (const [seat, page] of pages.entries()) {
      await expect(page.locator('.field-cards [role=img]')).toHaveAttribute('aria-label', label!);
      await expect(page.locator('.field-label strong')).toHaveText(names[0]);
      const face = (await page.locator('.field-cards .card').boundingBox())!;
      expect(Math.abs(face.x + face.width / 2 - sizes[seat][0] / 2)).toBeLessThan(1);
      if (seat) await expect(page.locator('.opponent[data-seat="0"] .card-back')).toHaveCount(12);
    }
    await pages[1].screenshot({ path: testInfo.outputPath('small.png'), scale: 'css' });
    for (const seat of [1, 2, 3]) {
      await expect(pages[seat].getByTestId('turn-status')).toHaveText('あなたの番です');
      await pages[seat].getByRole('button', { name: 'パス', exact: true }).tap();
      await Promise.all(pages.map(page => expect(page.locator(`[data-seat="${seat}"] .pass-bubble`)).toHaveText('パス')));
      if (seat === 1) await pages[2].screenshot({ path: testInfo.outputPath('pass.png'), scale: 'css' });
    }
    await expect(host.locator('.sweeping .field-cards')).toBeVisible();
    await expect(host.locator('.field-label')).toContainText('場流し');
    await expect(play).toBeDisabled();
    await expect(host.locator('.field-cards')).toHaveCount(0);
    await expect(host.getByTestId('turn-status')).toHaveText('あなたの番です');
    await host.reload();
    await expect(host.getByTestId('turn-status')).toHaveText('あなたの番です');
    await expect(host.locator('.pass-bubble, .field-cards')).toHaveCount(0);
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
});
