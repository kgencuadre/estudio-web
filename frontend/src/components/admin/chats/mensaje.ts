import type { Conversation } from '../../../types';

export type Mensaje = Conversation['messages'][number];

export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

/** Una línea que identifica al mensaje, para citarlo. */
export function excerpt(message: Mensaje | undefined): string {
  if (!message) return 'Mensaje anterior';
  return message.content || `📎 ${String(message.meta?.name ?? 'Archivo')}`;
}

export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  // Por la red local (sin https) no hay portapapeles: se copia desde una caja temporal.
  const box = document.createElement('textarea');
  box.value = text;
  // Con un diálogo abierto, solo lo que está dentro de él se puede seleccionar.
  (document.querySelector('dialog[open]') ?? document.body).append(box);
  box.select();
  const copied = document.execCommand('copy');
  box.remove();
  if (!copied) throw new Error('El navegador no permitió copiar.');
}

/** El primer mensaje recibido que seguía sin leer, contando `unread` mensajes del cliente desde el final. */
export function firstUnreadMessage(messages: Mensaje[], unread: number): number | null {
  if (unread <= 0) return null;
  let left = unread;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role !== 'user') continue;
    left -= 1;
    if (left === 0) return messages[i].id;
  }
  return null;
}
