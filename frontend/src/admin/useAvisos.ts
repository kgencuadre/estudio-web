import { useState } from 'react';

export function useAvisos() {
  const [toast, setToast] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  const showToast = (type: 'error' | 'success', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => setToast(null), 4000);
  };

  const runAction = async (fn: () => Promise<void>, successMessage?: string) => {
    try {
      await fn();
      if (successMessage) showToast('success', successMessage);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Ocurrió un error inesperado');
    }
  };

  return { toast, setToast, showToast, runAction };
}

export type Avisos = ReturnType<typeof useAvisos>;
