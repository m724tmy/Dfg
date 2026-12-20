import type { Seat } from '../game/game.js';

// Erotic icon set: the same icon follows a seat as the table rotates for each player.
// Seat 0: lips, seat 1: flaming heart, seat 2: cherries, seat 3: bunny ears + bow tie.
export function SeatPortrait({ seat }: { seat: Seat }) {
  return <svg viewBox="0 0 64 64" aria-hidden="true" className="portrait">
    <circle cx="32" cy="32" r="32" fill={['#3d0a24', '#2b0a1e', '#1e0a2b', '#0d0d1a'][seat]} />
    {seat === 0 && <>
      <path fill="#e0115f" d="M32 26C28 19 17 18 8 27c6 3 8 6 10 10 3 6 8 9 14 9s11-3 14-9c2-4 4-7 10-10-9-9-20-8-24-1Z" />
      <path fill="#ff5c8a" d="M14 29c5-4 12-4 18 1 6-5 13-5 18-1-5 2-8 5-10 8-2 4-5 6-8 6s-6-2-8-6c-2-3-5-6-10-8Z" />
      <path fill="none" stroke="#7a0c3a" strokeWidth="2" strokeLinecap="round" d="M10 28c7 4 14 6 22 6s15-2 22-6" />
      <ellipse cx="24" cy="24" rx="5" ry="2.4" fill="#ffb3c8" opacity=".8" transform="rotate(-18 24 24)" />
    </>}
    {seat === 1 && <>
      <path fill="#ff7b00" d="M32 4c3 8-6 11-6 18 0 4 3 6 6 6s6-2 6-6c0-3-2-5-2-8 5 4 8 9 8 15 0 8-6 13-12 13S20 37 20 29c0-10 9-14 12-25Z" opacity=".9" />
      <path fill="#e0115f" d="M32 54C18 43 13 35 13 28c0-6 4-10 10-10 4 0 7 2 9 5 2-3 5-5 9-5 6 0 10 4 10 10 0 7-5 15-19 26Z" />
      <ellipse cx="23" cy="27" rx="4" ry="2.2" fill="#ffb3c8" opacity=".85" transform="rotate(-24 23 27)" />
    </>}
    {seat === 2 && <>
      <path fill="none" stroke="#3f9e4d" strokeWidth="3" strokeLinecap="round" d="M40 8C34 18 28 26 22 34M40 8c3 10 4 18 3 27" />
      <path fill="#57cc6a" d="M40 8c6-5 14-5 18-1-3 6-10 9-18 5Z" />
      <circle cx="21" cy="44" r="13" fill="#c9184a" />
      <circle cx="44" cy="46" r="12" fill="#e0115f" />
      <ellipse cx="16" cy="39" rx="4" ry="2.4" fill="#ffb3c8" opacity=".9" transform="rotate(-24 16 39)" />
      <ellipse cx="39" cy="41" rx="3.6" ry="2.2" fill="#ffb3c8" opacity=".9" transform="rotate(-24 39 41)" />
    </>}
    {seat === 3 && <>
      <path fill="#1a1a2e" stroke="#ff5c8a" strokeWidth="2" d="M22 34C14 22 13 8 18 3c6 3 9 16 9 29Zm20 0c8-12 9-26 4-31-6 3-9 16-9 29Z" />
      <path fill="#ff8fab" d="M21 28c-4-8-5-17-3-21 3 3 5 11 6 20Zm22 0c4-8 5-17 3-21-3 3-5 11-6 20Z" />
      <ellipse cx="32" cy="42" rx="17" ry="15" fill="#f7e8ee" />
      <path fill="#111" d="M32 52l-9-5v10Zm0 0 9-5v10Z" />
      <circle cx="32" cy="52" r="2.6" fill="#e0115f" />
      <ellipse cx="25" cy="40" rx="2.4" ry="3.4" fill="#251c22" />
      <ellipse cx="39" cy="40" rx="2.4" ry="3.4" fill="#251c22" />
      <path fill="#e0115f" d="M28 47q4-3 8 0-1 4-4 4t-4-4Z" />
    </>}
  </svg>;
}
