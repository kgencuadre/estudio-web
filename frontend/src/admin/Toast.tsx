import { X } from 'lucide-react';
import type { Avisos } from './useAvisos';

export function Toast({ toast, setToast }: Pick<Avisos, 'toast' | 'setToast'>) {
  return (
    <>
      {toast && (
        <div
          className={`fixed right-5 bottom-5 z-[60] max-lg:bottom-20 flex items-center gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold shadow-2xl backdrop-blur-md ${
            toast.type === 'error'
              ? 'border-red-500/40 bg-red-950/90 text-red-200'
              : 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
          }`}
        >
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
