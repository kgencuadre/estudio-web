import { useState } from 'react';

const key = (convId: number) => `borrador:${convId}`;

/** Lo escrito y no enviado de cada chat; sobrevive a recargar. */
export function useBorrador(convId: number) {
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const draft = drafts[convId] ?? localStorage.getItem(key(convId)) ?? '';

  const setDraft = (value: string) => {
    if (value) localStorage.setItem(key(convId), value);
    else localStorage.removeItem(key(convId));
    setDrafts((current) => ({ ...current, [convId]: value }));
  };

  return [draft, setDraft] as const;
}
