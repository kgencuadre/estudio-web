import { useEffect, useState } from 'react';
import { BookOpen, HelpCircle, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../../api';

interface KnowledgeEntry {
  id: number;
  kind: 'faq' | 'document';
  title: string;
  content: string;
  keywords: string;
  is_active: boolean;
}

interface UnansweredQuestion {
  id: number;
  question: string;
  channel: string;
  status: string;
}

interface Overview {
  entries: KnowledgeEntry[];
  unanswered: UnansweredQuestion[];
}

export function BaseConocimiento() {
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [unanswered, setUnanswered] = useState<UnansweredQuestion[]>([]);
  const [kind, setKind] = useState<'faq' | 'document'>('faq');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [keywords, setKeywords] = useState('');
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = async () => {
    try {
      const data = await apiFetch<Overview>('/api/admin/knowledge', {}, true);
      setEntries(data.entries);
      setUnanswered(data.unanswered);
    } catch {
      // Silencioso si aún no hay sesión válida en render de prueba
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setBusy(true);
    setNotice('');
    try {
      await apiFetch(
        '/api/admin/knowledge',
        {
          method: 'POST',
          body: JSON.stringify({ kind, title: title.trim(), content: content.trim(), keywords: keywords.trim() }),
        },
        true,
      );
      setTitle('');
      setContent('');
      setKeywords('');
      setNotice('Guardado en la base de conocimiento');
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: number) => {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/knowledge/${id}`, { method: 'DELETE' }, true);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleAnswer = async (id: number) => {
    const text = (answers[id] || '').trim();
    if (!text) return;
    setBusy(true);
    setNotice('');
    try {
      await apiFetch(
        `/api/admin/knowledge/unanswered/${id}/answer`,
        { method: 'POST', body: JSON.stringify({ answer: text, save_to_kb: true }) },
        true,
      );
      setAnswers((prev) => ({ ...prev, [id]: '' }));
      setNotice('Respuesta guardada y activa para próximas consultas');
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = async (id: number) => {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/knowledge/unanswered/${id}/dismiss`, { method: 'POST' }, true);
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-6">
      <div>
        <h3 className="flex items-center gap-2 text-base font-semibold text-white">
          <BookOpen className="h-4 w-4 text-amber-400" /> Base de conocimiento
        </h3>
        <p className="mt-1 text-xs text-zinc-400">
          Preguntas frecuentes y documentos del negocio. La IA los consulta antes de responder.
        </p>
      </div>

      {notice && (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          {notice}
        </p>
      )}

      {/* Preguntas que no supe responder */}
      <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
        <h4 className="flex items-center gap-2 text-sm font-medium text-amber-300">
          <HelpCircle className="h-4 w-4" /> Preguntas que no supe responder ({unanswered.length})
        </h4>
        {unanswered.length === 0 ? (
          <p className="text-xs text-zinc-500">No hay preguntas pendientes por responder.</p>
        ) : (
          <div className="space-y-3">
            {unanswered.map((q) => (
              <div key={q.id} className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900 p-3">
                <p className="text-sm font-medium text-white">{q.question}</p>
                <p className="text-xs text-zinc-400">Canal: {q.channel}</p>
                <textarea
                  rows={2}
                  value={answers[q.id] || ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  placeholder="Escribe la respuesta para usarla en futuras consultas..."
                  aria-label={`Responder: ${q.question}`}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy || !(answers[q.id] || '').trim()}
                    onClick={() => handleAnswer(q.id)}
                    className="min-h-11 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
                  >
                    Guardar respuesta
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDismiss(q.id)}
                    className="min-h-11 rounded-xl border border-zinc-700 px-3.5 py-2 text-xs text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
                  >
                    Descartar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Agregar FAQ o documento */}
      <form onSubmit={handleAdd} className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setKind('faq')}
            className={`min-h-11 rounded-xl px-3.5 py-2 text-xs font-medium ${
              kind === 'faq' ? 'bg-amber-400 text-zinc-950' : 'border border-zinc-700 text-zinc-300'
            }`}
          >
            Pregunta frecuente
          </button>
          <button
            type="button"
            onClick={() => setKind('document')}
            className={`min-h-11 rounded-xl px-3.5 py-2 text-xs font-medium ${
              kind === 'document' ? 'bg-amber-400 text-zinc-950' : 'border border-zinc-700 text-zinc-300'
            }`}
          >
            Documento del negocio
          </button>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === 'faq' ? 'Ej: ¿Tienen estacionamiento?' : 'Ej: Política de cambios de fecha'}
          aria-label={kind === 'faq' ? 'Pregunta frecuente' : 'Título del documento'}
          className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
        />
        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={kind === 'faq' ? 'Respuesta clara y breve...' : 'Contenido o política del negocio...'}
          aria-label="Contenido de conocimiento"
          className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
        />
        <input
          type="text"
          value={keywords}
          onChange={(e) => setKeywords(e.target.value)}
          placeholder="Palabras clave opcionales (ej: estacionamiento, auto, aparcar)"
          aria-label="Palabras clave"
          className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !title.trim() || !content.trim()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Añadir a la base
        </button>
      </form>

      {/* Entradas guardadas */}
      {entries.length > 0 && (
        <div className="space-y-2">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3"
            >
              <div className="min-w-0 flex-1">
                <span className="inline-block rounded-md bg-zinc-800 px-2 py-0.5 text-xs text-amber-300">
                  {entry.kind === 'faq' ? 'FAQ' : 'Documento'}
                </span>
                <p className="mt-1 text-sm font-medium text-white">{entry.title}</p>
                <p className="mt-0.5 whitespace-pre-wrap text-xs text-zinc-300">{entry.content}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDelete(entry.id)}
                aria-label={`Eliminar ${entry.title}`}
                className="min-h-11 min-w-11 shrink-0 rounded-xl border border-zinc-700 p-2.5 text-zinc-400 transition hover:border-red-500/40 hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
