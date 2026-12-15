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

export function useWebCall(phone: string) {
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
        body: JSON.stringify({ caller_name: 'Visitante web', phone: phone.trim() }),
      });
    } catch (error) {
      cleanup();
      setPhase('error');
      setNotice(error instanceof Error ? error.message : 'Las llamadas web no están disponibles.');
      return;
    }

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
  }, [cleanup, phase, phone]);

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

  return { phase, muted, elapsed, notice, remoteAudioRef, start, hangup, toggleMute, dismiss };
}
