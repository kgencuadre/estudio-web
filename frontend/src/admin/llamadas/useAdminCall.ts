import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, getAdminToken } from '../../api';
import { t } from '../../lib/terms';
import { startCallRecorder, uploadCallRecording, type CallRecorder } from './callRecorder';

export interface IncomingCall {
  call_id: string;
  caller_name: string;
  phone: string;
  created_at: number;
  /** Llamada saliente que aún no contesta el visitante. */
  calling?: boolean;
}

const FALLBACK_ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

async function loadIceServers(): Promise<RTCIceServer[]> {
  try {
    const data = await apiFetch<{ ice_servers: RTCIceServer[] }>('/api/admin/calls/ice', {}, true);
    return data.ice_servers?.length ? data.ice_servers : FALLBACK_ICE_SERVERS;
  } catch {
    return FALLBACK_ICE_SERVERS;
  }
}

const END_NOTICES: Record<string, string> = {
  rejected: t('{El|La cliente} rechazó la llamada.'),
  timeout: t('{El|La cliente} no contestó.'),
};

function wsUrl(path: string): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${path}`;
}

function playRingBeep(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 660;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
    osc.onended = () => void ctx.close().catch(() => {});
  } catch {
    // Algunos navegadores bloquean el audio hasta que el usuario interactúe.
  }
}

export function useAdminCall(authenticated: boolean) {
  const [incoming, setIncoming] = useState<IncomingCall | null>(null);
  const [active, setActive] = useState<IncomingCall | null>(null);
  const [muted, setMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [notice, setNotice] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const recorderRef = useRef<CallRecorder | null>(null);
  const activeIdRef = useRef<string>('');
  const incomingIdRef = useRef<string>('');
  const cancelOutboundRef = useRef(false);

  const cleanupPeer = useCallback(() => {
    const recorder = recorderRef.current;
    const recordedCallId = activeIdRef.current;
    recorderRef.current = null;
    if (recorder && recordedCallId) {
      void recorder.stop().then((blob) => (blob ? uploadCallRecording(recordedCallId, blob) : undefined));
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    pendingIceRef.current = [];
    activeIdRef.current = '';
    setMuted(false);
  }, []);

  useEffect(() => {
    if (!active) {
      setElapsed(0);
      return;
    }
    const id = window.setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  useEffect(() => {
    if (!incoming) return;
    playRingBeep();
    const id = window.setInterval(playRingBeep, 2400);
    return () => window.clearInterval(id);
  }, [incoming]);

  useEffect(() => {
    if (!authenticated) {
      cleanupPeer();
      setIncoming(null);
      setActive(null);
      return;
    }

    let closed = false;
    let timer = 0;

    const connect = () => {
      const token = getAdminToken();
      if (!token || closed) return;
      const ws = new WebSocket(wsUrl(`/api/admin/calls/ws?token=${encodeURIComponent(token)}`));
      wsRef.current = ws;

      ws.onmessage = async (event) => {
        let msg: {
          type?: string;
          call?: IncomingCall;
          calls?: IncomingCall[];
          call_id?: string;
          reason?: string;
          sdp?: RTCSessionDescriptionInit;
          candidate?: RTCIceCandidateInit;
        };
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (msg.type === 'active_calls' && msg.calls && msg.calls.length > 0 && !activeIdRef.current) {
          const first = msg.calls[0];
          incomingIdRef.current = first.call_id;
          setIncoming(first);
          setNotice('');
          return;
        }
        if (msg.type === 'incoming_call' && msg.call) {
          if (!activeIdRef.current) {
            incomingIdRef.current = msg.call.call_id;
            setIncoming(msg.call);
            setNotice('');
          }
          return;
        }
        if ((msg.type === 'call_claimed' || msg.type === 'call_ended' || msg.type === 'call_unavailable') && msg.call_id) {
          if (incomingIdRef.current === msg.call_id) {
            incomingIdRef.current = '';
            setIncoming(null);
          }
          if (activeIdRef.current === msg.call_id) {
            cleanupPeer();
            setActive(null);
            setNotice('Llamada finalizada.');
          }
          return;
        }
        if (msg.type === 'outbound_started' && msg.call) {
          if (cancelOutboundRef.current) {
            cancelOutboundRef.current = false;
            ws.send(JSON.stringify({ type: 'hangup', call_id: msg.call.call_id }));
            return;
          }
          activeIdRef.current = msg.call.call_id;
          setActive({ ...msg.call, calling: true });
          return;
        }
        if (msg.type === 'visitor_offline') {
          cleanupPeer();
          setActive(null);
          setNotice(t('{El|La cliente} ya no está en la web.'));
          return;
        }
        if (msg.type === 'accepted' && msg.call_id === activeIdRef.current) {
          setElapsed(0);
          setActive((current) => (current ? { ...current, calling: false } : current));
          return;
        }
        if (msg.type === 'ended' && msg.call_id === activeIdRef.current) {
          cleanupPeer();
          setActive(null);
          setNotice(END_NOTICES[msg.reason ?? ''] ?? 'El visitante colgó la llamada.');
          return;
        }
        if (msg.type === 'offer' && msg.sdp && msg.call_id === activeIdRef.current && pcRef.current) {
          const pc = pcRef.current;
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          for (const c of pendingIceRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
          }
          pendingIceRef.current = [];
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'answer', call_id: msg.call_id, sdp: pc.localDescription }));
          }
          return;
        }
        if (msg.type === 'ice' && msg.candidate && msg.call_id === activeIdRef.current && pcRef.current) {
          const pc = pcRef.current;
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
          } else {
            pendingIceRef.current.push(msg.candidate);
          }
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (!closed) {
          timer = window.setTimeout(connect, 4000);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      window.clearTimeout(timer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      cleanupPeer();
    };
  }, [authenticated, cleanupPeer]);

  /** Micrófono y conexión de audio listos para una llamada, entrante o saliente. */
  const preparePeer = useCallback(async (): Promise<boolean> => {
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      setNotice('Este navegador no soporta llamadas WebRTC.');
      return false;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setNotice('No se pudo usar el micrófono. Revisa el permiso del navegador.');
      return false;
    }
    streamRef.current = stream;
    const pc = new RTCPeerConnection({ iceServers: await loadIceServers() });
    pcRef.current = pc;
    for (const track of stream.getTracks()) {
      pc.addTrack(track, stream);
    }
    pc.ontrack = (event) => {
      const audio = remoteAudioRef.current;
      if (audio && event.streams[0]) {
        audio.srcObject = event.streams[0];
        void audio.play().catch(() => {});
        if (!recorderRef.current) recorderRef.current = startCallRecorder(stream, event.streams[0]);
      }
    };
    pc.onicecandidate = (event) => {
      if (event.candidate && activeIdRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({
          type: 'ice',
          call_id: activeIdRef.current,
          candidate: event.candidate.toJSON(),
        }));
      }
    };
    return true;
  }, []);

  const accept = useCallback(async () => {
    if (!incoming || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const current = incoming;
    if (!(await preparePeer())) return;
    activeIdRef.current = current.call_id;
    incomingIdRef.current = '';
    setIncoming(null);
    setActive(current);
    setNotice('');
    wsRef.current?.send(JSON.stringify({ type: 'accept', call_id: current.call_id }));
  }, [incoming, preparePeer]);

  /** Llama a un cliente que sigue en la web; él verá Aceptar o Rechazar. */
  const callVisitor = useCallback(async (logId: number, name: string, phone: string) => {
    if (active || incoming) {
      setNotice('Ya hay una llamada en curso.');
      return;
    }
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setNotice('Sin conexión con el servidor de llamadas. Intenta de nuevo.');
      return;
    }
    cancelOutboundRef.current = false;
    if (!(await preparePeer())) return;
    setNotice('');
    setActive({ call_id: '', caller_name: name, phone, created_at: Date.now() / 1000, calling: true });
    wsRef.current?.send(JSON.stringify({ type: 'call_visitor', log_id: logId }));
  }, [active, incoming, preparePeer]);

  const reject = useCallback(() => {
    if (!incoming) return;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'reject', call_id: incoming.call_id }));
    }
    incomingIdRef.current = '';
    setIncoming(null);
  }, [incoming]);

  const hangup = useCallback(() => {
    const id = active?.call_id || activeIdRef.current;
    if (id && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'hangup', call_id: id }));
    } else if (!id) {
      cancelOutboundRef.current = true;
    }
    cleanupPeer();
    setActive(null);
    setNotice('Llamada finalizada.');
  }, [active, cleanupPeer]);

  const toggleMute = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    setMuted((current) => {
      const next = !current;
      for (const track of stream.getAudioTracks()) track.enabled = !next;
      return next;
    });
  }, []);

  const dismissNotice = useCallback(() => setNotice(''), []);

  return {
    incoming,
    active,
    muted,
    elapsed,
    notice,
    remoteAudioRef,
    accept,
    callVisitor,
    reject,
    hangup,
    toggleMute,
    dismissNotice,
  };
}
