import {
  BookOpen, Calendar, Image as ImageIcon, Inbox, Kanban, LayoutDashboard, Mail, MessageSquare, Package as PackageIcon, Phone,
  Settings, ShoppingCart, Sparkles, TrendingUp, Users, Workflow,
} from 'lucide-react';
import type { DashboardStats, Tab } from './comun';
import { t } from '../lib/terms';
import { esAtencion } from '../api';
import { on, type Module } from '../lib/modules';

const MODULE_OF: Partial<Record<Tab, Module>> = { agenda: 'agenda', galleries: 'galerias', pedidos: 'pedidos', tablero: 'tablero' };
const STAFF_TABS: readonly Tab[] = ['chats', 'agenda', 'tablero'];
export const tabOn = (tab: Tab) => (!esAtencion() || STAFF_TABS.includes(tab)) && (!MODULE_OF[tab] || on(MODULE_OF[tab]));

export function grupos(stats: DashboardStats | null, sinLeer: number, citas: number) {
  const navGroups: { title: string; items: { id: Tab; label: string; icon: typeof Users; badge?: number }[] }[] = [
    {
      title: 'Inicio',
      items: [
        { id: 'dashboard', label: 'Inicio', icon: LayoutDashboard },
        { id: 'estadisticas', label: 'Estadísticas', icon: TrendingUp },
      ],
    },
    {
      title: 'Ventas',
      items: [
        { id: 'bookings', label: 'Solicitudes', icon: Inbox, badge: stats?.bookings_new_count || undefined },
        { id: 'seguimiento', label: 'Seguimiento', icon: Workflow },
        { id: 'tablero', label: 'Tablero', icon: Kanban },
        { id: 'clients', label: t('{Clientes}'), icon: Users, badge: stats?.clients_count },
        { id: 'pedidos', label: 'Pedidos', icon: ShoppingCart },
        { id: 'agenda', label: 'Agenda', icon: Calendar, badge: citas || undefined },
      ],
    },
    {
      title: 'Bandeja',
      items: [
        { id: 'chats', label: 'Bandeja', icon: MessageSquare, badge: sinLeer || undefined },
        { id: 'calls', label: 'Llamadas', icon: Phone },
        { id: 'emails', label: 'Correos', icon: Mail },
      ],
    },
    {
      title: 'Contenido',
      items: [
        { id: 'website', label: 'Web principal', icon: BookOpen },
        { id: 'packages', label: t('{Servicios}'), icon: PackageIcon },
        { id: 'galleries', label: 'Galerías', icon: ImageIcon, badge: stats?.galleries_count },
      ],
    },
    {
      title: 'IA',
      items: [
        { id: 'ai', label: 'Entrenar IA', icon: Sparkles },
        { id: 'messages', label: 'Mensajes y respuestas', icon: MessageSquare },
        { id: 'automations', label: 'Automatizaciones', icon: Workflow },
        { id: 'settings', label: 'Ajustes', icon: Settings },
      ],
    },
  ];

  return navGroups.map((group) => ({ ...group, items: group.items.filter((item) => tabOn(item.id)) })).filter((group) => group.items.length);
}

export const activeMeta: Record<Tab, { title: string; subtitle: string }> = {
  dashboard: { title: 'Inicio', subtitle: 'Resumen de actividad y tareas que requieren atención' },
  estadisticas: { title: 'Números del negocio', subtitle: 'Tiempos de respuesta, atención IA vs persona, conversión e ingresos' },
  settings: { title: 'Ajustes', subtitle: 'Conexiones, acceso, respaldo y actualización' },
  website: { title: 'Web principal', subtitle: 'Edita la portada, Sobre nosotros, blog, FAQ y datos públicos' },
  clients: { title: t('{Clientes} & CRM'), subtitle: on('galerias') ? 'Fichas, pagos, galerías vinculadas e historial de conversaciones' : 'Fichas, pagos e historial de conversaciones' },
  agenda: { title: t('Agenda de {Citas}'), subtitle: 'Disponibilidad sincronizada con el asistente virtual' },
  galleries: { title: 'Galerías Privadas', subtitle: 'Entrega de fotos, Google Drive y cronómetros de expiración' },
  bookings: { title: 'Solicitudes y Ventas', subtitle: t('Consultas entrantes desde la web listas para convertir a {clientes}') },
  packages: { title: t('{Servicios} y Precios'), subtitle: 'Planes visibles en la web y usados por el chatbot para cotizar' },
  pedidos: { title: 'Pedidos y cotizaciones', subtitle: t('Cotiza, confirma y cobra en la ficha {del|de la cliente}') },
  seguimiento: { title: 'Seguimiento de ventas', subtitle: 'Embudo por etapas y conversaciones que se enfriaron' },
  tablero: { title: 'Tablero de trabajo', subtitle: 'Organiza cada trabajo por columnas desde que se confirma hasta que se entrega' },
  chats: { title: 'Bandeja', subtitle: 'Simulador local e historial unificado de conversaciones' },
  calls: { title: 'Llamadas', subtitle: t('Llamadas de voz desde la web: registro, grabaciones y llamadas a {clientes} que siguen en la página') },
  emails: { title: 'Correos Electrónicos', subtitle: on('galerias') ? 'Envía enlaces de galerías, seguimientos y políticas desde otro Gmail' : 'Envía seguimientos y políticas desde otro Gmail' },
  messages: { title: 'Mensajes y respuestas', subtitle: 'Plantillas automáticas de correo e instrucciones de respuesta del asistente' },
  ai: { title: 'Entrenamiento del Asistente IA', subtitle: 'Personalidad, flujo de venta, FAQ y ejemplos reales' },
  automations: { title: 'Automatizaciones', subtitle: 'Flujos automáticos al confirmar reservas o ventas' },
};
