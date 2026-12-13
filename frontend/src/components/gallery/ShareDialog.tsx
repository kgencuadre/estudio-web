import { useState } from 'react';
import { Copy, Mail, Share2 } from 'lucide-react';
import { Button, buttonClass } from '../../ui/Button';
import { TextField } from '../../ui/Field';
import { Modal } from '../../ui/Modal';
import type { Photo } from '../../types';
import type { Notes } from './useGallery';

type Props = { open: boolean; onClose: () => void; title: string; selected: Photo[]; notes: Notes };

export function ShareDialog({ open, onClose, title, selected, notes }: Props) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('');
  const link = window.location.href;
  const lines = selected.map((photo) => `• ${photo.original_name}${notes[photo.id] ? ` — Nota: ${notes[photo.id]}` : ''}`);
  const text = [title, ...lines, link].join('\n');
  const mail = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Favoritas: ${title}`)}&body=${encodeURIComponent(text)}`;
  const close = () => { setStatus(''); onClose(); };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copiado.');
    } catch (error) {
      console.warn('No se pudo copiar.', error);
      setStatus('No pudimos copiar. Copia el enlace desde la barra del navegador.');
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title, text: [title, ...lines].join('\n'), url: link });
    } catch (error) {
      // Cerrar el menú de compartir del teléfono no es un fallo.
      if ((error as Error).name !== 'AbortError') setStatus('No se pudo compartir desde este navegador.');
    }
  };
  return (
    <Modal open={open} title={selected.length ? `Tu selección · ${selected.length} ${selected.length === 1 ? 'foto' : 'fotos'}` : 'Compartir galería'} onClose={close} placement="sheet">
      <p className="text-sm text-ui-muted">
        {selected.length ? 'Se incluyen tus favoritas, tus notas y el enlace. ' : 'Se comparte el enlace de esta galería. '}
        Quien lo abra puede necesitar el PIN.
      </p>
      {'share' in navigator && <Button onClick={share}><Share2 className="h-4 w-4" aria-hidden="true" /> Compartir enlace</Button>}
      <TextField label="Correo del destinatario (opcional)" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
      <a href={mail} onClick={() => setStatus('Se abrió tu correo: revisa y envía desde allí.')} className={buttonClass('secondary')}><Mail className="h-4 w-4" aria-hidden="true" /> Preparar correo</a>
      <Button variant="secondary" onClick={copy}><Copy className="h-4 w-4" aria-hidden="true" /> {selected.length ? 'Copiar selección y enlace' : 'Copiar enlace'}</Button>
      <p role="status" className="text-sm text-ui-success">{status}</p>
    </Modal>
  );
}
