import type { Seat } from '../game/game.js';

// Erotic icon set: the same icon follows a seat as the table rotates for each player.
// Seat 0: lips, seat 1: flaming heart, seat 2: cherries, seat 3: bunny ears + bow tie.
export function SeatPortrait({ seat }: { seat: Seat }) {
  return <svg viewBox="0 0 64 64" aria-hidden="true" className="portrait">
    <circle cx="32" cy="32" r="32" fill={['#2e2028', '#241a20', '#211c26', '#0d0d1a'][seat]} />
    {seat === 0 && <>
      <path fill="#9c3a58" d="M32 26C28 19 17 18 8 27c6 3 8 6 10 10 3 6 8 9 14 9s11-3 14-9c2-4 4-7 10-10-9-9-20-8-24-1Z" />
      <path fill="#bd7d92" d="M14 29c5-4 12-4 18 1 6-5 13-5 18-1-5 2-8 5-10 8-2 4-5 6-8 6s-6-2-8-6c-2-3-5-6-10-8Z" />
      <path fill="none" stroke="#5e2a3e" strokeWidth="2" strokeLinecap="round" d="M10 28c7 4 14 6 22 6s15-2 22-6" />
      <ellipse cx="24" cy="24" rx="5" ry="2.4" fill="#d8bcc4" opacity=".8" transform="rotate(-18 24 24)" />
      <path fill="#c2556e" d="M27 40q5 3 10 0-1 9-5 12-4-3-5-12Z" />
      <path fill="#e8c87a" d="M10 12l1.6 4L16 17l-4.4 1.4L10 22l-1.6-3.6L4 17l4.4-1Z M54 8l1.3 3.2L59 12l-3.7 1.2L54 16l-1.3-2.8L49 12l3.7-.8Z" />
    </>}
    {seat === 1 && <>
      <path fill="#ff7b00" d="M32 4c3 8-6 11-6 18 0 4 3 6 6 6s6-2 6-6c0-3-2-5-2-8 5 4 8 9 8 15 0 8-6 13-12 13S20 37 20 29c0-10 9-14 12-25Z" opacity=".9" />
      <path fill="#9c3a58" d="M32 54C18 43 13 35 13 28c0-6 4-10 10-10 4 0 7 2 9 5 2-3 5-5 9-5 6 0 10 4 10 10 0 7-5 15-19 26Z" />
      <ellipse cx="23" cy="27" rx="4" ry="2.2" fill="#d8bcc4" opacity=".85" transform="rotate(-24 23 27)" />
      <path fill="#5e2a3e" d="M18 20C12 14 11 7 14 3c4 4 7 9 8 15Zm28 0c6-6 7-13 4-17-4 4-7 9-8 15Z" />
      <path fill="none" stroke="#9c3a58" strokeWidth="3" strokeLinecap="round" d="M46 50q12 2 10-10" />
      <path fill="#9c3a58" d="M56 32l4 8-9-2Z" />
    </>}
    {seat === 2 && <>
      <path fill="none" stroke="#3f9e4d" strokeWidth="3" strokeLinecap="round" d="M40 8C34 18 28 26 22 34M40 8c3 10 4 18 3 27" />
      <path fill="#57cc6a" d="M40 8c6-5 14-5 18-1-3 6-10 9-18 5Z" />
      <circle cx="21" cy="44" r="13" fill="#8f3550" />
      <circle cx="44" cy="46" r="12" fill="#9c3a58" />
      <ellipse cx="16" cy="39" rx="4" ry="2.4" fill="#d8bcc4" opacity=".9" transform="rotate(-24 16 39)" />
      <ellipse cx="39" cy="41" rx="3.6" ry="2.2" fill="#d8bcc4" opacity=".9" transform="rotate(-24 39 41)" />
      <circle cx="12" cy="36" r="5" fill="#211c26" />
      <path fill="#e8c87a" d="M8 16l1.4 3.4L13 20l-3.6 1.2L8 24l-1.4-2.8L3 20l3.6-.6Z" />
    </>}
    {seat === 3 && <>
      <path fill="#1a1a2e" stroke="#bd7d92" strokeWidth="2" d="M22 34C14 22 13 8 18 3c6 3 9 16 9 29Zm20 0c8-12 9-26 4-31-6 3-9 16-9 29Z" />
      <path fill="#c99aa8" d="M21 28c-4-8-5-17-3-21 3 3 5 11 6 20Zm22 0c4-8 5-17 3-21-3 3-5 11-6 20Z" />
      <ellipse cx="32" cy="42" rx="17" ry="15" fill="#f7e8ee" />
      <path fill="#111" d="M32 52l-9-5v10Zm0 0 9-5v10Z" />
      <circle cx="32" cy="52" r="2.6" fill="#9c3a58" />
      <ellipse cx="25" cy="40" rx="2.4" ry="3.4" fill="#251c22" />
      <path fill="none" stroke="#251c22" strokeWidth="2.2" strokeLinecap="round" d="M36 40q3-2.4 6 0" />
      <path fill="none" stroke="#251c22" strokeWidth="1.8" strokeLinecap="round" d="M21 36l-3-2M24 35l-1.6-3M28 35l.6-3.2" />
      <ellipse cx="19" cy="46" rx="4" ry="2.2" fill="#bd7d92" opacity=".75" />
      <ellipse cx="45" cy="46" rx="4" ry="2.2" fill="#bd7d92" opacity=".75" />
      <path fill="#9c3a58" d="M28 47q4-3 8 0-1 4-4 4t-4-4Z" />
    </>}
  </svg>;
}
