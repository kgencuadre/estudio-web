import type { Mensaje } from './mensaje';

const LINK = /https?:\/\/[^\s<>"')]+/g;

/** Los mensajes con foto, audio o documento, del más nuevo al más viejo. */
export type ConArchivo = Mensaje & { attachment_url: string };
export const withFiles = (messages: Mensaje[]): ConArchivo[] => messages.filter((m): m is ConArchivo => Boolean(m.attachment_url)).reverse();

/** Cada enlace escrito en los mensajes, del más nuevo al más viejo, sin repetir. */
export function linksOf(messages: Mensaje[]): { url: string; messageId: number }[] {
  const seen = new Set<string>();
  const found: { url: string; messageId: number }[] = [];
  for (const message of [...messages].reverse()) {
    for (const raw of message.content.match(LINK) ?? []) {
      const url = raw.replace(/[.,;:!?]+$/, '');
      if (seen.has(url)) continue;
      seen.add(url);
      found.push({ url, messageId: message.id });
    }
  }
  return found;
}
