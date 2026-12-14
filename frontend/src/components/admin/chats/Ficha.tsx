import { useState } from 'react';
import { UserCheck, UserPlus, X } from 'lucide-react';
import type { Conversation } from '../../../types';
import { esAtencion } from '../../../api';
import { t } from '../../../lib/terms';
import { type ChatsTabProps, getDisplayName, getInitials } from './comun';
import { CHANNEL_NAME, avatarStyle } from './comunCanal';
import { EtiquetasFicha } from './EtiquetasFicha';
import { NombreContacto } from './NombreContacto';
import { Seguimiento } from './Seguimiento';

type Props = Pick<ChatsTabProps, 'onRenameConversation' | 'onSaveConversationClient' | 'onUpdateLabels'> & {
  activeConv: Conversation;
  onClose: () => void;
};

export function Ficha({ activeConv, onRenameConversation, onSaveConversationClient, onUpdateLabels, onClose }: Props) {
  const [saving, setSaving] = useState(false);
  const name = getDisplayName(activeConv);

  const saveClient = async () => {
    setSaving(true);
    try {
      await onSaveConversationClient(activeConv.id, name, activeConv.phone || '');
    } finally {
      setSaving(false);
    }
  };

  const rows = [
    ['Canal', CHANNEL_NAME[activeConv.channel] ?? 'Web'],
    ['Teléfono', activeConv.phone],
  ].filter(([, value]) => value);

  return (
    <aside aria-label={t('Ficha del {cliente}')} className="flex min-h-0 w-full flex-col bg-zinc-900 lg:w-72 lg:shrink-0 lg:border-l lg:border-zinc-800">
      <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 px-3 py-2">
        <h5 className="text-sm font-bold text-white">{t('Ficha del {cliente}')}</h5>
        <button type="button" onClick={onClose} aria-label="Cerrar ficha" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        <div className="space-y-2 text-center">
          <span className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full text-lg font-bold ${avatarStyle(activeConv.channel)}`}>
            {getInitials(name)}
          </span>
          <NombreContacto name={name} onSave={(value) => onRenameConversation(activeConv.id, value)} />
        </div>

        <dl className="space-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-zinc-400">{label}</dt>
              <dd className="min-w-0 truncate text-zinc-100">{value}</dd>
            </div>
          ))}
        </dl>

        {activeConv.client_id ? (
          <p className="flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 py-2.5 text-xs font-semibold text-emerald-300">
            <UserCheck className="h-4 w-4" /> {t('En {Clientes}')}
          </p>
        ) : !esAtencion() && (
          <button type="button" onClick={() => void saveClient()} disabled={saving} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-amber-400 text-sm font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50">
            <UserPlus className="h-4 w-4" /> {saving ? 'Guardando…' : t('Añadir a {Clientes}')}
          </button>
        )}

        <EtiquetasFicha labels={activeConv.labels || []} onChange={(labels) => onUpdateLabels(activeConv.id, labels)} />

        <Seguimiento key={activeConv.id} convId={activeConv.id} />
      </div>
    </aside>
  );
}
