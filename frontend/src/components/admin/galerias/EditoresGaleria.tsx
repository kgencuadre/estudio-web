import type { Gallery } from '../../../types';
import type { ExpiryUnit, GalleriesTabProps } from './tipos';

type PinProps = Pick<GalleriesTabProps, 'onUpdateGalleryPin'> & {
  g: Gallery;
  editPinVal: string;
  setEditPinVal: (value: string) => void;
  setEditingPinId: (id: number | null) => void;
};

export function EditorPin({ g, editPinVal, setEditPinVal, setEditingPinId, onUpdateGalleryPin }: PinProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/80 bg-zinc-950/60 px-4 py-2.5 text-xs">
      <span className="font-medium text-zinc-300">PIN de acceso:</span>
      <input
        type="text"
        inputMode="numeric"
        maxLength={20}
        value={editPinVal}
        onChange={(e) => setEditPinVal(e.target.value)}
        placeholder="Ej. 1234"
        className="min-h-11 w-28 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-white"
      />
      <button
        type="button"
        onClick={async () => {
          await onUpdateGalleryPin(g.id, editPinVal.trim());
          setEditingPinId(null);
        }}
        className="min-h-11 min-w-11 rounded-lg bg-amber-400 px-3 py-1 font-semibold text-zinc-950 hover:bg-amber-300"
      >
        Guardar PIN
      </button>
      {g.has_pin && (
        <button
          type="button"
          onClick={async () => {
            await onUpdateGalleryPin(g.id, '');
            setEditingPinId(null);
          }}
          className="min-h-11 min-w-11 rounded-lg border border-zinc-700 px-3 py-1 text-zinc-300 hover:bg-zinc-800"
        >
          Quitar PIN
        </button>
      )}
      <button
        type="button"
        onClick={() => setEditingPinId(null)}
        className="ml-auto min-h-11 min-w-11 text-zinc-400 hover:text-white"
      >
        Cerrar
      </button>
    </div>
  );
}

type ExpiryProps = Pick<GalleriesTabProps, 'onUpdateGalleryExpiry'> & {
  g: Gallery;
  editExpiryVal: string;
  setEditExpiryVal: (value: string) => void;
  editExpiryUnit: ExpiryUnit;
  setEditExpiryUnit: (unit: ExpiryUnit) => void;
  setEditingExpiryId: (id: number | null) => void;
};

export function EditorExpiracion({ g, editExpiryVal, setEditExpiryVal, editExpiryUnit, setEditExpiryUnit, setEditingExpiryId, onUpdateGalleryExpiry }: ExpiryProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/80 bg-zinc-950/60 px-4 py-2.5 text-xs">
      <span className="font-medium text-zinc-300">Auto-eliminar en:</span>
      <input
        type="number"
        min={1}
        max={365}
        aria-label="Cantidad para auto-eliminar"
        value={editExpiryVal}
        onChange={(e) => setEditExpiryVal(e.target.value)}
        className="min-h-11 w-16 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-white"
      />
      <select
        aria-label="Unidad para auto-eliminar"
        value={editExpiryUnit}
        onChange={(e) => setEditExpiryUnit(e.target.value as ExpiryUnit)}
        className="min-h-11 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-white"
      >
        <option value="days">Días</option>
        <option value="months">Meses</option>
        <option value="years">Años</option>
      </select>
      <button
        type="button"
        onClick={async () => {
          await onUpdateGalleryExpiry(g.id, Number(editExpiryVal || 1), editExpiryUnit, false);
          setEditingExpiryId(null);
        }}
        className="min-h-11 min-w-11 rounded-lg bg-amber-400 px-3 py-1 font-semibold text-zinc-950 hover:bg-amber-300"
      >
        Aplicar
      </button>
      {g.expires_at && (
        <button
          type="button"
          onClick={async () => {
            await onUpdateGalleryExpiry(g.id, null, '', true);
            setEditingExpiryId(null);
          }}
          className="min-h-11 min-w-11 rounded-lg border border-zinc-700 px-3 py-1 text-zinc-300 hover:bg-zinc-800"
        >
          Quitar cronómetro
        </button>
      )}
      <button
        type="button"
        onClick={() => setEditingExpiryId(null)}
        className="ml-auto min-h-11 min-w-11 text-zinc-400 hover:text-white"
      >
        Cerrar
      </button>
    </div>
  );
}
