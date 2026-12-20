import { describe, expect, it } from 'vitest';
import { cardRank, deckOf, type Card } from '../src/game/cards.js';
import {
  applyGameAction, automatedAction, choiceFor, createGame, isFoul, seats,
  type Game, type GameAction, type Placement, type Seat,
} from '../src/game/game.js';
import { effectiveReverse, type Move } from '../src/game/moves.js';
import { disabledRules, normalizeRules, presetRules, type Rules } from '../src/game/rules.js';

const basic = presetRules('basic');
const federation = presetRules('federation');
const previous: Placement[] = seats.map((seat, rank) => ({ seat, rank: rank + 1, reason: 'valid' }));
const defaultHands: Card[][] = [['S3', 'S4', 'S7'], ['H3', 'H4', 'H7'], ['D3', 'D4', 'D7'], ['C3', 'C4', 'C7']];

function fixture(hands: Card[][] = defaultHands, rules: Partial<Rules> = {}, placements: Placement[] = []) {
  const game = createGame({ ...basic, ...rules, exchange: false }, placements, () => 0);
  game.hands = hands.map(hand => [...hand]);
  game.blind = [];
  game.archive = deckOf(game.rules.jokers).filter(card => !hands.some(hand => hand.includes(card)));
  game.turn = 0;
  return game;
}

function apply(game: Game, seat: Seat, action: GameAction): Game {
  const result = applyGameAction(game, seat, action);
  if (!result) throw new Error(`Seat ${seat} could not perform ${JSON.stringify(action)}`);
  return result;
}

function findMove(game: Game, seat: Seat, cards: Card[], kind: Move['kind'] = 'group') {
  const choice = choiceFor(game, seat);
  return choice?.type === 'turn' ? choice.moves.find(move => move.kind === kind && move.cards.length === cards.length &&
    move.cards.every(card => cards.includes(card))) : undefined;
}

function play(game: Game, seat: Seat, cards: Card[], kind: Move['kind'] = 'group') {
  const move = findMove(game, seat, cards, kind);
  if (!move) throw new Error(`Seat ${seat} could not play ${cards}`);
  return apply(game, seat, { type: 'play', move: move.id });
}

function expectConservation(game: Game) {
  const all = [...game.hands.flat(), ...game.archive, ...game.blind, ...game.table];
  expect(all.sort()).toEqual(deckOf(game.rules.jokers).sort());
}

function seeded(seed: number) {
  return (max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % max;
  };
}

function fullGame(game: Game, index = 0) {
  for (let steps = 0; steps < 350 && !game.results; steps++) {
    const seat = game.exchanges ? seats.find(candidate => choiceFor(game, candidate))! : game.pending?.actor ?? game.turn;
    const action = automatedAction(game, seat);
    expect(action, `action after ${steps} steps in game ${index}`).not.toBeNull();
    game = apply(game, seat, action!);
    expectConservation(game);
  }
  expect(game.results?.map(item => item.rank)).toEqual([1, 2, 3, 4]);
  expect(game.results?.map(item => item.seat).sort()).toEqual([...seats]);
  return game;
}

describe('基本対戦', () => {
  it.each([0, 1, 2] as const)('ジョーカー %i 枚を含めて4人に13枚ずつ配る', jokers => {
    const game = createGame({ ...basic, jokers }, [], seeded(34));
    expect(game.hands.map(hand => hand.length)).toEqual([13, 13, 13, 13]);
    expect(game.blind).toHaveLength(jokers);
    expect(game.blind.every(card => cardRank(card) !== 16)).toBe(true);
    expectConservation(game);
    fullGame(game);
  });
  it('別の手番、場が空のパス、不所持の手、枚数違いと同値を拒否する', () => {
    let game = fixture([['S3', 'S4', 'S6'], ['H3', 'D3', 'H4', 'H5'], ['D4', 'C4'], ['C3', 'C5']]);
    expect(applyGameAction(game, 0, { type: 'pass' })).toBeNull();
    expect(applyGameAction(game, 1, { type: 'play', move: 'group:H3' })).toBeNull();
    expect(applyGameAction(game, 0, { type: 'play', move: 'group:C15' })).toBeNull();
    game = play(game, 0, ['S4']);
    expect(findMove(game, 1, ['H4'])).toBeUndefined();
    expect(findMove(game, 1, ['H3', 'D3'])).toBeUndefined();
    expect(findMove(game, 1, ['H5'])).toBeDefined();
  });
  it.each([false, true])('スルーパス %s', throughPass => {
    let game = fixture([['S3', 'S9'], ['H5', 'H10'], ['D4', 'D6'], ['C3', 'C11']], { throughPass });
    game = play(game, 0, ['S3']);
    game = apply(game, 1, { type: 'pass' });
    game = play(game, 2, ['D4']);
    game = apply(game, 3, { type: 'pass' });
    game = apply(game, 0, { type: 'pass' });
    if (throughPass) {
      expect(game.turn).toBe(1);
      expect(findMove(game, 1, ['H5'])).toBeDefined();
    } else {
      expect(game.top).toBeNull();
      expect(game.turn).toBe(2);
    }
  });
  it.each([false, true])('ジョーカー代用 %s', wild => {
    const game = fixture([['S6', 'S7', 'JK1'], ...defaultHands.slice(1)], { wild, stairs: true });
    expect(findMove(game, 0, ['S6', 'JK1']) !== undefined).toBe(wild);
    expect(findMove(game, 0, ['S6', 'S7', 'JK1'], 'stair') !== undefined).toBe(wild);
    expect(findMove(game, 0, ['JK1'])?.ranks).toEqual([16]);
  });
  it.each([false, true])('階段 %s', stairs => {
    const game = fixture([['S3', 'S4', 'S5', 'S14', 'S15', 'H6'], ...defaultHands.slice(1)], { stairs });
    expect(findMove(game, 0, ['S3', 'S4', 'S5'], 'stair') !== undefined).toBe(stairs);
    expect(findMove(game, 0, ['S3', 'S14', 'S15'], 'stair')).toBeUndefined();
    expect(findMove(game, 0, ['S4', 'S5', 'H6'], 'stair')).toBeUndefined();
    expect(findMove(game, 0, ['S3', 'S4'], 'stair')).toBeUndefined();
  });
  it('代用先が複数あれば最強の階段を自動選択し、同ランク出しも選べる', () => {
    const game = fixture([['S14', 'S15', 'JK1', 'JK2'], ...defaultHands.slice(1)], federation);
    expect(findMove(game, 0, ['S14', 'S15', 'JK1'], 'stair')?.ranks).toEqual([14, 15, 16]);
    expect(findMove(game, 0, ['S14', 'JK1', 'JK2'], 'stair')?.ranks).toEqual([14, 15, 16]);
    expect(findMove(game, 0, ['S14', 'JK1', 'JK2'])?.ranks).toEqual([14]);
  });
});

describe('出札履歴', () => {
  it('場が流れても出札順を保ち、非公開の10捨てを載せない', () => {
    let game = fixture([['S3', 'S6', 'S10', 'S15'], ['H4', 'H6'], ['D7'], ['C7']], { tenDiscard: true });
    game = play(game, 0, ['S3']);
    game = play(game, 1, ['H4']);
    for (const seat of [2, 3, 0] as const) game = apply(game, seat, { type: 'pass' });
    expect(game.top).toBeNull();
    game = play(game, 1, ['H6']);
    game = apply(game, 2, { type: 'pass' });
    game = apply(game, 3, { type: 'pass' });
    game = play(game, 0, ['S10']);
    game = apply(game, 0, { type: 'cards', cards: ['S15'] });
    expect(game.plays.map(({ pile, seat, cards }) => ({ pile, seat, cards }))).toEqual([
      { pile: 1, seat: 0, cards: ['S3'] }, { pile: 1, seat: 1, cards: ['H4'] },
      { pile: 2, seat: 1, cards: ['H6'] }, { pile: 2, seat: 0, cards: ['S10'] },
    ]);
    expect(game.archive).toContain('S15');
    expectConservation(game);
  });

  it('8切りに応じた4止めを同じ場の最後の出札として記録する', () => {
    let game = fixture([['S8', 'S6'], ['H4', 'H6'], ['D7'], ['C7']], { fourStop: true });
    game = play(game, 0, ['S8']);
    game = apply(game, 1, { type: 'cards', cards: ['H4'] });
    expect(game.top).toBeNull();
    expect(game.plays.map(item => [item.pile, item.cards])).toEqual([[1, ['S8']], [1, ['H4']]]);
    expect(game.plays.at(-1)?.label).toBe('4止め');
    expect(game.turn).toBe(1);
    expectConservation(game);
  });
});

describe('連盟ルール', () => {
  it.each([false, true])('革命と革命返し %s', revolution => {
    const hands: Card[][] = [['S9', 'H9', 'D9', 'C9', 'S14'], ['S6', 'H6', 'D6', 'C6', 'H14'], ['S4'], ['D4']];
    let game = play(fixture(hands, { revolution }), 0, hands[0].slice(0, 4));
    expect(game.revolution).toBe(revolution);
    expect(Boolean(findMove(game, 1, hands[1].slice(0, 4)))).toBe(revolution);
    if (revolution) {
      game = play(game, 1, hands[1].slice(0, 4));
      expect(game.revolution).toBe(false);
    }
  });
  it.each([false, true])('8切り %s、代用は発動し階段は対象外', eightCut => {
    const game = fixture([['S6', 'S7', 'S8', 'JK1'], ...defaultHands.slice(1)], { eightCut, stairs: true });
    expect(!play(game, 0, ['S8', 'JK1']).top).toBe(eightCut);
    expect(play(game, 0, ['S6', 'S7', 'S8'], 'stair').top).not.toBeNull();
  });
  it.each([false, true])('スペ3返し %s、縛りと革命に関係なく単体ジョーカーを返す', spadeThree => {
    let game = fixture([['H4', 'JK1'], ['S3', 'JK2', 'H6'], ['D6'], ['C6']], { spadeThree, jokers: 2 });
    game.revolution = true;
    game = play(game, 0, ['JK1']);
    game.suitLock = ['H'];
    expect(findMove(game, 1, ['JK2'])).toBeUndefined();
    expect(Boolean(findMove(game, 1, ['S3']))).toBe(spadeThree);
    if (spadeThree) expect(play(game, 1, ['S3']).top).toBeNull();
  });
  it.each([false, true])('スート縛り %s、同一構成にジョーカーで補完できる', suitLock => {
    let game = fixture([['H3', 'S3', 'S7'], ['H4', 'S4', 'H7'], ['D5', 'S5', 'JK1'], ['C3', 'C4']], { suitLock });
    game = play(game, 0, ['H3', 'S3']);
    game = play(game, 1, ['H4', 'S4']);
    expect(game.suitLock).toEqual(suitLock ? ['H', 'S'] : null);
    expect(findMove(game, 2, ['S5', 'JK1'])).toBeDefined();
    expect(Boolean(findMove(game, 2, ['D5', 'JK1']))).toBe(!suitLock);
  });
  it('代用ジョーカーは新規スート縛りを発生させない', () => {
    let game = fixture([['H3', 'S3', 'S7'], ['H4', 'JK1', 'H7'], ['D5'], ['C4']], { suitLock: true });
    game = play(game, 0, ['H3', 'S3']);
    game = play(game, 1, ['H4', 'JK1']);
    expect(game.suitLock).toBeNull();
  });
  it.each([false, true])('反則上がり %s、反則の場合でも札は場に残る', foul => {
    const game = play(fixture([['S15'], ['H3', 'JK1'], ['D3'], ['C3']], { foul }), 0, ['S15']);
    expect(game.fouls).toEqual(foul ? [0] : []);
    expect(game.finished).toEqual(foul ? [] : [0]);
    expect(game.top?.cards).toEqual(['S15']);
    expect(findMove(game, 1, ['JK1'])).toBeDefined();
  });
  it.each([
    { cards: ['S3'], reversed: false, expected: true },
    { cards: ['S8'], reversed: false, expected: true },
    { cards: ['S6', 'S7', 'S8'], reversed: false, expected: false },
    { cards: ['H3', 'D3'], reversed: true, expected: true },
    { cards: ['H3', 'D3', 'C3', 'S3'], reversed: false, expected: false },
    { cards: ['H15', 'D15', 'C15', 'S15'], reversed: true, expected: false },
    { cards: ['H3', 'JK1'], reversed: false, expected: true },
  ] as { cards: Card[]; reversed: boolean; expected: boolean }[])('判定は出す前の状態を使う $cards $reversed', ({ cards, reversed, expected }) => {
    const game = fixture([cards, ['H7'], ['D7'], ['C7']], federation);
    game.revolution = reversed;
    const move = findMove(game, 0, cards, cards.length === 3 ? 'stair' : 'group')!;
    expect(isFoul(game, move)).toBe(expected);
    expect(play(game, 0, cards, move.kind).fouls.includes(0)).toBe(expected);
  });
  it.each([false, true])('都落ち %s、反則上がりは有効上がりに数えない', downfall => {
    const game = fixture([['S15'], ['H5'], ['D6'], ['C7']], { foul: true, downfall }, [
      { seat: 3, rank: 1, reason: 'valid' },
    ]);
    game.revolution = false;
    const foulPlayed = play(game, 0, ['S15']);
    expect(foulPlayed.fallen).toBeNull();
    let flow = apply(foulPlayed, 1, { type: 'pass' });
    flow = apply(flow, 2, { type: 'pass' });
    flow = apply(flow, 3, { type: 'pass' });
    flow = play(flow, 1, ['H5']);
    expect(flow.fallen).toBe(downfall ? 3 : null);
    if (downfall) expect(flow.results?.map(item => [item.seat, item.reason])).toEqual([[1, 'valid'], [2, 'last'], [3, 'downfall'], [0, 'foul']]);
  });
  it('都落ちの後に反則が発生しても都落ちの席が繰り上がる', () => {
    let game = fixture([['S4'], ['H15'], ['D6', 'D7'], ['C7']], { foul: true, downfall: true }, [
      { seat: 3, rank: 1, reason: 'valid' },
    ]);
    game = play(game, 0, ['S4']);
    expect(game.fallen).toBe(3);
    game = play(game, 1, ['H15']);
    expect(game.results?.map(item => item.seat)).toEqual([0, 2, 3, 1]);
    expectConservation(game);
  });
  it.each([false, true])('階級交換 %s、下位の最強札は必須で、同時に交換する', exchange => {
    let game = createGame({ ...federation, exchange }, previous, seeded(2));
    const original = structuredClone(game.hands);
    expect(game.turn).toBe(3);
    expect(Boolean(game.exchanges)).toBe(exchange);
    if (!exchange) return;
    const lower = [...game.hands[3]].sort((a, b) => cardRank(a) - cardRank(b)).slice(0, 2);
    expect(applyGameAction(game, 3, { type: 'cards', cards: lower })).toBeNull();
    for (const seat of [0, 3, 1] as const) {
      const action = automatedAction(game, seat)!;
      game = apply(game, seat, action);
      expect(game.hands).toEqual(original);
      expect(choiceFor(game, seat)).toBeNull();
    }
    game = apply(game, 2, automatedAction(game, 2)!);
    expect(game.exchanges).toBeNull();
    expect(game.hands.map(hand => hand.length)).toEqual([13, 13, 13, 13]);
    expect(game.hands[0].filter(card => original[3].includes(card))).toHaveLength(2);
    expect(game.hands[1].filter(card => original[2].includes(card))).toHaveLength(1);
    expectConservation(game);
  });
  it.each([
    ['strongestStair', ['S14', 'S15', 'JK1'], 'stair'],
    ['jokerPair', ['JK1', 'JK2'], 'group'],
    ['sixCards', ['S9', 'H9', 'D9', 'C9', 'JK1', 'JK2'], 'group'],
  ] as const)('%s の場流しを切り替えられる', (setting, cards, kind) => {
    for (const enabled of [false, true]) {
      const game = fixture([[...cards, 'S4'], ['H4'], ['D4'], ['C4']], { ...federation, [setting]: enabled });
      const next = play(game, 0, [...cards], kind);
      expect(!next.top).toBe(enabled);
      if (setting === 'sixCards') expect(next.revolution).toBe(true);
      expectConservation(next);
    }
  });
});

describe('ローカルルール', () => {
  it.each([false, true])('階段革命 %s、発動後も階段として比較する', stairRevolution => {
    let game = fixture([['S7', 'S8', 'S9', 'S10', 'S15'], ['H6', 'H7', 'H8', 'H9', 'H15'], ['D4'], ['C4']], { stairs: true, stairRevolution });
    game = play(game, 0, ['S7', 'S8', 'S9', 'S10'], 'stair');
    expect(game.revolution).toBe(stairRevolution);
    expect(Boolean(findMove(game, 1, ['H6', 'H7', 'H8', 'H9'], 'stair'))).toBe(stairRevolution);
  });
  it.each([false, true])('数字縛り %s', numberLock => {
    let game = fixture([['S4', 'S9'], ['H5', 'H9'], ['D6', 'D7'], ['C4']], { numberLock });
    game = play(game, 0, ['S4']);
    game = play(game, 1, ['H5']);
    expect(game.numberLock).toBe(numberLock);
    expect(findMove(game, 2, ['D6'])).toBeDefined();
    expect(Boolean(findMove(game, 2, ['D7']))).toBe(!numberLock);
  });
  it.each([false, true])('激縛 %s は数字だけの成立を制限する', strictLock => {
    let game = fixture([['S4', 'S9'], ['H5', 'H9'], ['H6', 'D7'], ['H7', 'S7', 'C9']], { numberLock: true, suitLock: true, strictLock });
    game = play(game, 0, ['S4']);
    game = play(game, 1, ['H5']);
    expect(game.numberLock).toBe(!strictLock);
    game = play(game, 2, ['H6']);
    expect(game.numberLock).toBe(true);
    expect(game.suitLock).toEqual(['H']);
    expect(findMove(game, 3, ['S7'])).toBeUndefined();
  });
  it.each([false, true])('砂嵐 %s は上位の3枚出しに対抗できる', sandstorm => {
    const game = play(fixture([['S6', 'H6', 'D6', 'S9'], ['S3', 'H3', 'D3', 'H9'], ['D4'], ['C4']], { sandstorm }), 0, ['S6', 'H6', 'D6']);
    expect(Boolean(findMove(game, 1, ['S3', 'H3', 'D3']))).toBe(sandstorm);
    if (sandstorm) expect(play(game, 1, ['S3', 'H3', 'D3']).top).toBeNull();
  });
  it.each([false, true])('4止め %s、8切りの順位判定後に進行順で受付する', fourStop => {
    let game = play(fixture([['S8', 'H8'], ['H3'], ['D4'], ['C7']], { fourStop, foul: true }), 0, ['S8', 'H8']);
    expect(game.fouls).toEqual([0]);
    expect(Boolean(game.pending)).toBe(fourStop);
    if (fourStop) {
      expect(choiceFor(game, 2)).toBeNull();
      expect(applyGameAction(game, 1, { type: 'cards', cards: ['H3'] })).toBeNull();
      game = apply(game, 1, { type: 'skipFour' });
      game = apply(game, 2, { type: 'cards', cards: ['D4'] });
      expect(game.finished).toEqual([2]);
      expect(game.turn).toBe(3);
      expect(game.top).toBeNull();
      expectConservation(game);
    }
  });
  it('4止めが全員見送りなら、8を出した人の先手に戻る', () => {
    let game = play(fixture([['S8', 'H8', 'S9'], ['H3'], ['D4'], ['C7']], { fourStop: true }), 0, ['S8', 'H8']);
    for (const seat of [1, 2, 3] as const) game = apply(game, seat, { type: 'skipFour' });
    expect(game.turn).toBe(0);
    expect(game.top).toBeNull();
  });
  it.each([false, true])('5スキップ %s は実札の枚数分進める', fiveSkip => {
    const game = play(fixture([['S5', 'H5', 'S14'], ...defaultHands.slice(1)], { fiveSkip }), 0, ['S5', 'H5']);
    expect(game.turn).toBe(fiveSkip ? 3 : 1);
  });
  it.each([false, true])('7渡し %s で最後の2も有効上がりになる', sevenPass => {
    let game = play(fixture([['S7', 'S15'], ...defaultHands.slice(1)], { sevenPass, foul: true }), 0, ['S7']);
    expect(Boolean(game.pending)).toBe(sevenPass);
    if (sevenPass) {
      game = apply(game, 0, { type: 'cards', cards: ['S15'] });
      expect(game.hands[1]).toContain('S15');
      expect(game.finished).toEqual([0]);
      expectConservation(game);
    }
  });
  it.each([false, true])('9リバース %s は同じ出札で1回だけ向きを変える', nineReverse => {
    const game = play(fixture([['S9', 'H9', 'S14'], ...defaultHands.slice(1)], { nineReverse }), 0, ['S9', 'H9']);
    expect(game.direction).toBe(nineReverse ? -1 : 1);
    expect(game.turn).toBe(nineReverse ? 3 : 1);
  });
  it.each([false, true])('10捨て %s で最後のジョーカーも有効上がりになる', tenDiscard => {
    let game = play(fixture([['S10', 'JK1'], ...defaultHands.slice(1)], { tenDiscard, foul: true }), 0, ['S10']);
    expect(Boolean(game.pending)).toBe(tenDiscard);
    if (tenDiscard) {
      game = apply(game, 0, { type: 'cards', cards: ['JK1'] });
      expect(game.archive).toContain('JK1');
      expect(game.finished).toEqual([0]);
      expectConservation(game);
    }
  });
  it.each([false, true])('革命中の11バック %s は場流しまで通常の強さ順に戻す', jackBack => {
    let game = fixture([['S11', 'S15'], ['H12', 'H3'], ['D4'], ['C4']], { jackBack });
    game.revolution = true;
    game = play(game, 0, ['S11']);
    expect(game.back).toBe(jackBack);
    expect(effectiveReverse(game.revolution, game.back)).toBe(!jackBack);
    expect(Boolean(findMove(game, 1, ['H12']))).toBe(jackBack);
    for (const seat of [1, 2, 3] as const) game = apply(game, seat, { type: 'pass' });
    expect(game.back).toBe(false);
    expect(game.revolution).toBe(true);
  });
  it.each([false, true])('12ボンバー %s で複数人が手札をなくしたら進行順で上がる', queenBomb => {
    let game = fixture([['S12', 'H12', 'S6'], ['H15'], ['D15'], ['C5', 'C15']], { queenBomb, foul: true });
    game.direction = -1;
    game = play(game, 0, ['S12', 'H12']);
    expect(Boolean(game.pending)).toBe(queenBomb);
    if (queenBomb) {
      game = apply(game, 0, { type: 'bomb', rank: 15 });
      expect(game.finished).toEqual([2, 1]);
      expect(applyGameAction(game, 0, { type: 'bomb', rank: 15 })).toBeNull();
      game = apply(game, 0, { type: 'bomb', rank: 5 });
      expect(game.finished).toEqual([2, 1, 3]);
      expect(game.results?.map(item => item.seat)).toEqual([2, 1, 3, 0]);
      expectConservation(game);
    }
  });
  it('12ボンバーは出した本人の札も捨てる', () => {
    let game = fixture([['S12', 'H5', 'S6'], ['D5', 'H3'], ['D4'], ['C4']], { queenBomb: true });
    game = play(game, 0, ['S12']);
    game = apply(game, 0, { type: 'bomb', rank: 5 });
    expect(game.hands[0]).toEqual(['S6']);
    expect(game.hands[1]).toEqual(['H3']);
    expectConservation(game);
  });
  it('代用ジョーカー・階段の数字ではローカル効果を起動しない', () => {
    const game = fixture([['S6', 'S7', 'S8', 'S9', 'JK1'], ...defaultHands.slice(1)], {
      stairs: true, sevenPass: true, nineReverse: true, tenDiscard: true, queenBomb: true,
    });
    const next = play(game, 0, ['S6', 'S7', 'S8', 'S9'], 'stair');
    expect(next.pending).toBeNull();
    expect(next.direction).toBe(1);
  });
  it('最後のQで上がっても、残る相手が1人なら2枚目のボンバーを選択できる', () => {
    let game = play(fixture([['S12', 'H12'], ['H15'], ['D15'], ['C5', 'C15']], { queenBomb: true }), 0, ['S12', 'H12']);
    expect(game.finished).toEqual([0]);
    game = apply(game, 0, { type: 'bomb', rank: 15 });
    expect(game.results).toBeNull();
    expect(choiceFor(game, 0)).toMatchObject({ type: 'bomb', count: 1 });
    expect(choiceFor(game, 3)).toBeNull();
    game = apply(game, 0, { type: 'bomb', rank: 5 });
    expect(game.results?.map(result => [result.seat, result.reason])).toEqual([[0, 'valid'], [1, 'valid'], [2, 'valid'], [3, 'valid']]);
    expectConservation(game);
  });
  it.each([false, true])('7・8・9は7渡しの後に8切り。9リバース設定は %s', nineReverse => {
    const rules = { stairs: true, stairEffects: true, sevenPass: true, eightCut: true, nineReverse };
    let game = play(fixture([['S7', 'S8', 'S9', 'S10', 'S11'], ...defaultHands.slice(1)], rules), 0, ['S7', 'S8', 'S9'], 'stair');
    const recipient = nineReverse ? 3 : 1;
    expect(choiceFor(game, 0)).toMatchObject({ type: 'seven', target: recipient });
    expect(game.top?.cards).toEqual(['S7', 'S8', 'S9']);
    game = apply(game, 0, { type: 'cards', cards: ['S10'] });
    expect(game.hands[recipient]).toContain('S10');
    expect(game.top).toBeNull();
    expect(game.notices).toContain('8切り');
    expect(game.turn).toBe(0);
    expectConservation(game);
  });
  it('10・J・Qの階段は11バックを反映し、10捨てに続いて12ボンバーを処理する', () => {
    const rules = { stairs: true, stairEffects: true, tenDiscard: true, jackBack: true, queenBomb: true };
    let game = play(fixture([['S10', 'S11', 'S12', 'S13', 'S14'], ...defaultHands.slice(1)], rules), 0, ['S10', 'S11', 'S12'], 'stair');
    expect(game.back).toBe(true);
    expect(choiceFor(game, 0)).toMatchObject({ type: 'ten', count: 1 });
    game = apply(game, 0, { type: 'cards', cards: ['S13'] });
    expect(choiceFor(game, 0)).toMatchObject({ type: 'bomb', count: 1 });
    game = apply(game, 0, { type: 'bomb', rank: 7 });
    expect(game.hands.slice(1).flat().some(card => cardRank(card) === 7)).toBe(false);
    expect(game.turn).toBe(1);
    expectConservation(game);
  });
  it('ジョーカーが7やQを代用しても階段効果は発動しない', () => {
    const rules = { stairs: true, stairEffects: true, sevenPass: true, queenBomb: true };
    const seven = play(fixture([['S6', 'JK1', 'S8', 'S10'], ...defaultHands.slice(1)], rules), 0, ['S6', 'JK1', 'S8'], 'stair');
    expect(seven.pending).toBeNull();
    const queen = play(fixture([['S11', 'JK1', 'S13', 'S10'], ...defaultHands.slice(1)], rules), 0, ['S11', 'JK1', 'S13'], 'stair');
    expect(queen.pending).toBeNull();
  });
  it('5のある階段で次の席をスキップする', () => {
    const game = play(fixture([['S5', 'S6', 'S7', 'S9'], ...defaultHands.slice(1)], { stairs: true, stairEffects: true, fiveSkip: true }), 0, ['S5', 'S6', 'S7'], 'stair');
    expect(game.turn).toBe(2);
  });
  it('無効な設定を正規化し、依存関係の理由を返す', () => {
    const rules = { ...federation, jokers: 0 as const, stairs: false, eightCut: false, fourStop: true, strictLock: true, stairRevolution: true };
    const disabled = disabledRules(rules);
    expect(disabled.spadeThree).toContain('ジョーカー');
    expect(disabled.fourStop).toContain('8切り');
    const normalized = normalizeRules(rules);
    for (const key of ['spadeThree', 'wild', 'fourStop', 'strictLock', 'stairRevolution', 'stairEffects', 'jokerPair', 'sixCards', 'strongestStair'] as const) {
      expect(normalized[key]).toBe(false);
    }
  });
});

it('連盟と全ローカル効果を含む設定で、各ゲームの全札と順位・次戦の伏せ札を保つ', () => {
  const all = {
    ...federation, fourStop: true, fiveSkip: true, sevenPass: true, nineReverse: true, tenDiscard: true,
    jackBack: true, queenBomb: true, stairRevolution: true, numberLock: true, strictLock: true, sandstorm: true,
  };
  for (let seed = 1; seed <= 16; seed++) {
    const rules = seed % 2 ? all : federation;
    const first = fullGame(createGame(rules, [], seeded(seed)), seed);
    const next = createGame(rules, first.results!, seeded(seed * 7), first.blind);
    expect(next.blind).toEqual(first.blind);
    expect(next.turn).toBe(first.results?.[3].seat);
    fullGame(next, seed);
  }
});

it('プリセットでも12ボンバーが有効で、Qを出すと数字選択になる', () => {
  expect(basic.queenBomb).toBe(true);
  expect(federation.queenBomb).toBe(true);
  const game = play(fixture([['S12', 'S5'], ['H5', 'H6'], ['D5', 'D7'], ['C9', 'C10']]), 0, ['S12']);
  expect(choiceFor(game, 0)).toMatchObject({ type: 'bomb', count: 1 });
  const next = apply(game, 0, { type: 'bomb', rank: 5 });
  expect(next.hands[1]).toEqual(['H6']);
  expect(next.hands[2]).toEqual(['D7']);
});
