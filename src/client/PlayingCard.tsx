import { cardLabel, cardRank, cardSuit, rankLabel, type Card, type Suit } from '../game/cards.js';
import kingArt from './court/king.webp';
import queenArt from './court/queen.webp';
import jokerArt from './court/joker.webp';
import aceArt from './court/ace.webp';
import twoArt from './court/two.webp';
import jackArt from './court/jack.webp';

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

const lipstick = '#9c3a58';


// Muted pin-up silhouette for J/Q/Joker court faces.
function Silhouette({ variant }: { variant: 'queen' | 'jack' | 'jester' }) {
  const ink2 = '#1d151b';
  return <g>
    <rect x="18" y="8" width="64" height="130" rx="6" fill="#241a20" />
    {variant === 'queen' && <path fill={ink2} d="M42 34C34 20 32 8 37 4c5 4 7 16 7 28Zm16 0c8-14 10-26 5-30-5 4-7 16-7 28Z" />}
    {variant === 'jack' && <path fill={ink2} d="M34 36Q30 18 50 16Q72 18 66 36L58 30Q50 34 42 30Z M62 20Q76 8 80 16Q70 26 64 28Z" />}
    {variant === 'jester' && <path fill={ink2} d="M36 38Q24 30 26 16Q38 22 42 30Q46 16 54 14Q58 22 60 30Q64 20 76 16Q78 30 66 38Q58 30 50 32Q42 30 36 38Z" />}
    <circle cx="50" cy="42" r="9" fill={ink2} />
    <path fill={ink2} d="M50 50C42 52 38 58 39 66c1 7 5 10 5 16 0 5-3 9-6 14-4 7-5 16-3 26l4 12h6l3-24 2 24h6l4-12c2-10 1-19-3-26-3-5-6-9-6-14 0-6 4-9 5-16 1-8-3-14-6-16Z" />
    <path fill="none" stroke="#bd7d92" strokeWidth="1.6" d="M43 66l14 8M57 66L43 74M44 80l12 7M56 80L44 87" />
    <path fill="#9c3a58" d="M50 54l-7-3.5v7Zm0 0 7-3.5v7Z" />
    <path fill="#9c3a58" d="M46 44q4-3 8 0-1 3.5-4 3.5T46 44Z" />
    {variant !== 'jester'
      ? <path fill={ink2} d="M35 134l10-2 1 6H34Zm20 0 10-2 1 6H54Z" />
      : <><circle cx="27" cy="15" r="3" fill="#c9a86a" /><circle cx="75" cy="15" r="3" fill="#c9a86a" /><circle cx="54" cy="13" r="3" fill="#c9a86a" /></>}
    {[[26, 24], [74, 24], [26, 122], [74, 122]].map(([x, y]) =>
      <path key={x + '-' + y} fill="#bd7d92" opacity=".7" transform={`translate(${x} ${y}) scale(.6)`}
        d="M0 10C-2 6-10 0-10-5A5.6 5.6 0 0 1 0-8A5.6 5.6 0 0 1 10-5C10 0 2 6 0 10Z" />)}
  </g>;
}

function Court({ rank, suit }: { rank: number; suit: Suit }) {
  if (rank >= 11) return <g>
    <clipPath id="king-clip"><rect x="23" y="20" width="54" height="106" rx="7" /></clipPath>
    <image href={rank === 13 ? kingArt : rank === 12 ? queenArt : jackArt} x="23" y="20" width="54" height="106" preserveAspectRatio="xMidYMid slice" clipPath="url(#king-clip)" />
    <g fill="currentColor"><Pip suit={suit} x={50} y={132} scale={.8} /></g>
  </g>;
  return <g>
    <Silhouette variant={rank === 12 ? 'queen' : 'jack'} />
    <g fill="currentColor"><Pip suit={suit} x={50} y={132} scale={.8} /></g>
  </g>;
}

function Jester({ red }: { red: boolean }) {
  return <g opacity={red ? 1 : .92}>
    <clipPath id="joker-clip"><rect x="23" y="20" width="54" height="106" rx="7" /></clipPath>
    <image href={jokerArt} x="23" y="20" width="54" height="106" preserveAspectRatio="xMidYMid slice" clipPath="url(#joker-clip)" />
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
    {!suit ? <Jester red={card === 'JK2'} /> :
      rank >= 11 && rank <= 13 ? <Court rank={rank} suit={suit} /> : rank >= 14 ? <g><clipPath id="ace-clip"><rect x="23" y="20" width="54" height="106" rx="7" /></clipPath><image href={rank === 15 ? twoArt : aceArt} x={rank === 15 ? 16 : 23} y={rank === 15 ? 38 : 20} width={rank === 15 ? 68 : 54} height={rank === 15 ? 68 : 106} preserveAspectRatio={rank === 15 ? "xMidYMid meet" : "xMidYMid slice"} clipPath="url(#ace-clip)" /></g> :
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
