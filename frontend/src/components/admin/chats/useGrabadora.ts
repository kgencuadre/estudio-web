import { useEffect, useRef, useState } from 'react';

const FORMATS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

/** Graba una nota de voz; `stop` entrega el archivo y `cancel` la tira. */
export function useGrabadora() {
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const alive = useRef(true);
  const asking = useRef(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');

  const release = () => {
    recorder.current?.stream.getTracks().forEach((track) => track.stop());
    recorder.current = null;
    setRecording(false);
  };

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; release(); };
  }, []);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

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
      chunks.current = [];
      next.ondataavailable = (event) => { chunks.current = [...chunks.current, event.data]; };
      next.start();
      recorder.current = next;
      setSeconds(0);
      setRecording(true);
    } catch {
      setError('No se pudo usar el micrófono. Revisa el permiso del navegador.');
    } finally {
      asking.current = false;
    }
  };

  const stop = () => new Promise<File | null>((resolve) => {
    const current = recorder.current;
    if (!current) return resolve(null);
    current.onstop = () => {
      const type = current.mimeType.split(';')[0] || 'audio/webm';
      const extension = type === 'audio/mp4' ? 'm4a' : type.split('/')[1];
      resolve(new File(chunks.current, `nota-de-voz.${extension}`, { type }));
      release();
    };
    current.stop();
  });

  return { recording, seconds, error, start, stop, cancel: release };
}
