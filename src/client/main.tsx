import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { cardLabel, cardRank, cardSuit, isJoker, rankLabel, suitMarks, type Card, type Rank } from '../game/cards.js';
import { seats, titles, type Seat } from '../game/game.js';
import { effectiveReverse, moveLabel } from '../game/moves.js';
import { disabledRules, normalizeRules, presetNames, presetRules, ruleDetails, ruleKeys, type Preset, type Settings } from '../game/rules.js';
import { roomPattern, setLength, type RoomAction, type RoomView } from '../protocol.js';
import { useRoom } from './connection.js';
import './style.css';

const phaseText = { lobby: 'ロビー', exchange: 'カード交換', playing: '対戦中', results: '対戦結果' };
const effectText = { seven: '7渡し', ten: '10捨て', bomb: '12ボンバー', four: '4止め' };
const playerStatus = { active: '', passed: 'パス', valid: '上がり', foul: '反則上がり', downfall: '都落ち' };
type Send = (action: RoomAction) => Promise<void>;
type Member = RoomView['seats'][number];

function Header({ view, online, onRules }: { view?: RoomView; online: boolean; onRules: () => void }) {
  return <header className="site-header">
    <a className="brand" href="/" aria-label="大富豪卓 ホーム"><span className="brand-mark" aria-hidden="true">♠</span><span>大富豪卓</span></a>
    <div className="header-actions">
      {view && <span className="connection"><i className={online ? 'dot online' : 'dot waiting'} />{online ? '接続中' : '再接続中'}</span>}
      <button className="quiet rule-link" onClick={onRules}><span aria-hidden="true">?</span> ルール</button>
    </div>
  </header>;
}

function PlayingCard({ card, selected, onClick, disabled = false, decor = false }: {
  card: Card; selected?: boolean; onClick?: () => void; disabled?: boolean; decor?: boolean;
}) {
  const joker = isJoker(card);
  const suit = cardSuit(card);
  const mark = suit ? suitMarks[suit] : '✦';
  const label = joker ? 'JK' : rankLabel(cardRank(card));
  const className = `card ${suit === 'H' || suit === 'D' ? 'red' : ''} ${joker ? 'joker' : ''}`;
  const face = <>
    <span className="card-corner"><b>{label}</b><span>{mark}</span></span>
    <span className="card-center">{mark}</span>
    <span className="card-corner card-corner-bottom"><b>{label}</b><span>{mark}</span></span>
  </>;
  return onClick
    ? <button className={className} type="button" aria-pressed={!!selected} aria-label={cardLabel(card)} data-card={card} disabled={disabled} onClick={onClick}>{face}</button>
    : <div className={className} aria-label={decor ? undefined : cardLabel(card)} role={decor ? undefined : 'img'}>{face}</div>;
}

function Welcome({ code, message }: { code: string | null; message?: string }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    const name = new FormData(event.currentTarget).get('name');
    try {
      const response = await fetch(code ? `/api/rooms/${code}/join` : '/api/rooms', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
      });
      const result: { code?: string; error?: string } = await response.json();
      if (!response.ok || !result.code || !roomPattern.test(result.code)) throw new Error(result.error ?? '部屋に接続できませんでした。');
      window.location.assign(`/room/${result.code}`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '接続を確認してください。');
      inFlight.current = false;
      setBusy(false);
    }
  }
  return <main className="landing">
    <section className="landing-copy">
      <div className="eyebrow"><i className="dot online" /> オンライン大富豪</div>
      <h1>{code ? <>招待された卓に<br />参加する</> : <>友だちと囲む、<br /><em>大富豪。</em></>}</h1>
      <p>{code ? 'ニックネームを決めるだけで、ロビーに入れます。' : '招待リンクで最大4人対戦。空席にはCPUが入ります。'}</p>
      <form className="welcome-form" onSubmit={enter}>
        <label htmlFor="nickname">ニックネーム</label>
        <div className="input-row">
          <input id="nickname" name="name" placeholder="例：みずたま" autoComplete="nickname" maxLength={32} required />
          <button className="primary" disabled={busy}>{busy ? '接続中…' : code ? '入室する' : '部屋を作る'} <span aria-hidden="true">→</span></button>
        </div>
        {(error || message) && <p className="error" role="alert">{error || message}</p>}
      </form>
      {code && <a className="muted-link" href="/">自分で部屋を作る</a>}
    </section>
    <div className="welcome-art" aria-hidden="true">
      <div className="felt-outline"><span>♠</span><span>♥</span><span>♦</span><span>♣</span></div>
      <div className="card-fan"><PlayingCard card="S14" decor /><PlayingCard card="H8" decor /><PlayingCard card="JK1" decor /></div>
    </div>
  </main>;
}

function RuleModal({ open, close }: { open: boolean; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);
  return <dialog ref={dialog} onClose={close} className="rule-modal">
    <div className="dialog-heading"><h2>遊び方とルール</h2><form method="dialog"><button className="quiet" aria-label="ルールを閉じる">閉じる ×</button></form></div>
    <p>場が空のときは自由に出せます。場に札があるときは、同じ構成・枚数でさらに強い札を出すか、パスします。手札を先になくした人から上がります。</p>
    <p>通常の強さは 3 → 4 → … → K → A → 2 → JK。伏せ札は同じセットの間は固定です。</p>
    <dl>{ruleKeys.map(key => <div key={key}><dt>{ruleDetails[key][0]}</dt><dd>{ruleDetails[key][1]}</dd></div>)}</dl>
    <p>4止めは8の出札を判定した後で進行順に受付。7渡し・10捨て・12ボンバーで手札がなくなれば有効上がりです。</p>
    <div className="source-links"><a href="https://daifugojapan.com/rule-book" target="_blank" rel="noreferrer">日本大富豪連盟 公式ルールブック ↗</a><a href="https://daifugojapan.com/faq" target="_blank" rel="noreferrer">公式FAQ ↗</a></div>
  </dialog>;
}

function RulesPanel({ settings, edit, disabled, send }: { settings: Settings; edit: boolean; disabled: boolean; send: Send }) {
  const { preset, base, rules } = settings;
  const blocked = disabledRules(rules);
  const change = (next: Settings) => void send({ type: 'settings', settings: next });
  const choosePreset = (next: Settings['preset']) => {
    const nextBase = next === 'custom' ? base : next;
    change({ preset: next, base: nextBase, rules: presetRules(nextBase) });
  };
  const enabled = ruleKeys.filter(key => rules[key]);
  return <section className="panel rules-panel" aria-labelledby="rules-title">
    <div className="section-heading"><div><h2 id="rules-title">ルール設定</h2><p>{edit ? 'このセットで使うルールを選びます。' : 'ホストの設定がここに反映されます。'}</p></div></div>
    {edit ? <div className="segmented" aria-label="ルールの種類">
      {(Object.keys(presetNames) as Settings['preset'][]).map(key =>
        <button key={key} aria-pressed={preset === key} disabled={disabled} onClick={() => choosePreset(key)}>{presetNames[key]}</button>)}
    </div> : <strong className="preset-summary">{presetNames[preset]}</strong>}
    <div className="rule-summary"><span>ジョーカー {rules.jokers} 枚</span><span>手札 13 枚</span>{enabled.map(key => <span key={key}>{ruleDetails[key][0]}</span>)}</div>
    {preset === 'custom' && edit ? <div className="custom-rules">
      <label className="setting-field">ベース設定
        <select aria-label="ベース設定" value={base} disabled={disabled} onChange={event => {
          const next = event.currentTarget.value as Preset;
          change({ preset, base: next, rules: presetRules(next) });
        }}><option value="basic">基本</option><option value="federation">連盟4人制ベース</option></select>
      </label>
      <label className="setting-field">ジョーカー
        <select aria-label="ジョーカー" value={rules.jokers} disabled={disabled} onChange={event => {
          change({ ...settings, rules: normalizeRules({ ...rules, jokers: Number(event.currentTarget.value) as 0 | 1 | 2 }) });
        }}><option value="0">0 枚</option><option value="1">1 枚</option><option value="2">2 枚</option></select>
      </label>
      {ruleKeys.map(key =>
        <label key={key} className="rule-setting">
          <span><strong>{ruleDetails[key][0]}</strong><small>{blocked[key] || ruleDetails[key][1]}</small></span>
          <input type="checkbox" role="switch" aria-label={ruleDetails[key][0]} checked={rules[key]} disabled={disabled || !!blocked[key]}
            onChange={event => change({ ...settings, rules: normalizeRules({ ...rules, [key]: event.currentTarget.checked }) })} />
        </label>)}
    </div> : <details className="rule-readout"><summary>採用ルールの詳細</summary><dl>
      {ruleKeys.map(key => <div key={key}><dt>{ruleDetails[key][0]} <small>{rules[key] ? '有効' : '無効'}</small></dt><dd>{blocked[key] ?? ruleDetails[key][1]}</dd></div>)}
    </dl></details>}
  </section>;
}

function useCountdown(active: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [active]);
  return (deadline: number) => Math.max(0, Math.ceil((deadline - Math.max(now, Date.now())) / 1000));
}

function Participant({ player, seat, view, seconds }: { player?: Member; seat: Seat; view: RoomView; seconds: (deadline: number) => number }) {
  return <li className={`participant ${!player ? 'vacant' : ''}`} data-seat={seat}>
    <span className={`avatar ${seat === 1 || seat === 2 ? 'warm' : ''}`} aria-hidden="true">{Object.values(suitMarks)[seat]}</span>
    <span className="member-info"><strong>{player?.name ?? '空席'}</strong>
      <small>{player ? player.deadline ? `復帰待ち · 残り${seconds(player.deadline)}秒` : seat === view.host ? 'ホスト' : player.cpu ? 'CPU' : '参加中' : '開始時にCPUが参加'}</small></span>
    {seat === view.you && <span className="you">あなた</span>}
  </li>;
}

function Lobby({ view, online, busy, send }: { view: RoomView; online: boolean; busy: boolean; send: Send }) {
  const [copyStatus, setCopyStatus] = useState('');
  const host = view.host === view.you;
  const humans = view.seats.filter(player => !player.cpu).length;
  const waiting = view.seats.some(player => !!player.deadline);
  const seconds = useCountdown(waiting);
  const invite = `${window.location.origin}/room/${view.code}`;
  const inviteField = useRef<HTMLInputElement>(null);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(invite);
      setCopyStatus('招待リンクをコピーしました');
    } catch {
      inviteField.current?.focus();
      inviteField.current?.select();
      setCopyStatus('表示されたリンクを選択してコピーできます。');
    }
  }
  return <main className="page lobby">
    <div className="page-lead"><div className="eyebrow">セット {view.setNumber}</div><h1>対戦ロビー</h1><p>友だちに招待リンクを送って、この卓に集まりましょう。</p></div>
    <div className="lobby-grid">
      <section className="panel lobby-panel">
        <div className="section-heading"><h2>参加者</h2><span className="seat-count">{humans} / 4 人</span></div>
        <ul className="participants">{seats.map(seat =>
          <Participant key={seat} player={view.seats.find(player => player.seat === seat)} seat={seat} view={view} seconds={seconds} />)}</ul>
        <label className="invite-label" htmlFor="invite">招待リンク</label>
        <div className="invite-row">
          <input id="invite" ref={inviteField} value={invite} readOnly onFocus={event => event.currentTarget.select()} />
          <button className="secondary" onClick={() => void copyLink()}>コピー</button>
        </div>
        <p className="copy-status" aria-live="polite">{copyStatus}</p>
        {host ? <button className="primary full" onClick={() => void send({ type: 'start' })} disabled={!online || busy || waiting}>
          {waiting ? '参加者の復帰を待っています' : humans < 4 ? `CPU ${4 - humans}人を入れて開始` : '対戦を開始'} <span aria-hidden="true">→</span>
        </button> : <p className="waiting-box"><i className="dot waiting" /> ホストが開始するまでお待ちください</p>}
      </section>
      <RulesPanel settings={view.settings} edit={host} disabled={!online || busy} send={send} />
    </div>
  </main>;
}

function Opponent({ player, acting }: { player: Member; acting: boolean }) {
  return <div className={`opponent ${acting ? 'acting' : ''}`} data-seat={player.seat}>
    <div className="opponent-name"><span className="mini-suit" aria-hidden="true">{Object.values(suitMarks)[player.seat]}</span><strong>{player.name}</strong></div>
    <span className="opponent-count"><span className="mini-cards" aria-hidden="true" />{player.count}枚</span>
    <small>{player.deadline ? '再接続待ち' :
      [playerStatus[player.status] || (player.previousRank ? titles[player.previousRank - 1] : ''), player.cpu ? 'CPU' : '']
        .filter(Boolean).join(' · ') || (acting ? '手番' : ' ')}</small>
  </div>;
}

function Notice({ children }: { children: ReactNode }) {
  return <div className="connection-notice" role="status"><i className="dot waiting" />{children}</div>;
}

function GameTable({ view, online, busy, send }: { view: RoomView; online: boolean; busy: boolean; send: Send }) {
  const { choice } = view;
  const key = `${view.revision}/${choice?.type ?? 'wait'}`;
  const [selection, setSelection] = useState<{ key: string; cards: Card[]; move: string }>({ key: '', cards: [], move: '' });
  const cards = selection.key === key ? selection.cards : [];
  const selectedMove = selection.key === key ? selection.move : '';
  const disabled = !online || busy;
  const mine = view.seats.find(player => player.seat === view.you)!;
  const current = view.seats.find(player => player.seat === view.turn);
  const seconds = useCountdown(view.seats.some(player => !!player.deadline));
  const valid = choice?.type === 'turn' ? choice.moves.filter(move => move.cards.length === cards.length && move.cards.every(card => cards.includes(card))) : [];
  const move = valid.find(item => item.id === selectedMove) ?? (valid.length === 1 ? valid[0] : undefined);
  const pickCards = choice && 'cards' in choice ? choice : null;
  const handLimit = pickCards?.count ?? 13;
  const lowerRanks = pickCards?.type === 'exchange' && pickCards.lower
    ? pickCards.cards.map(cardRank).sort((a, b) => b - a).slice(0, handLimit) : null;
  const exchangeMatches = !lowerRanks || cards.map(cardRank).sort((a, b) => b - a).every((rank, index) => rank === lowerRanks[index]);
  const targetName = pickCards?.target === undefined ? '' : view.seats.find(player => player.seat === pickCards.target)?.name;
  const reversed = effectiveReverse(view.revolution, view.back);
  const participants = [1, 2, 3].map(offset => view.seats.find(player => player.seat === (view.you + offset) % 4)!);
  const rules = [
    view.revolution && '革命', view.back && '11バック', view.suitLock && `縛り ${view.suitLock.map(suit => suitMarks[suit]).join('')}`,
    view.numberLock && '数字縛り', view.direction === -1 && '逆回り',
  ].filter(Boolean);
  const headline = view.phase === 'exchange' ? 'カード交換' : choice?.type === 'turn' ? 'あなたの番です' :
    view.pending ? `${effectText[view.pending]} · ${current?.name ?? ''}` : `${current?.name ?? ''}の番`;

  function toggle(card: Card) {
    const next = cards.includes(card) ? cards.filter(item => item !== card) :
      handLimit === 1 ? [card] : cards.length < handLimit ? [...cards, card] : cards;
    setSelection({ key, cards: next, move: '' });
  }

  return <main className="page match">
    <div className="match-heading"><div><div className="eyebrow">セット {view.setNumber} <span>／</span> 第 {view.gameNumber} ゲーム</div>
      <h1>{phaseText[view.phase]}</h1></div><span className="pill">{presetNames[view.settings.preset]}</span></div>
    {view.seats.filter(player => player.deadline).map(player =>
      <Notice key={player.seat}>{player.name} の再接続を待っています。残り {seconds(player.deadline!)} 秒</Notice>)}
    <section className="felt-table" aria-label="対戦の場" data-turn={view.turn ?? ''}>
      <div className="opponents">{participants.map(player => <Opponent key={player.seat} player={player} acting={view.turn === player.seat} />)}</div>
      <div className="table-center">
        <div className="turn-status" data-testid="turn-status" aria-live="polite"><i className={view.turn === view.you ? 'dot online' : 'dot'} />{headline}</div>
        {view.field ? <div className="field">
          <div className="field-cards">{view.field.cards.map(card => <PlayingCard key={card} card={card} />)}</div>
          <small>{view.field.label} ・ {view.seats.find(player => player.seat === view.field?.seat)?.name}</small>
        </div> : <div className="field-empty"><span aria-hidden="true">♠</span>{view.phase === 'exchange' ? '全員の交換確定を待っています' : '場にカードはありません'}</div>}
      </div>
      <div className="game-rules"><span>{reversed ? '強さ 逆順' : '強さ 通常順'}</span>{rules.map(rule => <span key={String(rule)}>{rule}</span>)}</div>
    </section>
    <div className="action-log" aria-live="polite">{view.notices.join('  ·  ')}</div>
    <section className="hand-panel" aria-label="あなたの手札">
      <div className="hand-heading"><h2>あなたの手札 <span>{view.hand.length}枚</span></h2>
        <span>{mine.previousRank ? titles[mine.previousRank - 1] : mine.name}</span></div>
      {(pickCards || choice?.type === 'bomb') && <div className="choice-heading" role="status">
        {choice?.type === 'bomb' ? `12ボンバー · 捨てさせる数字を選んでください（あと${choice.count}回）` :
          pickCards?.type === 'exchange' ? `${targetName} に渡す札を ${pickCards.count} 枚選んでください。${pickCards.lower ? ' 強い札から選びます。' : ''}` :
          pickCards?.type === 'four' ? '4止め · 4を出すか、見送ってください。' :
          pickCards?.type === 'seven' ? `7渡し · ${targetName} に渡す札を ${pickCards.count} 枚選んでください。` :
          `10捨て · 捨てる札を ${pickCards?.count} 枚選んでください。`}
      </div>}
      <div className="hand-cards" data-testid="hand-cards">
        {view.hand.map(card => <PlayingCard key={card} card={card} selected={cards.includes(card)}
          disabled={disabled || !choice || choice.type === 'bomb' || !!pickCards && !pickCards.cards.includes(card)} onClick={() => toggle(card)} />)}
      </div>
      {valid.length > 1 && <label className="setting-field declaration">出し方を選ぶ
        <select aria-label="出し方を選ぶ" value={selectedMove} onChange={event => setSelection({ key, cards, move: event.currentTarget.value })}>
          <option value="">選択してください</option>{valid.map(item => <option value={item.id} key={item.id}>{moveLabel(item)}</option>)}
        </select></label>}
      {choice?.type === 'bomb' ? <div className="bomb-choices">{choice.ranks.map((rank: Rank) =>
        <button key={rank} className="secondary" disabled={disabled} onClick={() => void send({ type: 'bomb', rank })}>{rankLabel(rank)}</button>)}</div> :
        <div className="hand-actions">
          <span className="selection-message">
            {cards.length ? `${cards.length}枚選択${choice?.type === 'turn' && !valid.length ? ' · この組み合わせは出せません' :
              cards.length === handLimit && !exchangeMatches ? ' · 最も強い札を含めてください' : ''}` :
              view.phase === 'exchange' && mine.exchangeReady ? '交換を確定済み' : choice ? 'カードをタップして選択' : playerStatus[mine.status] || '相手の操作を待っています'}
          </span>
          {(!choice || choice.type === 'turn' || pickCards?.type === 'four') && <button className="secondary" disabled={disabled || !(choice?.type === 'turn' && choice.canPass || pickCards?.type === 'four')}
            onClick={() => void send({ type: pickCards?.type === 'four' ? 'skipFour' : 'pass' })}>{pickCards?.type === 'four' ? '見送る' : 'パス'}</button>}
          <button className="primary" disabled={disabled || (pickCards ? cards.length !== pickCards.count || !exchangeMatches : !move)}
            onClick={() => {
              if (pickCards) void send({ type: 'cards', cards });
              else if (move) void send({ type: 'play', move: move.id });
            }}>{pickCards ? pickCards.type === 'four' ? '4を出す' : '確定する' : '出す'} <span aria-hidden="true">→</span></button>
        </div>}
    </section>
  </main>;
}

function Results({ view, busy, send }: { view: RoomView; busy: boolean; send: Send }) {
  const host = view.you === view.host;
  return <main className="page results">
    <div className="page-lead"><div className="eyebrow">セット {view.setNumber} ／ 第 {view.gameNumber} ゲーム</div><h1>対戦結果</h1>
      <p>{view.gameNumber === setLength ? 'このセットの4ゲームが終了しました。' : '次のゲームに今回の階級が引き継がれます。'}</p></div>
    <section className="panel result-panel" aria-label="順位">
      <ol className="placements">{view.results?.map(item => {
        const player = view.seats.find(seat => seat.seat === item.seat)!;
        return <li key={item.seat}><span className="rank-number">{item.rank}</span><div><strong>{player.name}</strong>
          <small>{item.reason === 'foul' ? '反則上がり' : item.reason === 'downfall' ? '都落ち' : item.seat === view.you ? 'あなた' : player.cpu ? 'CPU' : ' '}</small></div>
          <span>{titles[item.rank - 1]}</span></li>;
      })}</ol>
      {host ? <div className="result-actions">
        {view.gameNumber < setLength && <button className="primary" disabled={busy} onClick={() => void send({ type: 'next' })}>次のゲームへ <span aria-hidden="true">→</span></button>}
        <button className="secondary" disabled={busy} onClick={() => void send({ type: 'newSet' })}>新しいセット</button>
      </div> : <p className="waiting-box"><i className="dot waiting" /> ホストの操作を待っています</p>}
    </section>
  </main>;
}

function App() {
  const route = window.location.pathname.match(/^\/room\/([^/]+)\/?$/);
  const code = route && roomPattern.test(route[1]) ? route[1] : null;
  const { view, status, sending, error, send } = useRoom(code);
  const [rules, setRules] = useState(false);
  const online = status === 'connected';
  let content;
  if (view) {
    content = view.phase === 'lobby' ? <Lobby view={view} online={online} busy={sending} send={send} /> :
      view.phase === 'results' ? <Results view={view} busy={!online || sending} send={send} /> :
      <GameTable view={view} online={online} busy={sending} send={send} />;
  } else if (!route || status === 'join') content = <Welcome code={code} />;
  else if (!code || status === 'missing' || status === 'expired') content = <Welcome code={null}
    message={status === 'expired' ? '席の接続が終了しました。ロビーに空席があれば、招待リンクを開き直して参加できます。' : '部屋が見つかりません。招待リンクを確認してください。'} />;
  else content = <main className="page"><Notice>{status === 'reconnecting' ? 'サーバーへ再接続しています…' : '部屋に接続しています…'}</Notice></main>;
  return <>
    <Header view={view} online={online} onRules={() => setRules(true)} />
    {view && !online && <div className="page banner"><Notice>通信が切れました。席を復元しています…</Notice></div>}
    {error && <div className="page banner"><p className="error" role="alert">{error}</p></div>}
    {content}
    <RuleModal open={rules} close={() => setRules(false)} />
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
