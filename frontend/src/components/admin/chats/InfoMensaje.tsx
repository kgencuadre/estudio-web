import type { Mensaje } from './mensaje';

const WHO = (message: Mensaje): string => {
  if (message.role === 'user') return 'El contacto';
  return message.author || (message.sender === 'ia' ? 'La IA' : 'Tú');
};

/** Datos del mensaje: quién, cuándo y qué marcas tiene en esta bandeja. */
export function InfoMensaje({ message }: { message: Mensaje }) {
  const rows: [string, string][] = [
    ['De', WHO(message)],
    ['Fecha', new Date(message.created_at).toLocaleString('es', { dateStyle: 'full', timeStyle: 'short' })],
    ['Reacción', typeof message.meta?.reaction === 'string' ? message.meta.reaction : 'Ninguna'],
    ['Destacado', message.meta?.starred ? 'Sí' : 'No'],
    ['Fijado', message.meta?.pinned ? 'Sí' : 'No'],
  ];
  return (
    <dl data-info className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ui-muted">{label}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
