import { useCallback, useEffect, useRef, useState } from 'react';

const preference = 'daifugo-turn-sound';

function prefersSound() {
  try { return localStorage.getItem(preference) !== 'off'; }
  catch { return true; }
}

export function useTurnSound() {
  const context = useRef<AudioContext | null>(null);
  const [enabled, setEnabled] = useState(prefersSound);
  const [running, setRunning] = useState(false);
  const Constructor = window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  const unlock = useCallback(() => {
    if (!Constructor) return;
    try {
      const audio = context.current ?? new Constructor();
      if (!context.current) {
        context.current = audio;
        audio.onstatechange = () => setRunning(audio.state === 'running');
      }
      if (audio.state === 'running') setRunning(true);
      else void audio.resume().then(() => setRunning(audio.state === 'running')).catch(() => {});
    } catch {
      setRunning(false);
    }
  }, [Constructor]);

  useEffect(() => {
    if (!enabled || !Constructor) return;
    const onGesture = (event: Event) => {
      if (event.isTrusted && !(event.target instanceof Element && event.target.closest('[data-sound-toggle]'))) unlock();
    };
    window.addEventListener('click', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    return () => {
      window.removeEventListener('click', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
    };
  }, [Constructor, enabled, unlock]);

  useEffect(() => () => {
    const audio = context.current;
    if (audio) {
      audio.onstatechange = null;
      void audio.close().catch(() => {});
    }
    context.current = null;
  }, []);

  const tone = useCallback((f0: number, f1: number, delay: number, dur: number, type: OscillatorType, vol: number) => {
    const audio = context.current;
    if (!audio || audio.state !== 'running') return false;
    const time = audio.currentTime + 0.015 + delay;
    const note = audio.createOscillator();
    const envelope = audio.createGain();
    note.type = type;
    note.frequency.setValueAtTime(f0, time);
    note.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), time + dur);
    envelope.gain.setValueAtTime(0, time);
    envelope.gain.linearRampToValueAtTime(vol, time + 0.025);
    envelope.gain.exponentialRampToValueAtTime(0.001, time + dur);
    note.connect(envelope).connect(audio.destination);
    note.start(time);
    note.stop(time + dur + 0.05);
    return true;
  }, []);

  // Funky per-player turn sounds: lips kiss, devil heart, cherry pops, bunny squeaks.
  const play = useCallback((seat = 0) => {
    if (seat === 1) { tone(196, 185, 0, .32, 'sawtooth', .09); tone(277, 262, 0, .32, 'sawtooth', .09); return tone(98, 92, 0, .36, 'square', .07); }
    if (seat === 2) { tone(660, 924, 0, .12, 'triangle', .18); tone(880, 1232, .09, .12, 'triangle', .18); return tone(1320, 1848, .18, .14, 'triangle', .18); }
    if (seat === 3) { tone(1600, 2400, 0, .09, 'sine', .15); tone(1600, 2400, .12, .09, 'sine', .15); return tone(2000, 3000, .24, .14, 'sine', .15); }
    tone(900, 1800, 0, .12, 'sine', .17);
    return tone(1400, 700, .13, .16, 'sine', .17);
  }, [tone]);

  // Erotic synth moans: feminine = high breathy pitch bends, masculine = low grunts.
  const moan = useCallback((base: number, count: number, dur = .34) => {
    const audio = context.current;
    if (!audio || audio.state !== 'running') return false;
    for (let i = 0; i < count; i++) {
      const f = base * (1 + i * .18);
      const time = audio.currentTime + 0.015 + i * (dur * .68);
      const note = audio.createOscillator();
      const vibrato = audio.createOscillator();
      const vibratoGain = audio.createGain();
      const envelope = audio.createGain();
      note.type = 'sine';
      note.frequency.setValueAtTime(f * .92, time);
      note.frequency.exponentialRampToValueAtTime(f * 1.5, time + dur * .55);
      note.frequency.exponentialRampToValueAtTime(f * 1.12, time + dur);
      vibrato.frequency.value = 11 + i * 2;
      vibratoGain.gain.value = f * .05;
      vibrato.connect(vibratoGain).connect(note.frequency);
      envelope.gain.setValueAtTime(0, time);
      envelope.gain.linearRampToValueAtTime(.19, time + dur * .3);
      envelope.gain.exponentialRampToValueAtTime(.001, time + dur);
      note.connect(envelope).connect(audio.destination);
      note.start(time); vibrato.start(time);
      note.stop(time + dur + .05); vibrato.stop(time + dur + .05);
      tone(f * 2, f * 2.7, i * (dur * .68), dur * .8, 'triangle', .05);
    }
    return true;
  }, [tone]);

  const slap = useCallback((delay = 0) => {
    tone(320, 70, delay, .09, 'square', .14);
    return tone(1400, 500, delay, .05, 'triangle', .1);
  }, [tone]);

  const playNotice = useCallback((notice: string) => {
    if (/12ボンバー/.test(notice)) { slap(0); slap(.22); return moan(620, 4, .3); }            // Queen: feminine
    if (/革命/.test(notice)) { tone(110, 55, 0, .5, 'sawtooth', .14); slap(.1); return moan(150, 3, .4); } // masculine roar
    if (/8切り/.test(notice)) { slap(0); return moan(760, 3, .22); }
    if (/11バック/.test(notice)) return moan(540, 2, .26);
    if (/7渡し/.test(notice)) return moan(680, 1, .3);
    if (/10捨て/.test(notice)) return moan(480, 1, .3);
    if (/5スキップ/.test(notice)) return moan(840, 2, .18);
    if (/9リバース/.test(notice)) { tone(500, 1000, 0, .18, 'sine', .15); return tone(1000, 500, .18, .18, 'sine', .15); }
    if (/スペ3/.test(notice)) return moan(920, 1, .24);
    if (/4止め/.test(notice)) return tone(180, 90, 0, .3, 'square', .12);
    if (/反則|都落ち/.test(notice)) return moan(220, 2, .42);
    if (/場流し|砂嵐/.test(notice)) return moan(560, 2, .28);
    return false;
  }, [moan, tone]);

  // King played: masculine grunt. Queen played (no bomb): feminine moan.
  const playCourt = useCallback((rank: number) => { if (rank === 13) { slap(0); return moan(125, 3, .38); } return moan(640, 3, .3); }, [moan, slap]);

  const ready = enabled && running;
  function toggle() {
    const next = !ready;
    setEnabled(next);
    try { localStorage.setItem(preference, next ? 'on' : 'off'); }
    catch { /* Use the current tab's setting when storage is unavailable. */ }
    if (next) unlock();
  }

  // Long win climax: rising moans, slaps, final scream.
  const playWin = useCallback(() => {
    slap(0); slap(.35); slap(.7);
    moan(560, 6, .36);
    moan(125, 3, .42);
    return moan(880, 3, .5);
  }, [moan, slap]);

  return { available: !!Constructor, enabled, ready, toggle, play, playNotice, playCourt, playWin };
}

export type TurnSound = ReturnType<typeof useTurnSound>;
