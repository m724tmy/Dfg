import type { Card, Suit } from './game/cards.js';
import type { Choice, GameAction, Placement, Seat } from './game/game.js';
import type { Settings } from './game/rules.js';

export const roomPattern = /^[a-f0-9]{16}$/;
export const setLength = 4;
export type RoomAction = GameAction |
  { type: 'settings'; settings: Settings } |
  { type: 'start' } | { type: 'next' } | { type: 'newSet' };
export type Command = { id: string; revision: number; action: RoomAction };
export type Ack = { ok: true } | { ok: false; error: string };
export type RoomView = {
  code: string;
  revision: number;
  version: number;
  phase: 'lobby' | 'exchange' | 'playing' | 'results';
  you: Seat;
  host: Seat;
  settings: Settings;
  setNumber: number;
  gameNumber: number;
  seats: {
    seat: Seat;
    name: string;
    cpu: boolean;
    connected: boolean;
    deadline: number | null;
    count: number;
    previousRank: number | null;
    status: 'active' | 'passed' | 'valid' | 'foul' | 'downfall';
    exchangeReady: boolean;
  }[];
  hand: Card[];
  choice: Choice | null;
  field: { cards: Card[]; label: string; seat: Seat } | null;
  turn: Seat | null;
  pending: 'seven' | 'ten' | 'bomb' | 'four' | null;
  revolution: boolean;
  back: boolean;
  direction: 1 | -1;
  suitLock: Suit[] | null;
  numberLock: boolean;
  notices: string[];
  results: Placement[] | null;
};
export interface ClientEvents {
  command: (command: Command, ack: (result: Ack) => void) => void;
}
export interface ServerEvents {
  view: (view: RoomView) => void;
}
