import { useLayoutEffect, useEffect, useRef, useState, type FormEvent, type ReactNode, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import { cardRank, rankLabel, suitMarks, type Card, type Rank } from '../game/cards.js';
import { seats, titles, type PublicPlay, type Seat } from '../game/game.js';
import { effectiveReverse, moveLabel } from '../game/moves.js';
import { disabledRules, normalizeRules, presetNames, presetRules, ruleDetails, ruleKeys, type Preset, type Settings } from '../game/rules.js';
import { motionMs, roomPattern, setLength, type RoomAction, type RoomView } from '../protocol.js';
import { useRoom } from './connection.js';
import { useTurnSound, type TurnSound } from './turn-sound.js';
import winVideo from './win.webm';
import loserMusic from './loser.mp3';
import fxKakumei from './effects/kakumei.webp';
import fxBomb from './effects/bomb.webp';
import fxDaifumin from './effects/daifumin.webp';
import fxStair from './effects/stair.webp';
import fxSkip from './effects/skip.webp';
import fxJoker from './effects/joker.webm';
import fxBack from './effects/back.webm';
import fxTen from './effects/ten.webm';
import fxEight from './effects/eight.webm';
import fxSeven from './effects/seven.webm';

const effectMedia: [RegExp, string][] = [
  [/^12ボンバー/, fxBomb],
  [/階段革命/, fxStair],
  [/革命/, fxKakumei],
  [/^8切り/, fxEight],
  [/^7渡し/, fxSeven],
  [/^10捨て/, fxTen],
  [/^5スキップ/, fxSkip],
  [/^11バック/, fxBack],
  [/都落ち/, fxDaifumin],
];
import { PlayingCard } from './PlayingCard.js';
import { SeatPortrait } from './SeatPortrait.js';
import './style.css';
import './table.css';

const phaseText = { lobby: 'ロビー', exchange: 'カード交換', playing: '対戦中', results: '対戦結果' };
const effectText = { seven: '7渡し', ten: '10捨て', bomb: '12ボンバー', four: '4止め' };
const playerStatus = { active: '', passed: '', valid: '上がり', foul: '反則上がり', downfall: '都落ち' };
type Send = (action: RoomAction) => Promise<void>;
type Member = RoomView['seats'][number];

function Header({ view, online, onRules, sound }: { view?: RoomView; online: boolean; onRules: () => void; sound: TurnSound }) {
  return <header className={view?.phase === 'playing' || view?.phase === 'exchange' ? 'site-header at-table' : 'site-header'}>
    <a className="brand" href="/" aria-label="大富豪卓 ホーム"><span className="brand-mark" aria-hidden="true">♠</span><span>大富豪卓</span></a>
    <div className="header-actions">
      {view && <span className="connection"><i className={online ? 'dot online' : 'dot waiting'} /><span className="connection-label">{online ? '接続中' : '再接続中'}</span></span>}
      {view && sound.available && <button className="quiet sound-toggle" type="button" data-sound-toggle
        aria-label="手番の通知音" aria-pressed={sound.ready} onClick={sound.toggle}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9h4l5-4v14l-5-4H3z" />
          {sound.ready ? <><path d="M15 9a4 4 0 0 1 0 6" /><path d="M18 6a8 8 0 0 1 0 12" /></> : <path d="m16 10 5 5m0-5-5 5" />}
        </svg><span>{sound.enabled && !sound.ready ? '音を有効化' : '通知音'}</span>
      </button>}
      <button className="quiet rule-link" onClick={onRules}><span aria-hidden="true">?</span> ルール</button>
    </div>
  </header>;
}

function Welcome({ code, message, onEnter }: { code: string | null; message?: string; onEnter: (code: string) => void }) {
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
      onEnter(result.code);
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

const savedRulesKey = 'daifugo-saved-rules';

function RulesPanel({ settings, edit, disabled, send }: { settings: Settings; edit: boolean; disabled: boolean; send: Send }) {
  const { preset, base, rules } = settings;
  const [saved, setSaved] = useState<Settings | null>(() => {
    try { const raw = localStorage.getItem(savedRulesKey); return raw ? JSON.parse(raw) as Settings : null; }
    catch { return null; }
  });
  const saveRules = () => {
    try { localStorage.setItem(savedRulesKey, JSON.stringify(settings)); } catch { /* ignore */ }
    setSaved(settings);
  };
  const [importError, setImportError] = useState('');
  const exportRules = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'daifugo-rules.json';
    link.click();
    URL.revokeObjectURL(url);
  };
  const importRules = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Settings;
      if (!parsed || typeof parsed !== 'object' || !parsed.rules) throw new Error('invalid');
      const next: Settings = {
        preset: parsed.preset === 'basic' || parsed.preset === 'federation' ? parsed.preset : 'custom',
        base: parsed.base === 'federation' ? 'federation' : 'basic',
        rules: normalizeRules(parsed.rules),
      };
      try { localStorage.setItem(savedRulesKey, JSON.stringify(next)); } catch { /* ignore */ }
      setSaved(next);
      setImportError('');
      change(next);
    } catch {
      setImportError('ルールファイルを読み込めませんでした');
    }
  };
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
    {edit && <div className="saved-rules">
      <button type="button" disabled={disabled} onClick={saveRules}>💾 ルールを保存</button>
      {saved && <button type="button" disabled={disabled} onClick={() => change({ ...saved, rules: normalizeRules(saved.rules) })}>保存したルールを適用</button>}
      <button type="button" disabled={disabled} onClick={exportRules}>⬇️ エクスポート</button>
      <label className="import-rules">⬆️ インポート
        <input type="file" accept="application/json,.json" disabled={disabled} aria-label="ルールをインポート"
          onChange={event => { void importRules(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} />
      </label>
      {importError && <small role="alert">{importError}</small>}
    </div>}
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

function Opponent({ player, acting, position, passing }: { passing: boolean; player: Member; acting: boolean; position: string }) {
  const status = player.deadline ? '再接続待ち' : player.exchangeReady ? '交換済み' :
    playerStatus[player.status] || (player.previousRank ? titles[player.previousRank - 1] : '');
  const half = (player.count - 1) / 2;
  return <div className={`opponent ${position}${acting ? ' acting' : ''}`} data-seat={player.seat} aria-current={acting || undefined}>
    <div className="back-fan" aria-hidden="true">
      {Array.from({ length: player.count }, (_, index) => {
        // Fan out from the centre and keep very large hands inside their seat.
        const offset = (index - half) * 6 / Math.max(half, 6);
        return <span className="card-back" key={index} style={{
          transform: `translate(${offset * 26}%, ${-offset * offset * .45}%) rotate(${-offset * 3}deg)`,
        }} />;
      })}
    </div>
    <div className="nameplate">
      <SeatPortrait seat={player.seat} />
      <div className="player-name"><strong title={player.name}>{player.name}</strong>
        <span className="opponent-count">{player.count}枚</span>
      </div>
      {passing && <Pass />}
      {acting && <span className="turn-pointer" aria-label="手番" />}
      {status && <small>{status}</small>}
      {player.cpu && player.name !== `CPU ${player.seat + 1}` && <small>CPU</small>}
    </div>
  </div>;
}

function Pass() {
  return <span className="pass-bubble" role="status">パス</span>;
}

function Bundle({ play, depth, arriving }: { play: PublicPlay; depth: number; arriving?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    if (arriving === undefined || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const match = node.closest('.match')!;
    const source = match.querySelector(`.opponent[data-seat="${play.seat}"] .back-fan`) ?? match.querySelector('.hand-cards')!;
    const start = source.getBoundingClientRect();
    const end = node.getBoundingClientRect();
    const dx = start.x + start.width / 2 - end.x - end.width / 2;
    const dy = start.y + start.height / 2 - end.y - end.height / 2;
    const animation = node.animate([
      { transform: `translate(${dx}px, ${dy}px) rotate(${dx < 0 ? -18 : 18}deg) scale(.56)` },
      { transform: 'translate(0, 0) scale(1)' },
    ], { duration: motionMs.deal - 30, delay: -arriving, easing: 'cubic-bezier(.2,.65,.35,1)' });
    return () => animation.cancel();
  }, [arriving, play.seat]);
  const count = play.cards.length;
  const columns = count > 6 ? Math.ceil(count / 2) : count;
  return <div ref={ref} className="bundle" data-source={play.seat} data-depth={depth} aria-hidden={depth > 0}>
    <div className={`field-cards${count > 2 ? ' spread' : ''}${count > 6 ? ' two-rows' : ''}`}
      style={{ '--columns': columns } as CSSProperties}>
      {play.cards.map(card => <PlayingCard key={card} card={card} />)}
    </div>
  </div>;
}

function Field({ view }: { view: RoomView }) {
  const { motion, plays } = view;
  const last = plays.at(-1);
  const pile = view.field || motion?.clear ? plays.slice(-4).filter(play => play.pile === last?.pile) : [];
  const sweepDelay = motion?.clear ? motionMs.read + (motion.kind === 'deal' ? motionMs.deal : 0) - motion.elapsed : 0;
  return <div className="table-center" aria-live="polite">
    <div className="crest" aria-hidden="true" />
    {last && pile.length > 0 && <>
      <div className={motion?.clear ? 'field sweeping' : 'field'} style={{
        animationDelay: sweepDelay + 'ms', animationDuration: motionMs.sweep + 'ms',
      }}>
        {pile.map((play, index) => <Bundle key={plays.length - pile.length + index} play={play}
          depth={pile.length - index - 1} arriving={play === last && motion?.kind === 'deal' ? motion.elapsed : undefined} />)}
      </div>
      <div className="field-label">
        {motion?.clear ? <strong>{view.notices.at(-1) === '8切り' ? '8切り' : '場流し'}</strong> :
          <><strong>{view.seats.find(p => p.seat === last.seat)?.name}</strong><span>{last.label}</span></>}
      </div>
    </>}
  </div>;
}

function Notice({ children }: { children: ReactNode }) {
  return <div className="connection-notice" role="status"><i className="dot waiting" />{children}</div>;
}


const effectArt: [RegExp, string, string][] = [
  [/^12ボンバー/, '💥', 'fx-bomb'],
  [/革命/, '🖕😤🖕', 'fx-kakumei'],
  [/^8切り/, '✂️', 'fx-cut'],
  [/^4止め/, '🛑', 'fx-stop'],
  [/^7渡し/, '🎁', 'fx-gift'],
  [/^10捨て/, '🗑️', 'fx-trash'],
  [/^5スキップ/, '⏭️', 'fx-skip'],
  [/^9リバース/, '🔄', 'fx-reverse'],
  [/^11バック/, '↩️', 'fx-back'],
  [/スペ3返し/, '♠3️⃣', 'fx-spade'],
  [/砂嵐/, '🌪️', 'fx-storm'],
  [/反則上がり/, '🚫', 'fx-foul'],
  [/都落ち/, '👑💔', 'fx-fall'],
  [/場流し/, '🌊', 'fx-clear'],
];

function EffectOverlay({ view }: { view: RoomView }) {
  const notice = view.notices.at(-1);
  const noticeKey = notice ? `n${view.notices.length}/${notice}` : null;
  const fieldKey = view.field ? `${view.field.seat}:${view.field.cards.join(',')}` : null;
  const special = view.field?.cards.some(card => card.startsWith('JK')) ? 'ジョーカー'
    : view.field?.label.startsWith('階段') ? '階段' : null;
  const [shown, setShown] = useState<{ key: string; notice: string } | null>(null);
  const seenNotice = useRef<string | null>(null);
  const seenField = useRef<string | null>(null);
  useEffect(() => {
    // Notice effects fire once, when a new notice is appended.
    if (notice && noticeKey && seenNotice.current !== noticeKey) {
      const first = seenNotice.current === null && view.notices.length > 1;
      seenNotice.current = noticeKey;
      if (!first && effectArt.some(([pattern]) => pattern.test(notice))) {
        setShown({ key: noticeKey, notice });
        const timer = setTimeout(() => setShown(current => current?.key === noticeKey ? null : current), 3000);
        return () => clearTimeout(timer);
      }
    }
    // Joker / stair fire once, when that exact play lands on the field.
    if (special && fieldKey && seenField.current !== fieldKey) {
      seenField.current = fieldKey;
      if (!notice || !effectArt.some(([pattern]) => pattern.test(notice))) {
        setShown({ key: fieldKey, notice: special });
        const timer = setTimeout(() => setShown(current => current?.key === fieldKey ? null : current), 3000);
        return () => clearTimeout(timer);
      }
    }
  }, [notice, noticeKey, special, fieldKey, view.notices.length]);
  if (!shown) return null;
  const media = shown.notice === 'ジョーカー' ? fxJoker
    : shown.notice === '階段' ? fxStair
    : effectMedia.find(([pattern]) => pattern.test(shown.notice))?.[1];
  const fallback = effectArt.find(([pattern]) => pattern.test(shown.notice));
  return <div key={shown.key} className={`effect-overlay ${fallback?.[2] ?? ''}`} aria-hidden="true">
    {media
      ? media.endsWith('.webm')
        ? <video className="effect-media" src={media} autoPlay muted playsInline />
        : <img className="effect-media" src={media} alt="" />
      : <div className="effect-art">{fallback?.[1]}</div>}
    <div className="effect-label">{shown.notice}</div>
  </div>;
}

function WinOverlay({ view }: { view: RoomView }) {
  const finished = view.seats.filter(player => player.status === 'valid' || player.status === 'foul' || player.status === 'downfall');
  const [shown, setShown] = useState<string | null>(null);
  const seen = useRef('');
  const key = finished.map(player => player.seat).join(',');
  useEffect(() => {
    if (!key || seen.current === key) return;
    seen.current = key;
    setShown(key);
    const timer = setTimeout(() => setShown(current => current === key ? null : current), 3000);
    return () => clearTimeout(timer);
  }, [key]);
  if (!shown) return null;
  const latestSeat = view.finishedOrder.at(-1);
  const latest = view.seats.find(player => player.seat === latestSeat);
  return <div className="win-overlay" aria-hidden="true">
    <video src={winVideo} autoPlay muted playsInline />
    <div className="effect-label">{latest ? `${latest.name} 上がり！` : '上がり！'}</div>
  </div>;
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
  const yourTurn = view.turn === view.you;
  const { motion } = view;
  const passing = motion?.kind === 'pass' ? motion.seat : null;
  const seconds = useCountdown(view.seats.some(player => !!player.deadline));
  const valid = choice?.type === 'turn' ? choice.moves.filter(move => move.cards.length === cards.length && move.cards.every(card => cards.includes(card))) : [];
  const move = valid.find(item => item.id === selectedMove) ?? (valid.length === 1 ? valid[0] : undefined);
  const pickCards = choice && 'cards' in choice ? choice : null;
  const eligible = (card: Card): boolean | undefined => {
    if (!choice) return undefined;
    if (choice.type === 'bomb') return choice.ranks.includes(cardRank(card) as Rank);
    if (pickCards) return pickCards.cards.includes(card);
    if (choice.type !== 'turn') return undefined;
    if (cards.includes(card)) return true;
    const wanted = [...cards, card];
    return choice.moves.some(move => wanted.every(item => move.cards.includes(item)));
  };
  const handLimit = pickCards?.count ?? view.hand.length;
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
  const headline = view.phase === 'exchange' ? '交換するカードを確認' : choice?.type === 'turn' ? 'あなたの番です' :
    view.pending ? `${effectText[view.pending]} · ${yourTurn ? 'あなた' : current?.name ?? ''}` :
    `${current?.name ?? ''} の番です`;

  function toggle(card: Card) {
    const next = cards.includes(card) ? cards.filter(item => item !== card) :
      handLimit === 1 ? [card] : cards.length < handLimit ? [...cards, card] : cards;
    setSelection({ key, cards: next, move: '' });
  }

  useEffect(() => {
    if (disabled || choice?.type !== 'turn' || choice.moves.length || !choice.canPass) return;
    const timer = setTimeout(() => void send({ type: 'pass' }), 700);
    return () => clearTimeout(timer);
  }, [choice, disabled, send]);

  const message = motion ? '' : !choice ? (mine.exchangeReady ? '交換を確定済み' : playerStatus[mine.status] || '相手の操作を待っています') :
    !cards.length ? (choice.type === 'turn' && !choice.moves.length ? '出せる札がありません' : 'カードをタップして選択') :
    choice.type === 'turn' && !valid.length ? `${cards.length}枚選択 · この組み合わせは出せません` :
    cards.length === handLimit && !exchangeMatches ? '最も強い札を含めてください' : `${cards.length}枚選択`;

  return <main className={`match${yourTurn ? ' your-turn' : ''}`}>
    <EffectOverlay view={view} />
    <WinOverlay view={view} />
    <video src={winVideo} preload="auto" muted playsInline aria-hidden="true" style={{ display: 'none' }} />
    {[fxJoker, fxBack, fxTen, fxEight, fxSeven].map(src =>
      <video key={src} src={src} preload="auto" muted playsInline aria-hidden="true" style={{ display: 'none' }} />)}
    {[fxKakumei, fxBomb, fxDaifumin, fxStair, fxSkip].map(src =>
      <img key={src} src={src} alt="" aria-hidden="true" style={{ display: 'none' }} />)}
    {current && <div className={`turn-banner${yourTurn ? ' mine' : ''}`} aria-live="polite">
      <SeatPortrait seat={current.seat} />
      <strong>{yourTurn ? '🔥 あなたの番！' : `${current.name} の番`}</strong>
    </div>}
    {view.seats.filter(player => player.deadline).map(player =>
      <Notice key={player.seat}>{player.name} の再接続を待っています。残り {seconds(player.deadline!)} 秒</Notice>)}
    <section className="felt-table" aria-label="対戦の場" data-turn={view.turn ?? ''}>
      <div className="match-heading">
        <h1 aria-label={`${phaseText[view.phase]} セット ${view.setNumber} 第 ${view.gameNumber} ゲーム`}>
          <span>セット {view.setNumber}</span>第 {view.gameNumber} ゲーム
        </h1>
        <span>{presetNames[view.settings.preset]}</span>
      </div>
      {participants.map((player, index) => <Opponent key={player.seat} player={player} acting={(motion?.seat ?? view.turn) === player.seat} passing={passing === player.seat}
        position={['left', 'across', 'right'][index]} />)}
      <Field view={view} />
      {!motion && <div className="turn-status" data-testid="turn-status" aria-live="polite"><span>{headline}</span></div>}
    </section>
    <section className="hand-panel" aria-label="あなたの手札" data-seat={view.you}>
      <div className="hand-heading">
        <div className="self" aria-current={yourTurn || undefined}><SeatPortrait seat={view.you} />
          {passing === view.you && <Pass />}
          <h2><strong title={mine.name}>{mine.name}</strong><span>あなた</span></h2>
          <span>{view.hand.length}枚</span>
          {mine.previousRank && <small>{titles[mine.previousRank - 1]}</small>}
        </div>
        <div className="game-rules"><span>{reversed ? '強さ 逆順' : '強さ 通常順'}</span>{rules.map(rule => <span key={String(rule)}>{rule}</span>)}</div>
      </div>
      {(pickCards || choice?.type === 'bomb') && <div className="choice-heading" role="status">
        {choice?.type === 'bomb' ? `12ボンバー · 捨てさせる数字の札をタップするか、数字を選んでください（あと${choice.count}回）` :
          pickCards?.type === 'exchange' ? `${targetName} に渡す札を ${pickCards.count} 枚選んでください。${pickCards.lower ? ' 強い札から選びます。' : ''}` :
          pickCards?.type === 'four' ? '4止め · 4を出すか、見送ってください。' :
          pickCards?.type === 'seven' ? `7渡し · ${targetName} に渡す札を ${pickCards.count} 枚選んでください。` :
          `10捨て · 捨てる札を ${pickCards?.count} 枚選んでください。`}
      </div>}
      {choice?.type === 'bomb' && <div className="bomb-choices" role="group" aria-label="12ボンバーで指定する数字">
        {choice.ranks.map((rank: Rank) =>
          <button key={rank} className="secondary" disabled={disabled} onClick={() => void send({ type: 'bomb', rank })}>{rankLabel(rank)}</button>)}
      </div>}
      <div className="hand-cards" data-testid="hand-cards">
        {view.hand.map(card => <PlayingCard key={card} card={card} selected={cards.includes(card)} eligible={eligible(card)}
          disabled={disabled || !choice || choice.type === 'bomb' && !choice.ranks.includes(cardRank(card) as Rank) || !!pickCards && !pickCards.cards.includes(card)}
          onClick={() => choice?.type === 'bomb' ? void send({ type: 'bomb', rank: cardRank(card) as Rank }) : toggle(card)} />)}
      </div>
      {valid.length > 1 && <label className="setting-field declaration">出し方を選ぶ
        <select aria-label="出し方を選ぶ" value={selectedMove} onChange={event => setSelection({ key, cards, move: event.currentTarget.value })}>
          <option value="">選択してください</option>{valid.map(item => <option value={item.id} key={item.id}>{moveLabel(item)}</option>)}
        </select></label>}
      {choice?.type !== 'bomb' &&
        <div className="hand-actions">
          <span className="selection-message" role="status">{message}</span>
          {(!choice || choice.type === 'turn' || pickCards?.type === 'four') && <button className="secondary" disabled={disabled || !(choice?.type === 'turn' && choice.canPass || pickCards?.type === 'four')}
            onClick={() => void send({ type: pickCards?.type === 'four' ? 'skipFour' : 'pass' })}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m3 5 5 5-5 5m7-10 5 5-5 5"/></svg>{pickCards?.type === 'four' ? '見送る' : 'パス'}</button>}
          <button className="primary" disabled={disabled || (pickCards ? cards.length !== pickCards.count || !exchangeMatches : !move)}
            onClick={() => {
              if (pickCards) void send({ type: 'cards', cards });
              else if (move) void send({ type: 'play', move: move.id });
            }}><svg aria-hidden="true" width="19" height="19" viewBox="0 0 22 22" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d="M4 18h14M11 14V3m-6 6 6-6 6 6"/></svg>{pickCards ? pickCards.type === 'four' ? '4を出す' : '確定する' : '出す'}</button>
        </div>}
    </section>
  </main>;
}

function Results({ view, busy, send }: { view: RoomView; busy: boolean; send: Send }) {
  const host = view.you === view.host;
  const won = view.results?.some(item => item.seat === view.you && item.rank === 1);
  const lost = view.results?.some(item => item.seat === view.you && item.rank === view.results!.length);
  return <main className="page results">
    <div className="page-lead"><div className="eyebrow">セット {view.setNumber} ／ 第 {view.gameNumber} ゲーム</div><h1>対戦結果</h1>
      <p>{view.gameNumber === setLength ? 'このセットの4ゲームが終了しました。' : '次のゲームに今回の階級が引き継がれます。'}</p></div>
    {won && <video className="win-video" src={winVideo} autoPlay loop muted playsInline aria-label="勝利アニメーション" />}
    {lost && <audio src={loserMusic} autoPlay loop aria-label="敗北BGM" />}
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

function RoomPage({ path, onEnter, sound }: { path: string; onEnter: (code: string) => void; sound: TurnSound }) {
  const route = path.match(/^\/room\/([^/]+)\/?$/);
  const code = route && roomPattern.test(route[1]) ? route[1] : null;
  const { view, status, sending, error, send } = useRoom(code);
  const [rules, setRules] = useState(false);
  const online = status === 'connected';
  const latestSound = useRef<string | null>(null);
  const cue = online && view?.phase === 'playing'
    ? `${view.code}/${view.revision}/${view.turn}/${view.notices.at(-1) ?? ''}/${view.field?.cards.join(',') ?? ''}` : null;
  const { enabled, ready, play, playNotice, playCourt, playWin } = sound;
  useEffect(() => {
    if (!cue || cue === latestSound.current || !view) return;
    if (!enabled) { latestSound.current = cue; return; }
    if (!ready) return;
    const notice = view.notices.at(-1);
    const court = view.field?.cards.map(cardRank).find(rank => rank === 12 || rank === 13);
    if (notice && playNotice(notice)) { /* power-card sound */ }
    else if (court) playCourt(court);
    else if (view.turn !== null) play(view.turn);
    latestSound.current = cue;
  }, [cue, enabled, ready, play, playNotice, playCourt, view]);
  const winCue = online && view?.phase === 'results' && view.results?.some(item => item.seat === view.you && item.rank === 1)
    ? `${view.code}/${view.setNumber}/${view.gameNumber}` : null;
  const latestWin = useRef<string | null>(null);
  useEffect(() => {
    if (!winCue || winCue === latestWin.current) return;
    if (!enabled || (ready && playWin())) latestWin.current = winCue;
  }, [winCue, enabled, ready, playWin]);
  let content;
  if (view) {
    content = view.phase === 'lobby' ? <Lobby view={view} online={online} busy={sending} send={send} /> :
      view.phase === 'results' ? <Results view={view} busy={!online || sending} send={send} /> :
      <GameTable view={view} online={online} busy={sending} send={send} />;
  } else if (!route || status === 'join') content = <Welcome code={code} onEnter={onEnter} />;
  else if (!code || status === 'missing' || status === 'expired') content = <Welcome code={null} onEnter={onEnter}
    message={status === 'expired' ? '席の接続が終了しました。ロビーに空席があれば、招待リンクを開き直して参加できます。' : '部屋が見つかりません。招待リンクを確認してください。'} />;
  else content = <main className="page"><Notice>{status === 'reconnecting' ? 'サーバーへ再接続しています…' : '部屋に接続しています…'}</Notice></main>;
  return <>
    <Header view={view} online={online} onRules={() => setRules(true)} sound={sound} />
    {view && !online && <div className="page banner"><Notice>通信が切れました。席を復元しています…</Notice></div>}
    {error && <div className="page banner"><p className="error" role="alert">{error}</p></div>}
    {content}
    <RuleModal open={rules} close={() => setRules(false)} />
  </>;
}

function App() {
  const sound = useTurnSound();
  const [location, setLocation] = useState(() => ({ path: window.location.pathname, key: 0 }));

  useEffect(() => {
    const update = () => setLocation(current => ({ path: window.location.pathname, key: current.key + 1 }));
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);

  function enter(code: string) {
    const path = `/room/${code}`;
    if (window.location.pathname !== path) window.history.pushState(null, '', path);
    setLocation(current => ({ path, key: current.key + 1 }));
  }

  return <RoomPage key={location.key} path={location.path} onEnter={enter} sound={sound} />;
}

createRoot(document.getElementById('root')!).render(<App />);
