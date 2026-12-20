export const suits = ['S', 'H', 'D', 'C'] as const;
export type Suit = typeof suits[number];
export const suitMarks: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const ranks = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const;
export type Rank = typeof ranks[number];
export type Card = `${Suit}${Rank}` | 'JK1' | 'JK2';
export const rankLabel = (rank: number): string => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: 'JK' })[rank] ?? String(rank);
export const isJoker = (card: Card): card is 'JK1' | 'JK2' => card === 'JK1' || card === 'JK2';
export const cardRank = (card: Card): Rank | 16 => isJoker(card) ? 16 : Number(card.slice(1)) as Rank;
export const cardSuit = (card: Card): Suit | undefined => isJoker(card) ? undefined : card[0] as Suit;
export const cardLabel = (card: Card): string => isJoker(card) ? 'ジョーカー' : suitMarks[cardSuit(card)!] + rankLabel(cardRank(card));
export const deckOf = (jokers: number): Card[] => [
  ...suits.flatMap(suit => ranks.map(rank => `${suit}${rank}` as Card)),
  ...(['JK1', 'JK2'] as const).slice(0, jokers),
];
export const sortCards = (cards: Card[]) => cards.sort((a, b) => cardRank(a) - cardRank(b) || a.localeCompare(b));

export function shuffle<T>(items: readonly T[], randomIndex: (exclusive: number) => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
