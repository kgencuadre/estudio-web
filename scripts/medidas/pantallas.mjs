// Todas las pantallas de la web y del panel.
export const WIDTHS = [360, 375, 768, 1280];

const PANEL_TABS = ['dashboard', 'clients', 'agenda', 'galleries', 'bookings', 'packages', 'chats', 'emails',
  'messages', 'automations', 'ai', 'settings', 'website'];
const openChatBubble = (page) => page.locator('button.rounded-full.bg-amber-400').last().click({ timeout: 5000 });

export const SCREENS = [
  { name: 'portada', path: '/' },
  { name: 'portada-chat-abierto', path: '/', open: openChatBubble },
  { name: 'sobre-nosotros', path: '/about' },
  { name: 'blog', path: '/blog' },
  { name: 'chat', path: '/chat' },
  { name: 'portal-cliente', path: '/cliente' },
  { name: 'galeria', path: '/cliente/galeria/galeria-de-ejemplo' },
  { name: 'no-existe', path: '/g/demo' },
  { name: 'panel-entrada', path: '/admin' },
  ...PANEL_TABS.map((tab) => ({ name: `panel-${tab}`, path: `/admin?tab=${tab}`, panel: true })),
  { name: 'panel-bandeja-app', path: '/admin-chat', panel: true },
];
