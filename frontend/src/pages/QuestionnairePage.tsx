import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, ClipboardList } from 'lucide-react';
import { apiFetch } from '../api';
import { SiteHeader } from '../components/SiteHeader';
import { navLabels } from '../components/siteNav';
import { usePublicStudio } from '../components/usePublicStudio';
import { pageTitle } from '../components/pageTitle';
import { Button, buttonClass } from '../ui/Button';
import { SelectField, TextArea, TextField } from '../ui/Field';

interface QField {
  key: string;
  label: string;
  type: 'text' | 'longtext' | 'number' | 'date' | 'select';
  required: boolean;
  options?: string[];
}

interface QuestionnaireData {
  id: number;
  token: string;
  client_name: string;
  business_name: string;
  title: string;
  fields: QField[];
  answers: Record<string, string>;
  status: 'pendiente' | 'respondido';
  submitted_at: string | null;
}

export function QuestionnairePage() {
  const { token = '' } = useParams<{ token: string }>();
  const studio = usePublicStudio();
  const [data, setData] = useState<QuestionnaireData | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setError('');
    apiFetch<QuestionnaireData>(`/api/questionnaires/${encodeURIComponent(token)}`)
      .then((res) => {
        if (!active) return;
        setData(res);
        setAnswers(res.answers || {});
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Cuestionario no disponible.');
      });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (data && studio?.studio_name) {
      document.title = pageTitle(data.title, studio.studio_name);
    }
  }, [data, studio?.studio_name]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSubmitError('');
    setBusy(true);
    try {
      const updated = await apiFetch<QuestionnaireData>(`/api/questionnaires/${encodeURIComponent(token)}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      });
      setData(updated);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'No pudimos enviar tus respuestas.');
    } finally {
      setBusy(false);
    }
  };

  const brand = studio?.studio_name ?? data?.business_name ?? '';
  return (
    <div className="min-h-screen bg-ui-bg font-ui text-ui-text">
      <SiteHeader studioName={brand} activePage="other" labels={navLabels(studio?.content)} />
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        {error && (
          <div className="rounded-ui border border-ui-border bg-ui-surface p-6 text-center">
            <h1 className="font-ui-display text-(length:--ui-text-xl)">Cuestionario no disponible</h1>
            <p role="alert" className="mt-2 text-sm text-ui-danger">{error}</p>
            <Link to="/" className={`mt-4 ${buttonClass('secondary')}`}>Volver al inicio</Link>
          </div>
        )}
        {!error && !data && <p role="status" className="text-sm text-ui-muted">Cargando cuestionario…</p>}
        {data && (
          <article className="space-y-6 rounded-ui border border-ui-border bg-ui-surface p-5 sm:p-8">
            <header className="space-y-1 border-b border-ui-border pb-4">
              <p className="text-sm font-medium text-ui-muted">{data.business_name}</p>
              <h1 className="flex items-center gap-2 font-ui-display text-(length:--ui-text-2xl)">
                <ClipboardList aria-hidden="true" className="h-6 w-6 text-ui-brand" /> {data.title}
              </h1>
              <p className="text-sm text-ui-muted">Para: {data.client_name}</p>
            </header>

            {data.status === 'respondido' ? (
              <div role="status" className="space-y-3 rounded-ui-sm border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm">
                <div className="flex items-start gap-3">
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="font-semibold">¡Gracias! Recibimos tus respuestas.</p>
                    {data.submitted_at && (
                      <p className="text-ui-muted">Enviado el {new Date(data.submitted_at).toLocaleString('es-CL')}.</p>
                    )}
                  </div>
                </div>
                <dl className="space-y-2 border-t border-emerald-500/30 pt-3">
                  {data.fields.map((f) => (
                    <div key={f.key}>
                      <dt className="text-xs font-semibold text-ui-muted">{f.label}</dt>
                      <dd className="text-sm">{data.answers[f.key] || '—'}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {data.fields.map((f) => {
                  const val = answers[f.key] ?? '';
                  const label = f.required ? `${f.label} *` : f.label;
                  const onChange = (next: string) => setAnswers((prev) => ({ ...prev, [f.key]: next }));
                  if (f.type === 'longtext') {
                    return <TextArea key={f.key} label={label} required={f.required} value={val} onChange={(e) => onChange(e.target.value)} />;
                  }
                  if (f.type === 'select') {
                    return (
                      <SelectField key={f.key} label={label} required={f.required} value={val} onChange={(e) => onChange(e.target.value)}>
                        <option value="">Selecciona una opción</option>
                        {(f.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                      </SelectField>
                    );
                  }
                  const inputType = f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text';
                  return <TextField key={f.key} type={inputType} label={label} required={f.required} value={val} onChange={(e) => onChange(e.target.value)} />;
                })}
                {submitError && <p role="alert" className="text-sm text-ui-danger">{submitError}</p>}
                <Button type="submit" loading={busy} className="w-full sm:w-auto">
                  Enviar cuestionario
                </Button>
              </form>
            )}
          </article>
        )}
      </main>
    </div>
  );
}
