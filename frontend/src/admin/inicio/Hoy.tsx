import { t } from '../../lib/terms';
import { on } from '../../lib/modules';
import { Calendar, DollarSign, Inbox, MessageSquare } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Appointment, Booking, Client, Conversation } from '../../types';
import { Bloque } from './Bloque';
import { balance, chatName, money, pendientes } from './pendientes';

export interface HoyProps {
  appointments: Appointment[];
  conversations: Conversation[];
  clients: Client[];
  bookings: Booking[];
  onNavigate: (section: 'agenda' | 'chats' | 'clients' | 'bookings') => void;
  onEditClient: (client: Client) => void;
  onConvertBooking: (bookingId: number) => void;
}

export function Hoy({ onNavigate, onEditClient, onConvertBooking, ...datos }: HoyProps) {
  const navigate = useNavigate();
  const { citas, sinResponder, porCobrar, nuevas } = pendientes(datos);

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {on('agenda') && <Bloque titulo={t('{Citas} de hoy')} icon={Calendar} vacio={t('No tienes {citas} para hoy.')} verTodo={{ texto: 'Ver agenda', onClick: () => onNavigate('agenda') }}
        filas={citas.map((cita) => ({
          id: cita.id,
          titulo: cita.client_name || cita.title,
          detalle: `${cita.time} · ${cita.title}`,
          accion: cita.phone ? { texto: 'Llamar', etiqueta: `Llamar a ${cita.client_name || cita.title}`, href: `tel:${cita.phone}` } : undefined,
        }))} />}
      <Bloque titulo="Mensajes sin responder" icon={MessageSquare} vacio="Estás al día con los mensajes." verTodo={{ texto: 'Abrir bandeja', onClick: () => onNavigate('chats') }}
        filas={sinResponder.map((chat) => ({
          id: chat.id,
          titulo: chatName(chat),
          detalle: chat.messages.at(-1)?.content ?? '',
          accion: { texto: 'Responder', etiqueta: `Responder a ${chatName(chat)}`, onClick: () => navigate(`/admin?conversation=${chat.id}`) },
        }))} />
      <Bloque titulo="Pagos pendientes" icon={DollarSign} vacio="Nadie tiene saldo pendiente." verTodo={{ texto: t('Ver {clientes}'), onClick: () => onNavigate('clients') }}
        filas={porCobrar.map((client) => ({
          id: client.id,
          titulo: client.name,
          detalle: `Debe ${money(balance(client))}`,
          accion: { texto: 'Cobrar', etiqueta: `Registrar pago de ${client.name}`, onClick: () => onEditClient(client) },
        }))} />
      <Bloque titulo="Solicitudes nuevas" icon={Inbox} vacio="No hay solicitudes nuevas." verTodo={{ texto: 'Ver solicitudes', onClick: () => onNavigate('bookings') }}
        filas={nuevas.map((booking) => ({
          id: booking.id,
          titulo: booking.name,
          detalle: booking.preferred_date ? `Para el ${booking.preferred_date}` : booking.message,
          accion: { texto: 'Convertir', etiqueta: `${t('Convertir en {cliente}')} a ${booking.name}`, onClick: () => onConvertBooking(booking.id) },
        }))} />
    </div>
  );
}
