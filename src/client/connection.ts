import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ClientEvents, RoomAction, RoomView, ServerEvents } from '../protocol.js';

type Status = 'connecting' | 'connected' | 'reconnecting' | 'join' | 'missing' | 'expired';
type TableSocket = Socket<ServerEvents, ClientEvents>;

function requestId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function useRoom(code: string | null) {
  const [view, setView] = useState<RoomView>();
  const [status, setStatus] = useState<Status>('connecting');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const socketRef = useRef<TableSocket | null>(null);
  const sendingRef = useRef(false);

  useEffect(() => {
    if (!code) return;
    let hasJoined = false;
    const socket: TableSocket = io({ auth: { code }, reconnectionDelayMax: 3000 });
    socketRef.current = socket;
    socket.on('view', next => {
      hasJoined = true;
      setStatus('connected');
      setView(current => current && current.version > next.version ? current : next);
    });
    socket.on('disconnect', reason => {
      if (reason === 'io server disconnect') {
        setView(undefined);
        setStatus('expired');
      } else setStatus('reconnecting');
    });
    socket.on('connect_error', failure => {
      if (failure.message === 'MISSING' || failure.message === 'SEAT' || failure.message === 'INVALID') {
        setView(undefined);
        setStatus(failure.message === 'SEAT' ? (hasJoined ? 'expired' : 'join') : 'missing');
      } else if (failure.message === 'LIMIT') {
        setStatus('expired');
        setError('接続数の上限に達しました。');
      } else setStatus('reconnecting');
    });
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [code]);

  async function send(action: RoomAction) {
    const socket = socketRef.current;
    if (!socket?.connected || !view || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError('');
    const command = { id: requestId(), revision: view.revision, action };
    try {
      let result;
      try {
        result = await socket.timeout(2500).emitWithAck('command', command);
      } catch {
        if (!socket.connected) throw new Error();
        result = await socket.timeout(2500).emitWithAck('command', command);
      }
      if (!result.ok) setError(result.error);
    } catch {
      setError('操作結果を確認できませんでした。最新の画面を確認してください。');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  return { view, status, error, sending, send };
}
