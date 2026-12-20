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

  const play = useCallback(() => {
    const audio = context.current;
    if (!audio || audio.state !== 'running') return false;
    const start = audio.currentTime + 0.015;
    for (const [index, frequency] of [660, 880].entries()) {
      const time = start + index * 0.11;
      const note = audio.createOscillator();
      const envelope = audio.createGain();
      note.frequency.value = frequency;
      envelope.gain.setValueAtTime(0, time);
      envelope.gain.linearRampToValueAtTime(0.14, time + 0.025);
      envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.21);
      note.connect(envelope).connect(audio.destination);
      note.start(time);
      note.stop(time + 0.22);
    }
    return true;
  }, []);

  const ready = enabled && running;
  function toggle() {
    const next = !ready;
    setEnabled(next);
    try { localStorage.setItem(preference, next ? 'on' : 'off'); }
    catch { /* Use the current tab's setting when storage is unavailable. */ }
    if (next) unlock();
  }

  return { available: !!Constructor, enabled, ready, toggle, play };
}

export type TurnSound = ReturnType<typeof useTurnSound>;
