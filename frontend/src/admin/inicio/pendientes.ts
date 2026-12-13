import { todayIso } from '../../components/portal/format';
import type { Appointment, Booking, Client, Conversation } from '../../types';

export const balance = (client: Client) => (client.total_amount ?? 0) - client.amount_paid;
export const money = (value: number) => `$${value.toLocaleString('es-CL')}`;
export const chatName = (chat: Conversation) => chat.contact_name || chat.client_name || chat.phone || 'Sin nombre';

interface Datos {
  appointments: Appointment[];
  conversations: Conversation[];
  clients: Client[];
  bookings: Booking[];
}

/** Lo que hay que atender hoy, sacado de las mismas listas que usa el resto del panel. */
export function pendientes({ appointments, conversations, clients, bookings }: Datos) {
  const today = todayIso();
  return {
    citas: appointments.filter((item) => item.date === today && item.status !== 'cancelada'),
    sinResponder: conversations.filter((chat) => !chat.is_archived && chat.messages.at(-1)?.role === 'user'),
    porCobrar: clients.filter((client) => balance(client) > 0),
    nuevas: bookings.filter((booking) => booking.status === 'nuevo'),
  };
}
