export const COLOR_OPTIONS = [
  { name: 'Azul', hex: '#3b82f6' },
  { name: 'Verde', hex: '#10b981' },
  { name: 'Morado', hex: '#8b5cf6' },
  { name: 'Ámbar', hex: '#f59e0b' },
  { name: 'Rojo', hex: '#ef4444' },
  { name: 'Rosa', hex: '#ec4899' },
];

export function localDateInputValue(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function isStandaloneAppDisplayMode(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

export type Tab = 'dashboard' | 'clients' | 'agenda' | 'galleries' | 'bookings' | 'packages' | 'chats' | 'calls' | 'emails' | 'messages' | 'automations' | 'ai' | 'settings' | 'website' | 'pedidos' | 'seguimiento' | 'tablero' | 'estadisticas';

export interface DashboardStats {
  clients_count: number;
  total_revenue: number;
  galleries_count: number;
  bookings_new_count: number;
  conversations_count: number;
  gemini_configured: boolean;
  last_ai_error?: string;
  whatsapp_configured: boolean;
  instagram_configured?: boolean;
}
