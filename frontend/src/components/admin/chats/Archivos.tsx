import { Adjunto } from '../../chat/Adjunto';
import { Modal } from '../../../ui/Modal';
import { linksOf, withFiles } from './listarArchivos';
import type { Mensaje } from './mensaje';

/** Galería del chat: archivos y enlaces de los mensajes cargados. */
export function Archivos({ open, messages, onClose }: { open: boolean; messages: Mensaje[]; onClose: () => void }) {
  if (!open) return null;
  const files = withFiles(messages);
  const links = linksOf(messages);
  return (
    <Modal open={open} title="Archivos y enlaces" onClose={onClose} placement="sheet">
      {!files.length && !links.length && <p className="text-sm text-ui-muted">Aún no hay archivos ni enlaces en este chat.</p>}
      {files.length > 0 && (
        <section aria-label="Archivos" data-archivos className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Archivos</h3>
          {files.map((m) => (
            <Adjunto key={m.id} url={m.attachment_url} type={m.attachment_type} name={m.meta?.name} imageClass="max-h-40 rounded-ui-sm object-contain" />
          ))}
        </section>
      )}
      {links.length > 0 && (
        <section aria-label="Enlaces" data-enlaces className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold">Enlaces</h3>
          {links.map(({ url, messageId }) => (
            <a key={`${messageId}-${url}`} href={url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center break-all text-sm underline">{url}</a>
          ))}
        </section>
      )}
    </Modal>
  );
}
