import { useState } from 'react';
import { Button } from '../../ui/Button';
import { TextArea } from '../../ui/Field';
import { Modal } from '../../ui/Modal';

const MAX_NOTE = 1000;

/** Se monta por foto: el borrador empieza con la nota que ya tenía. */
export function NoteDialog({ name, note, onSave, onClose }: { name: string; note: string; onSave: (text: string) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(note);
  return (
    <Modal open title={`Nota para ${name}`} onClose={onClose} placement="sheet">
      <TextArea label="Nota de retoque" rows={5} maxLength={MAX_NOTE} value={draft} hint={`${draft.length}/${MAX_NOTE} · queda guardada en este dispositivo`} placeholder="Por ejemplo: suavizar una arruga del fondo…" onChange={(event) => setDraft(event.target.value)} />
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button onClick={() => { onSave(draft); onClose(); }}>Guardar nota</Button>
      </div>
    </Modal>
  );
}
