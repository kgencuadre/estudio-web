import { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import { EmptyState, Skeleton } from './Feedback';
import { SelectField, TextArea, TextField } from './Field';
import { Modal } from './Modal';
import { Toast } from './Toast';
import type { Theme } from './brand';
import { t } from '../lib/terms';

type Open = '' | 'modal' | 'sheet' | 'confirm';

export function SampleComponents() {
  const [theme, setTheme] = useState<Theme>('dark');
  const [open, setOpen] = useState<Open>('');
  const [toast, setToast] = useState('');
  const close = () => setOpen('');

  return (
    <section data-theme={theme} className="flex flex-col gap-6 rounded-ui border border-ui-border bg-ui-bg p-4 font-ui text-ui-text">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-ui-display text-2xl">Componentes</h2>
        <Button variant="secondary" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>Cambiar tema</Button>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button>Reservar</Button>
        <Button variant="secondary">{t('Ver {servicios}')}</Button>
        <Button variant="quiet">Volver</Button>
        <Button loading>Enviando</Button>
        <Button disabled>No disponible</Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nombre" placeholder="Tu nombre" hint="Como quieres que te llamemos." autoComplete="name" />
        <TextField label="Teléfono" type="tel" defaultValue="12" error="Escribe un teléfono de al menos 8 dígitos." />
        <SelectField label="Servicio"><option>Elige uno</option><option>Retrato</option></SelectField>
        <TextArea label="Mensaje" />
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => setOpen('modal')}>Abrir ventana</Button>
        <Button variant="secondary" onClick={() => setOpen('sheet')}>Abrir hoja inferior</Button>
        <Button variant="danger" onClick={() => setOpen('confirm')}>Borrar ejemplo</Button>
      </div>
      <Skeleton />
      <EmptyState icon={<ImageIcon className="h-8 w-8" />} title="Todavía no hay fotos" message="Cuando subas una galería aparecerá aquí." action={<Button>Subir fotos</Button>} />

      <Modal open={open === 'modal'} title="Ventana" onClose={close}>
        <TextField label="Correo" type="email" />
        <Button onClick={close}>Guardar</Button>
      </Modal>
      <Modal open={open === 'sheet'} title="Hoja inferior" placement="sheet" onClose={close}>
        <Button variant="secondary" onClick={close}>Retrato</Button>
        <Button variant="secondary" onClick={close}>Matrimonio</Button>
      </Modal>
      <ConfirmDialog open={open === 'confirm'} title="¿Borrar el ejemplo?" message="No se puede deshacer." confirmLabel="Sí, borrar" danger onCancel={close} onConfirm={() => { close(); setToast('Ejemplo borrado'); }} />
      <Toast message={toast} onClose={() => setToast('')} />
    </section>
  );
}
