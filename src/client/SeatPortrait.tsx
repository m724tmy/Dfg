import type { Seat } from '../game/game.js';

// The same portrait follows a seat as the table rotates for each player.
export function SeatPortrait({ seat }: { seat: Seat }) {
  return <svg viewBox="0 0 64 64" aria-hidden="true" className="portrait">
    <circle cx="32" cy="32" r="32" fill={['#ffce82', '#b5ded3', '#b8ceed', '#f2b4a1'][seat]} />
    {seat === 0 && <>
      <path fill="#e17a35" d="M7 41 9 9 25 20Q32 18 39 20L55 9 57 41Q56 56 32 61Q8 56 7 41" />
      <path fill="#804233" d="m13 17 8 6-9 6zm38 0-8 6 9 6z"/>
      <path fill="#fff2d9" d="M6 37Q23 34 32 47Q41 34 58 37Q60 53 32 61Q4 53 6 37" />
      <path fill="#bc5128" d="m25 20 3 8 2-9h4l2 9 3-8"/>
    </>}
    {seat === 1 && <>
      <path fill="#fff9ed" d="M15 31C-4-5 23-11 26 23H38C41-11 68-5 49 31Q68 59 32 60Q-4 59 15 31"/>
      <path fill="none" stroke="#f5afa1" strokeWidth="5" strokeLinecap="round" d="m15 10 5 14m29-14-5 14"/>
      <path stroke="#f5afa1" strokeLinecap="round" strokeWidth="5" d="M15 45H19M45 45H49"/>
    </>}
    {seat === 2 && <>
      {[14, 50].map(x => <g key={x}><circle cx={x} cy="21" r="11" fill="#91583b"/><circle cx={x} cy="21" r="6.5" fill="#663d31"/></g>)}
      <ellipse cx="32" cy="38" rx="25" ry="23" fill="#af7148"/>
      <ellipse cx="32" cy="46" rx="14" ry="11" fill="#ffe4ba"/>
    </>}
    {seat === 3 && <>
      <path fill="#29344b" d="M7 41 10 8 26 19H38L54 8 57 41Q57 60 32 60Q7 60 7 41"/>
      <path fill="#fff7df" d="M32 28C35 43 42 39 49 50Q46 60 32 60Q18 60 15 50C22 39 29 43 32 28"/>
      <path stroke="#f6dbad" strokeWidth="1.5" d="m2 41 16 2M3 48l15-2m28-3 16-2m-16 5 15 2"/>
    </>}
    {[22, 42].map(x => <g key={x}>
      {seat === 3 && <circle cx={x} cy="36" r="6" fill="#ffd467"/>}
      <ellipse cx={x} cy="36" rx="2.8" ry="3.6" fill="#251c22"/><circle cx={x - .8} cy="34.8" r=".9" fill="white"/>
    </g>)}
    <path fill="#322029" d="M28 43Q32 41 36 43Q36 46 32 47Q28 46 28 43"/>
    <path stroke="#322029" fill="none" strokeWidth="1.7" strokeLinecap="round" d="M32 46Q32 52 27 49M32 46Q32 52 37 49"/>
  </svg>;
}
