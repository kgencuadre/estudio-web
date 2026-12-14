import { useEffect, useRef, useState } from 'react';

const FORMATS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

/** Graba una nota de voz que se puede pausar; `stop` entrega el archivo y `cancel` la tira. */
export function useGrabadora() {
  const recorder = useRef<MediaRecorder | null>(null);
  const note = useRef<Promise<File> | null>(null);
  const alive = useRef(true);
  const asking = useRef(false);
  const [state, setState] = useState<'off' | 'on' | 'paused' | 'cut'>('off');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');

  const release = () => {
    recorder.current?.stream.getTracks().forEach((track) => track.stop());
    recorder.current = null;
    setState('off');
  };

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; release(); };
  }, []);

  useEffect(() => {
    if (state !== 'on') return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [state]);

  const start = async () => {
    if (asking.current || recorder.current) return;
    asking.current = true;
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // El permiso puede llegar cuando ya se cambió de chat: ahí no queda nada que lo apague.
      if (!alive.current) return stream.getTracks().forEach((track) => track.stop());
      const mimeType = FORMATS.find((format) => MediaRecorder.isTypeSupported(format));
      const next = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      let chunks: Blob[] = [];
      next.ondataavailable = (event) => { chunks = [...chunks, event.data]; };
      // La nota se arma al detenerse, lo pida la persona o se corte sola (micrófono desconectado, llamada).
      note.current = new Promise((resolve) => {
        next.onstop = () => {
          const type = next.mimeType.split(';')[0] || 'audio/webm';
          const extension = type === 'audio/mp4' ? 'm4a' : type.split('/')[1];
          resolve(new File(chunks, `nota-de-voz.${extension}`, { type }));
          if (recorder.current === next) setState('cut');
        };
      });
      next.start();
      recorder.current = next;
      setSeconds(0);
      setState('on');
    } catch {
      setError('No se pudo usar el micrófono. Revisa el permiso del navegador.');
    } finally {
      asking.current = false;
    }
  };

  const togglePause = () => {
    const current = recorder.current;
    if (!current || current.state === 'inactive') return;
    if (current.state === 'paused') current.resume();
    else current.pause();
    setState(current.state === 'paused' ? 'paused' : 'on');
  };

  const stop = async () => {
    const current = recorder.current;
    if (!current || !note.current) return null;
    if (current.state !== 'inactive') current.stop();
    const file = await note.current;
    release();
    return file;
  };

  return { recording: state !== 'off', paused: state === 'paused', cut: state === 'cut', seconds, error, start, togglePause, stop, cancel: release };
}
