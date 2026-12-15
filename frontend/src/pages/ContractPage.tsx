import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Download, Eraser, FileSignature } from 'lucide-react';
import { apiFetch } from '../api';
import { SiteHeader } from '../components/SiteHeader';
import { navLabels } from '../components/siteNav';
import { usePublicStudio } from '../components/usePublicStudio';
import { pageTitle } from '../components/pageTitle';
import { Button, buttonClass } from '../ui/Button';
import { TextField } from '../ui/Field';
import type { ContractItem } from '../types';

function formatMoney(currency: string, value: number): string {
  return `${currency || '$'}${Math.round(value || 0).toLocaleString('es-CL')}`;
}

export function ContractPage() {
  const { token = '' } = useParams<{ token: string }>();
  const studio = usePublicStudio();
  const [contract, setContract] = useState<ContractItem | null>(null);
  const [error, setError] = useState('');
  const [signerName, setSignerName] = useState('');
  const [hasStroke, setHasStroke] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signError, setSignError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    let active = true;
    setError('');
    apiFetch<ContractItem>(`/api/contracts/${encodeURIComponent(token)}`)
      .then((data) => {
        if (!active) return;
        setContract(data);
        setSignerName(data.signer_name || data.client_name || '');
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'No pudimos cargar el acuerdo.');
      });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (contract && studio?.studio_name) {
      document.title = pageTitle(contract.title, studio.studio_name);
    }
  }, [contract, studio?.studio_name]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(rect.width, 1);
    const scaleY = canvas.height / Math.max(rect.height, 1);
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
    ctx.stroke();
    setHasStroke(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const onPointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleSign = async () => {
    if (!contract) return;
    setSignError('');
    if (!signerName.trim()) {
      setSignError('Escribe tu nombre completo para firmar.');
      return;
    }
    const canvas = canvasRef.current;
    const sigData = hasStroke && canvas ? canvas.toDataURL('image/png') : '';
    if (!sigData) {
      setSignError('Dibuja tu firma en el recuadro.');
      return;
    }
    setSaving(true);
    try {
      const updated = await apiFetch<ContractItem>(`/api/contracts/${encodeURIComponent(token)}/sign`, {
        method: 'POST',
        body: JSON.stringify({ signer_name: signerName.trim(), signature_data: sigData }),
      });
      setContract(updated);
    } catch (err) {
      setSignError(err instanceof Error ? err.message : 'No se pudo guardar tu firma.');
    } finally {
      setSaving(false);
    }
  };

  const brand = studio?.studio_name ?? contract?.business_name ?? '';
  return (
    <div className="min-h-screen bg-ui-bg font-ui text-ui-text">
      <SiteHeader studioName={brand} activePage="other" labels={navLabels(studio?.content)} />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        {error && (
          <div className="rounded-ui border border-ui-border bg-ui-surface p-6 text-center">
            <h1 className="font-ui-display text-(length:--ui-text-xl)">Acuerdo no disponible</h1>
            <p role="alert" className="mt-2 text-sm text-ui-danger">{error}</p>
            <Link to="/" className={`mt-4 ${buttonClass('secondary')}`}>Volver al inicio</Link>
          </div>
        )}
        {!error && !contract && <p role="status" className="text-sm text-ui-muted">Cargando acuerdo…</p>}
        {contract && (
          <article className="space-y-6 rounded-ui border border-ui-border bg-ui-surface p-5 sm:p-8">
            <header className="space-y-2 border-b border-ui-border pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-ui-muted">{contract.business_name}</p>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${contract.status === 'firmado' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}>
                  {contract.status === 'firmado' ? 'Firmado' : 'Pendiente de firma'}
                </span>
              </div>
              <h1 className="font-ui-display text-(length:--ui-text-2xl)">{contract.title}</h1>
              <p className="text-sm text-ui-muted">
                {contract.client_name} · {formatMoney(contract.currency, contract.amount)}
                {contract.event_date ? ` · ${contract.event_date}` : ''}
              </p>
            </header>

            <div className="whitespace-pre-wrap rounded-ui-sm border border-ui-border bg-ui-bg p-4 text-sm leading-relaxed">
              {contract.rendered_body}
            </div>

            {contract.status === 'firmado' ? (
              <section className="space-y-4 rounded-ui-sm border border-emerald-500/40 bg-emerald-500/10 p-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold">Acuerdo firmado por {contract.signer_name}</p>
                    {contract.signed_at && (
                      <p className="text-ui-muted">Fecha: {new Date(contract.signed_at).toLocaleString('es-CL')}</p>
                    )}
                    {contract.content_hash && (
                      <p className="break-all text-xs text-ui-muted">Huella: {contract.content_hash.slice(0, 24)}…</p>
                    )}
                  </div>
                </div>
                {contract.signature_data && (
                  <div className="rounded-ui-sm border border-ui-border bg-white p-2">
                    <img src={contract.signature_data} alt={`Firma de ${contract.signer_name}`} className="mx-auto max-h-28" />
                  </div>
                )}
                <a href={`/api/contracts/${encodeURIComponent(contract.token)}/pdf`} className={buttonClass('primary')}>
                  <Download aria-hidden="true" className="h-4 w-4" /> Descargar comprobante (PDF)
                </a>
              </section>
            ) : (
              <section className="space-y-4 border-t border-ui-border pt-4">
                <h2 className="flex items-center gap-2 font-semibold">
                  <FileSignature aria-hidden="true" className="h-5 w-5" /> Firma del acuerdo
                </h2>
                <TextField
                  label="Nombre completo de quien firma"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  placeholder="Tu nombre y apellido"
                />
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="firma-canvas" className="text-sm font-medium">Dibuja tu firma</label>
                    <Button variant="quiet" onClick={clearCanvas}>
                      <Eraser aria-hidden="true" className="h-4 w-4" /> Limpiar firma
                    </Button>
                  </div>
                  <canvas
                    id="firma-canvas"
                    ref={canvasRef}
                    width={600}
                    height={180}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerLeave={onPointerUp}
                    className="h-40 w-full touch-none rounded-ui-sm border border-ui-border-strong bg-white"
                  />
                </div>
                {signError && <p role="alert" className="text-sm text-ui-danger">{signError}</p>}
                <Button onClick={handleSign} loading={saving} className="w-full sm:w-auto">
                  Firmar acuerdo
                </Button>
              </section>
            )}
          </article>
        )}
      </main>
    </div>
  );
}
