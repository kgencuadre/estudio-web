import { getAdminToken } from '../../api';

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
const MIN_RECORDING_BYTES = 1024;

export interface CallRecorder {
  stop: () => Promise<Blob | null>;
}

/** Mezcla tu micrófono y la voz del visitante en una sola pista y la graba en este equipo. */
export function startCallRecorder(local: MediaStream, remote: MediaStream): CallRecorder | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const mimeType = MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type));
  if (!mimeType) return null;
  try {
    const context = new AudioContext();
    const destination = context.createMediaStreamDestination();
    context.createMediaStreamSource(local).connect(destination);
    context.createMediaStreamSource(remote).connect(destination);
    const recorder = new MediaRecorder(destination.stream, { mimeType });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.start(2000);
    return {
      stop: () =>
        new Promise((resolve) => {
          const finish = () => {
            void context.close().catch(() => {});
            const blob = new Blob(chunks, { type: mimeType });
            resolve(blob.size >= MIN_RECORDING_BYTES ? blob : null);
          };
          if (recorder.state === 'inactive') {
            finish();
            return;
          }
          recorder.onstop = finish;
          recorder.stop();
        }),
    };
  } catch {
    return null;
  }
}

export async function uploadCallRecording(callId: string, blob: Blob): Promise<boolean> {
  const token = getAdminToken();
  if (!token) return false;
  try {
    const response = await fetch(`/api/admin/calls/${encodeURIComponent(callId)}/recording`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': blob.type || 'audio/webm' },
      body: blob,
    });
    return response.ok;
  } catch {
    return false;
  }
}
