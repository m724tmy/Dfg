import { cardLabel, cardRank, cardSuit, rankLabel, type Card, type Suit } from '../game/cards.js';

// All faces use the same 100 × 146 coordinate system, including the two mirrored indices.
const shapes: Record<Suit, string> = {
  H: 'M0 10C-2 6-10 0-10-5A5.6 5.6 0 0 1 0-8A5.6 5.6 0 0 1 10-5C10 0 2 6 0 10Z',
  D: 'M0-11 8.5 0 0 11-8.5 0Z',
  S: 'M0-11C-2-7-10-2-10 3A5.4 5.4 0 0 0-1 6Q-1 9-5 11H5Q1 9 1 6A5.4 5.4 0 0 0 10 3C10-2 2-7 0-11Z',
  C: 'M-3-1A5.5 5.5 0 1 1 3-1A5.5 5.5 0 1 1 1 6Q1 9 5 11H-5Q-1 9-1 6A5.5 5.5 0 1 1-3-1Z',
};

function Pip({ suit, x, y, scale = 1 }: { suit: Suit; x: number; y: number; scale?: number }) {
  return <path d={shapes[suit]} fill="currentColor" transform={`translate(${x} ${y}) scale(${scale})`} />;
}

function Pips({ suit, number }: { suit: Suit; number: number }) {
  if (number === 1) return <Pip suit={suit} x={50} y={73} scale={2.15} />;
  const rows = number <= 3 ? [] : number <= 5 ? [26, 120] : number <= 8 ? [26, 73, 120] : [22, 56, 90, 124];
  const middle = number === 2 ? [26, 120] : number === 3 ? [26, 73, 120] : number === 7 ? [49] :
    number === 8 ? [49, 97] : number === 10 ? [39, 107] : number % 2 ? [73] : [];
  return <>
    {rows.flatMap(y => [33, 67].map(x => <Pip key={x + '-' + y} suit={suit} x={x} y={y} scale={y > 73 ? -.89 : .89} />))}
    {middle.map(y => <Pip key={y} suit={suit} x={50} y={y} scale={y > 73 ? -1 : 1} />)}
  </>;
}

const gold = '#f3bd47';
const lipstick = '#e0115f';
const blush = '#ff8fab';
const scarlet = '#e0115f';
const blue = '#5b2a86';
const ink = '#192238';

function Court({ rank, suit }: { rank: number; suit: Suit }) {
  const queen = rank === 12;
  const king = rank === 13;
  const cloak = suit === 'H' || suit === 'D' ? scarlet : blue;
  const hair = queen ? gold : ink;
  return <g stroke={ink} strokeWidth="1.4" strokeLinejoin="round">
    <rect x="24" y="12" width="52" height="122" fill="#fff7d7" />
    {[0, 180].map(angle => <g key={angle} transform={`rotate(${angle} 50 73)`}>
      <path fill={hair} d="M31 27Q21 45 30 56L26 67 54 60 62 41 56 25Z" />
      <path fill="#ffe1bd" d="M39 32H57L58 39 62 43 58 44 57 50Q56 53 48 52L50 60 35 56 40 46Q33 41 39 39Z" />
      <path strokeWidth="1.8" fill="none" d="M48 37Q51 35 55 37M50 39H54M53 39V41M53 47H57" />
      <path fill="none" stroke={queen ? ink : gold} d="M33 33Q26 43 34 53M36 34Q30 44 37 49" />
      <path fill={cloak} d="M24 73V60L37 51 57 58 76 68V73Z" />
      <path fill={gold} d="M24 59 32 54 61 73H48Z" />
      <path fill="none" stroke="#fff5d7" strokeWidth="3" d="M25 65 37 73M51 59 72 73" />
      <path fill={ink} d="m32 58 5 1 1 4-5-1zm10 7 5 1 1 4-5-1Z" />
      {king && <path fill={ink} d="M40 41Q45 50 51 48L59 50Q60 59 47 63L39 52ZM47 47Q54 42 59 47Z" />}
      {rank === 11 ? <>
        <path fill={scarlet} d="M28 30Q29 8 57 23L63 29 44 29Z" />
        <path fill={gold} d="M31 28 60 26 58 32 32 34Z" />
        <path fill={blue} d="M33 25Q23 26 26 15Q35 14 33 25Z" />
      </> : <>
        <path fill={gold} d="m30 18 9 6 6-10 7 10 8-6-3 14H33Z" />
        <path fill={scarlet} d="m45 21 3 5-3 4-3-4Z" />
        <path d="M33 28H57" fill="none" />
      </>}
      <path fill={ink} d="M38 30C32 18 31 6 35 2c4 3 6 14 6 26Zm18 0c6-12 7-24 3-28-4 3-6 14-6 26Z" />
      <path fill={blush} d="M37 25c-3-7-4-14-2-18 2 3 4 9 4 17Zm20 0c3-7 4-14 2-18-2 3-4 9-4 17Z" />
      <path fill={lipstick} stroke="none" d="M50 58l-8-4v8Zm0 0 8-4v8Z" />
      <circle cx="50" cy="58" r="2.2" fill={ink} stroke="none" />
      <path fill={lipstick} stroke="none" d="M52 46q3-2 6 0-1 3-3 3t-3-3Z" />
      {queen ? <g>
        <path d="M67 67V42M67 57Q60 56 61 51Q67 51 67 57" stroke="#226447" fill="#518854" />
        <path d="M66 38C58 34 59 46 65 44 61 52 74 50 70 43 78 44 74 33 69 38Q68 31 66 38" fill={scarlet}/>
        <circle cx="67" cy="41" r="2.5" fill={gold}/>
      </g> : <>
        <path fill="#dae4f4" d="M65 59V29L69 19 73 29V59Z" />
        <path d="M69 27V56" />
        <path fill={gold} d="M61 57H75V61H71V70H66V61H61Z" />
      </>}
      <g stroke="none"><Pip suit={suit} x={13} y={66} scale={.7} /></g>
    </g>)}
  </g>;
}

function Jester({ red }: { red: boolean }) {
  const cap = red ? scarlet : blue;
  return <g stroke={ink} strokeWidth="2" strokeLinejoin="round">
    <path fill={gold} d="M22 74 43 83 54 76 62 85 83 74 73 103 50 120 28 102Z" />
    <path fill={cap} d="m25 80 19 17 6-12 8 12 19-17-6 19-21 17-20-17Z" />
    <path fill="#fff0cc" d="M29 56Q30 86 51 91Q71 86 72 55Z" />
    <path fill={ink} d="M30 58Q43 55 50 63Q57 55 71 58Q67 78 50 67Q35 78 30 58" />
    <path stroke="#fff" fill="none" d="m36 63 8 2m12 0 8-2" />
    <path fill={lipstick} d="M36 72Q43 66 50 71Q57 66 64 72Q58 88 50 88Q42 88 36 72Z" />
    <path fill={cap} d="M31 58Q26 35 12 51Q19 20 43 37Q57 9 77 27Q60 24 60 41Q84 25 90 56Q77 38 69 58Z" />
    <path fill={gold} d="M44 37 51 53 59 41 54 55 44 55Z" />
    <path fill={gold} d="M28 59Q49 51 72 59L73 51Q50 43 27 51Z" />
    {[ [12, 51], [78, 27], [89, 56], [23, 75], [82, 75], [50, 120] ].map(([x,y]) =>
      <circle key={x} cx={x} cy={y} r="4" fill={gold} />)}
    <path fill={gold} d="m50 96 5 7-5 7-5-7Z" />
  </g>;
}

function Face({ card }: { card: Card }) {
  const rank = cardRank(card);
  const suit = cardSuit(card);
  return <svg className="card-face" aria-hidden="true" viewBox="0 0 100 146">
    {[0, 180].map(angle => <g key={angle} transform={`rotate(${angle} 50 73)`} fill="currentColor" textAnchor="middle">
      {suit ? <>
        <text x="12.5" y="28" fontSize="31" textLength={rank === 10 ? 22 : 18} lengthAdjust="spacingAndGlyphs">{rankLabel(rank)}</text>
        <Pip suit={suit} x={12.5} y={41} scale={.94} />
      </> : <text x="12" y="19" fontSize="17">{Array.from('JOKER', (c, i) =>
        <tspan key={c} x="12" y={18 + 17 * i}>{c}</tspan>)}</text>}
    </g>)}
    <g opacity=".16" transform="translate(50 73) scale(1.5) translate(-32 -32)">
      <path fill={lipstick} d="M32 26C28 19 17 18 8 27c6 3 8 6 10 10 3 6 8 9 14 9s11-3 14-9c2-4 4-7 10-10-9-9-20-8-24-1Z" />
    </g>
    {[[20, 18], [80, 18], [20, 128], [80, 128]].map(([x, y]) =>
      <path key={x + '-' + y} fill={blush} opacity=".65" transform={`translate(${x} ${y}) scale(.55)`}
        d="M0 10C-2 6-10 0-10-5A5.6 5.6 0 0 1 0-8A5.6 5.6 0 0 1 10-5C10 0 2 6 0 10Z" />)}
    {!suit ? <Jester red={card === 'JK2'} /> :
      rank >= 11 && rank <= 13 ? <Court rank={rank} suit={suit} /> :
      <Pips suit={suit} number={rank > 13 ? rank - 13 : rank} />}
  </svg>;
}

export function PlayingCard({ card, selected, onClick, disabled, decor }: {
  card: Card; selected?: boolean; onClick?: () => void; disabled?: boolean; decor?: boolean;
}) {
  const red = card[0] === 'H' || card[0] === 'D' || card === 'JK2';
  const className = red ? 'card red' : 'card';
  return onClick
    ? <button className={className} type="button" aria-pressed={!!selected} aria-label={cardLabel(card)}
        data-card={card} disabled={disabled} onClick={onClick}><Face card={card} /></button>
    : <div className={className} aria-label={decor ? undefined : cardLabel(card)} role={decor ? undefined : 'img'}><Face card={card} /></div>;
}
