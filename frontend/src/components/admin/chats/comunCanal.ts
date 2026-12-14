import type { Conversation } from '../../../types';

export const CHANNEL_NAME: Record<string, string> = { whatsapp: 'WhatsApp', instagram: 'Instagram', web: 'Web' };

export function avatarStyle(channel: Conversation['channel']): string {
  if (channel === 'whatsapp') return 'bg-emerald-500/20 text-emerald-300';
  if (channel === 'instagram') return 'bg-pink-500/20 text-pink-300';
  return 'bg-amber-400/20 text-amber-300';
}
