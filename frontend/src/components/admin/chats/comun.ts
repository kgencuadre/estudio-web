import type React from 'react';
import type { Conversation } from '../../../types';
import type { ChatChanges, InboxCounts } from './organizar';

export interface ChatsTabProps {
  standalone?: boolean;
  fullSpace?: boolean;
  conversations: Conversation[];
  connected: boolean;
  onLoadMoreChats?: () => void;
  waSim: { phone: string; name: string; message: string };
  setWaSim: React.Dispatch<React.SetStateAction<{ phone: string; name: string; message: string }>>;
  waLoading: boolean;
  onSimulateWhatsApp: (e: React.FormEvent) => Promise<void>;
  igSim: { username: string; message: string };
  setIgSim: React.Dispatch<React.SetStateAction<{ username: string; message: string }>>;
  igLoading: boolean;
  onSimulateInstagram: (e: React.FormEvent) => Promise<void>;
  onToggleAi: (convId: number, paused: boolean) => Promise<void>;
  onManualReply: (convId: number, message: string, clientId: string, file?: File, replyTo?: number) => Promise<void>;
  onDraftReply: (convId: number) => Promise<string>;
  onRenameConversation: (convId: number, name: string) => Promise<void>;
  onSaveConversationClient: (convId: number, name: string, phone: string) => Promise<void>;
  onToggleArchive: (convId: number) => Promise<void>;
  onToggleStar: (convId: number) => Promise<void>;
  counts: InboxCounts;
  onOrganize: (convId: number, changes: ChatChanges) => Promise<void>;
  onUpdateLabels: (convId: number, labels: string[]) => Promise<void>;
  onDeleteConversation: (convId: number) => Promise<void>;
}

export type ChannelFilter = 'active' | 'unread' | 'blocked' | 'archived' | 'starred' | 'whatsapp' | 'instagram' | 'web' | 'paused';

export const PRESET_LABELS: { name: string; badgeClass: string }[] = [
  { name: 'Nuevo lead', badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  { name: 'Cotizando', badgeClass: 'bg-amber-400/20 text-amber-300 border-amber-400/30' },
  { name: 'Pago pendiente', badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  { name: 'Cerrado', badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  { name: 'VIP', badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/30' },
  { name: 'Seguimiento', badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
];

/** Las etiquetas propias reciben siempre el mismo color, según su nombre. */
export function getLabelStyle(label: string): string {
  const name = label.toLowerCase();
  const found = PRESET_LABELS.find((l) => l.name.toLowerCase() === name);
  if (found) return found.badgeClass;
  const sum = [...name].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return PRESET_LABELS[sum % PRESET_LABELS.length].badgeClass;
}

export function isUnread(conv: Conversation): boolean {
  return Boolean(conv.unread || conv.marked_unread);
}

export function getDisplayName(conv: Conversation): string {
  return conv.client_name || conv.contact_name || conv.phone || `Visitante #${conv.id}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}
