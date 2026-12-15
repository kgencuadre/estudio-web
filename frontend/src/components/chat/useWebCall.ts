import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../api';

export type WebCallPhase = 'idle' | 'connecting' | 'ringing' | 'active' | 'ended' | 'error';

interface CallCreated {
  call_id: string;
  client_token: string;
  ice_servers: RTCIceServer[];
}

function wsUrl(path: string): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${path}`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const VISITOR_KEY = 'studio_visitor_id';
const PRESENCE_RETRY_MS = 5000;
const INVITE_MAX_MS = 65000;

interface CallInvite extends CallCreated {
  type?: string;
}

/** Identificador aleatorio y anónimo del navegador: permite que el estudio llame si sigues en la web. */
function getVisitorId(): string {
  try {
    const saved = window.localStorage.getItem(VISITOR_KEY);
    if (saved && /^[A-Za-z0-9_-]{16,40}$/.test(saved)) return saved;
    const bytes = new Uint8Array(18);
    window.crypto.getRandomValues(bytes);
    const fresh = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 32);
    window.localStorage.setItem(VISITOR_KEY, fresh);
    return fresh;
  } catch {
    return '';
  }
}

export function useWebCall(phone: string, callsEnabled = true) {
  const [visitorId] = useState(getVisitorId);
  const [invite, setInvite] = useState<CallInvite | null>(null);
  const [phase, setPhase] = useState<WebCallPhase>('idle');
  const [muted, setMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [notice, setNotice] = useState('');

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);

  const cleanup = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.onopen = null;
      wsRef.current.onmessage = null;
      wsRef.current.onclose = null;
      wsRef.current.onerror = null;
      if (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING) {
        wsRef.current.close();
      }
      wsRef.current = null;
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
    setMuted(false);
  }, []);

  useEffect(() => cleanup, [cleanup]);

  useEffect(() => {
    if (phase !== 'active') {
      setElapsed(0);
      return;
    }
    const id = window.setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  /** Conecta la llamada (creada por el visitante o aceptada desde una invitación del estudio). */
  const runCall = useCallback(async (created: CallCreated, stream: MediaStream) => {
    const pc = new RTCPeerConnection({ iceServers: created.ice_servers });
    pcRef.current = pc;
    for (const track of stream.getTracks()) {
      pc.addTrack(track, stream);
    }

    pc.ontrack = (event) => {
      const audio = remoteAudioRef.current;
      if (audio && event.streams[0]) {
        audio.srcObject = event.streams[0];
        void audio.play().catch(() => {});
      }
    };

    const ws = new WebSocket(wsUrl(`/api/calls/ws/${encodeURIComponent(created.call_id)}?token=${encodeURIComponent(created.client_token)}`));
    wsRef.current = ws;

    pc.onicecandidate = (event) => {
      if (event.candidate && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ice', candidate: event.candidate.toJSON() }));
      }
    };

    ws.onopen = async () => {
      setPhase('ringing');
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'offer', sdp: pc.localDescription }));
        }
      } catch {
        cleanup();
        setPhase('error');
        setNotice('No se pudo iniciar la llamada.');
      }
    };

    ws.onmessage = async (event) => {
      let msg: { type?: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit; reason?: string };
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (msg.type === 'accepted') {
        setPhase('active');
        return;
      }
      if (msg.type === 'answer' && msg.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        for (const candidate of pendingIceRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        }
        pendingIceRef.current = [];
        setPhase('active');
        return;
      }
      if (msg.type === 'ice' && msg.candidate) {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        } else {
          pendingIceRef.current.push(msg.candidate);
        }
        return;
      }
      if (msg.type === 'ended') {
        cleanup();
        setPhase('ended');
        if (msg.reason === 'rejected') setNotice('Llamada rechazada.');
        else if (msg.reason === 'timeout') setNotice('Nadie contestó a tiempo.');
        else setNotice('Llamada finalizada.');
      }
    };

    ws.onerror = () => {
      cleanup();
      setPhase('error');
      setNotice('Se perdió la conexión de la llamada.');
    };

    ws.onclose = () => {
      setPhase((current) => {
        if (current === 'connecting' || current === 'ringing' || current === 'active') {
          cleanup();
          return 'ended';
        }
        return current;
      });
    };
  }, [cleanup]);

  const start = useCallback(async () => {
    if (phase === 'connecting' || phase === 'ringing' || phase === 'active') return;
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      setPhase('error');
      setNotice('Tu navegador no permite llamadas de voz desde la web.');
      return;
    }

    setPhase('connecting');
    setNotice('');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setPhase('error');
      setNotice('No se pudo usar el micrófono. Revisa el permiso del navegador.');
      return;
    }
    streamRef.current = stream;

    let created: CallCreated;
    try {
      created = await apiFetch<CallCreated>('/api/calls/web', {
        method: 'POST',
        body: JSON.stringify({ caller_name: 'Visitante web', phone: phone.trim(), visitor_id: visitorId }),
      });
    } catch (error) {
      cleanup();
      setPhase('error');
      setNotice(error instanceof Error ? error.message : 'Las llamadas web no están disponibles.');
      return;
    }

    await runCall(created, stream);
  }, [cleanup, phase, phone, runCall, visitorId]);

  const presenceRef = useRef<WebSocket | null>(null);
  const phaseRef = useRef<WebCallPhase>('idle');
  phaseRef.current = phase;

  useEffect(() => {
    if (!callsEnabled || !visitorId) return;
    let closed = false;
    let retry = 0;
    let expire = 0;
    const connect = () => {
      const ws = new WebSocket(wsUrl(`/api/calls/presence?visitor=${encodeURIComponent(visitorId)}`));
      presenceRef.current = ws;
      ws.onmessage = (event) => {
        let msg: CallInvite & { type?: string };
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (msg.type === 'invite' && msg.call_id && msg.client_token) {
          if (phaseRef.current === 'connecting' || phaseRef.current === 'ringing' || phaseRef.current === 'active') {
            ws.send(JSON.stringify({ type: 'decline', call_id: msg.call_id }));
            return;
          }
          setInvite(msg);
          window.clearTimeout(expire);
          expire = window.setTimeout(() => setInvite(null), INVITE_MAX_MS);
        } else if (msg.type === 'invite_ended') {
          setInvite((current) => (current?.call_id === msg.call_id ? null : current));
        }
      };
      ws.onclose = () => {
        if (presenceRef.current === ws) presenceRef.current = null;
        if (!closed) retry = window.setTimeout(connect, PRESENCE_RETRY_MS);
      };
    };
    connect();
    return () => {
      closed = true;
      window.clearTimeout(retry);
      window.clearTimeout(expire);
      presenceRef.current?.close();
      presenceRef.current = null;
    };
  }, [callsEnabled, visitorId]);

  const declineInvite = useCallback(() => {
    if (invite && presenceRef.current?.readyState === WebSocket.OPEN) {
      presenceRef.current.send(JSON.stringify({ type: 'decline', call_id: invite.call_id }));
    }
    setInvite(null);
  }, [invite]);

  const acceptInvite = useCallback(async () => {
    if (!invite) return;
    const current = invite;
    setInvite(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      presenceRef.current?.send(JSON.stringify({ type: 'decline', call_id: current.call_id }));
      setPhase('error');
      setNotice('Tu navegador no permite llamadas de voz desde la web.');
      return;
    }
    setPhase('connecting');
    setNotice('');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      presenceRef.current?.send(JSON.stringify({ type: 'decline', call_id: current.call_id }));
      setPhase('error');
      setNotice('No se pudo usar el micrófono. Revisa el permiso del navegador.');
      return;
    }
    streamRef.current = stream;
    await runCall(current, stream);
  }, [invite, runCall]);

  const hangup = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'hangup' }));
    }
    cleanup();
    setPhase('ended');
    setNotice('Llamada finalizada.');
  }, [cleanup]);

  const toggleMute = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    setMuted((current) => {
      const next = !current;
      for (const track of stream.getAudioTracks()) track.enabled = !next;
      return next;
    });
  }, []);

  const dismiss = useCallback(() => {
    setPhase('idle');
    setNotice('');
  }, []);

  return { phase, muted, elapsed, notice, remoteAudioRef, invite, start, hangup, toggleMute, dismiss, acceptInvite, declineInvite };
}
