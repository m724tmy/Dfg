import { cardRank, cardSuit, isJoker, ranks, rankLabel, suits, type Card, type Suit } from './cards.js';
import type { Rules } from './rules.js';

export type Move = {
  id: string;
  kind: 'group' | 'stair';
  cards: Card[];
  ranks: number[];
  extended: boolean;
  exception?: 'spadeThree' | 'sandstorm';
};

export const effectiveReverse = (revolution: boolean, back: boolean) => revolution !== back;
export const strength = (rank: number, reversed: boolean) => rank === 16 ? 16 : reversed ? 18 - rank : rank;
export const moveStrength = (move: Move, reversed: boolean) => Math.min(...move.ranks.map(rank => strength(rank, reversed)));
export const moveLabel = (move: Move) => move.kind === 'stair'
  ? `階段 ${move.ranks.map(rankLabel).join('–')}`
  : `${rankLabel(move.ranks[0])} × ${move.cards.length}`;

export function suitPattern(move: Move): Suit[] {
  return move.cards.flatMap(card => cardSuit(card) ?? []).sort();
}

export function nextRank(move: Move, reversed: boolean): number | undefined {
  const rank = move.ranks[0] + (reversed ? -1 : 1);
  if (move.ranks[0] === 16 || rank < 3 || rank > 15) return undefined;
  return rank;
}

function makeMove(kind: Move['kind'], cards: Card[], run: number[]): Move {
  return { id: `${kind}:${[...cards].sort().join(',')}`, kind, cards, ranks: run, extended: kind === 'stair' && run.includes(16) };
}

function subsets<T>(items: readonly T[]): T[][] {
  return items.reduce<T[][]>((all, item) => [...all, ...all.map(group => [...group, item])], [[]]);
}

function stairsFor(hand: Card[], jokers: Card[], reversed: boolean, size?: number): Move[] {
  const ordered: number[] = reversed ? [...ranks].reverse() : [...ranks];
  if (jokers.length) ordered.push(16);
  const jokerChoices = subsets(jokers);
  const moves = new Map<string, Move>();
  for (const suit of suits) {
    const natural = new Map<number, Card>(hand.filter(card => cardSuit(card) === suit).map(card => [cardRank(card), card]));
    if (!natural.size) continue;
    for (let start = ordered.length - 1; start >= 0; start--) {
      const run: number[] = [];
      const cards: Card[] = [];
      let missing = 0;
      for (const rank of ordered.slice(start)) {
        run.push(rank);
        const card = natural.get(rank);
        if (card) cards.push(card);
        else missing++;
        if (missing > jokers.length || (size && run.length > size)) break;
        if (run.length < 3 || !cards.length || (size && run.length !== size)) continue;
        for (const choice of jokerChoices.filter(group => group.length === missing)) {
          addBest(makeMove('stair', [...cards, ...choice], [...run]));
        }
        // An available natural card can also be held back and replaced by a joker.
        if (missing >= jokers.length) continue;
        for (let first = 0; first < cards.length; first++) {
          for (const choice of jokerChoices.filter(group => group.length === missing + 1)) {
            const kept = cards.filter((_, index) => index !== first);
            if (kept.length) addBest(makeMove('stair', [...kept, ...choice], [...run]));
          }
          if (missing + 2 !== jokers.length) continue;
          for (let second = first + 1; second < cards.length; second++) {
            const kept = cards.filter((_, index) => index !== first && index !== second);
            if (kept.length) addBest(makeMove('stair', [...kept, ...jokers], [...run]));
          }
        }
      }
    }
  }
  return [...moves.values()];

  function addBest(move: Move) {
    if (!moves.has(move.id)) moves.set(move.id, move);
  }
}

export type Constraints = {
  top: Move | null;
  suitLock: Suit[] | null;
  numberLock: boolean;
  reversed: boolean;
};

export function availableMoves(hand: Card[], rules: Rules, state: Constraints): Move[] {
  const { top, reversed } = state;
  const jokers = hand.filter(isJoker);
  const candidates: Move[] = [];
  if (top?.kind !== 'stair') {
    for (const group of subsets(jokers)) {
      if (group.length && (!top || group.length === top.cards.length)) candidates.push(makeMove('group', group, [16]));
    }
    const substitutions = rules.wild ? subsets(jokers) : [[]];
    for (const rank of ranks) {
      const matches = hand.filter(card => cardRank(card) === rank);
      for (const group of subsets(matches).slice(1)) {
        for (const wild of substitutions) {
          if (!top || group.length + wild.length === top.cards.length) candidates.push(makeMove('group', [...group, ...wild], [rank]));
        }
      }
    }
  }
  if (rules.stairs && (!top || top.kind === 'stair')) {
    candidates.push(...stairsFor(hand, rules.wild ? jokers : [], reversed, top?.cards.length));
  }
  return candidates.flatMap(move => {
    if (rules.spadeThree && top?.kind === 'group' && top.cards.length === 1 && top.ranks[0] === 16 &&
        move.cards.length === 1 && move.cards[0] === 'S3') return [{ ...move, exception: 'spadeThree' as const }];
    if (rules.sandstorm && move.kind === 'group' && move.cards.length === 3 && move.cards.every(card => cardRank(card) === 3)) {
      return [{ ...move, exception: 'sandstorm' as const }];
    }
    if (!top) return [move];
    if (moveStrength(move, reversed) <= moveStrength(top, reversed)) return [];
    if (state.numberLock && move.ranks[0] !== nextRank(top, reversed)) return [];
    if (state.suitLock) {
      const remaining = [...state.suitLock];
      for (const suit of suitPattern(move)) {
        const index = remaining.indexOf(suit);
        if (index === -1) return [];
        remaining.splice(index, 1);
      }
    }
    return [move];
  });
}
