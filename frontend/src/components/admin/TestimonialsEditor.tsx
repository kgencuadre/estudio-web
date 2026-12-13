import { t } from '../../lib/terms';
import { Plus, Trash2 } from 'lucide-react';

export interface Testimonial { author: string; text: string }

const LABEL = 'block text-xs font-medium text-zinc-300';
const FIELD = 'mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white';

interface Props { title: string; items: Testimonial[]; onTitle: (value: string) => void; onItems: (items: Testimonial[]) => void }

export function TestimonialsEditor({ title, items, onTitle, onItems }: Props) {
  const change = (index: number, key: keyof Testimonial, value: string) => onItems(items.map((item, i) => i === index ? { ...item, [key]: value } : item));
  return (
    <>
      <label className={`${LABEL} sm:col-span-2`}>Título de opiniones<input className={FIELD} maxLength={180} value={title} onChange={(e) => onTitle(e.target.value)} /></label>
      {items.map((item, index) => (
        <div key={index} className="grid gap-3 rounded-xl border border-zinc-800 p-3 sm:col-span-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto]">
          <label className={LABEL}>{t('Nombre {del|de la:cliente} {cliente}')}<input className={FIELD} maxLength={120} required value={item.author} onChange={(e) => change(index, 'author', e.target.value)} /></label>
          <label className={LABEL}>Opinión<textarea className={FIELD} rows={2} maxLength={600} required value={item.text} onChange={(e) => change(index, 'text', e.target.value)} /></label>
          <button type="button" onClick={() => onItems(items.filter((_, i) => i !== index))} aria-label={`Eliminar opinión ${index + 1}`} className="self-end rounded-lg p-3 text-zinc-400 hover:bg-red-950 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
        </div>
      ))}
      <button type="button" onClick={() => onItems([...items, { author: '', text: '' }])} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-zinc-700 px-3 text-sm text-zinc-200 sm:col-span-2"><Plus className="h-4 w-4" />Añadir opinión</button>
    </>
  );
}
