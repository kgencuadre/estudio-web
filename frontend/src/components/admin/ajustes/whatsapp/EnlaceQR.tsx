import { useState } from 'react';
import { Copy, Printer, QrCode } from 'lucide-react';
import { apiFetch } from '../../../../api';

export function EnlaceQR({ defaultPhone = '' }: { defaultPhone?: string }) {
  const [phone, setPhone] = useState(defaultPhone);
  const [text, setText] = useState('Hola, quiero información');
  const [url, setUrl] = useState('');
  const [svg, setSvg] = useState('');
  const [copied, setCopied] = useState(false);

  const generar = async () => {
    const q = new URLSearchParams({ phone, text }).toString();
    const res = await apiFetch<{ url: string; qr_svg: string }>(`/api/whatsapp/link?${q}`, {}, true);
    setUrl(res.url);
    setSvg(res.qr_svg);
  };

  const copiar = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-sm text-zinc-200">
      <h3 className="font-semibold text-white">Enlace corto y código QR de WhatsApp</h3>
      <div className="grid gap-2 sm:grid-cols-3">
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Número con código (ej. 56912345678)" className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs text-white" />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Mensaje preparado" className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs text-white" />
        <button type="button" onClick={() => void generar()} disabled={!phone.trim()} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-medium text-zinc-950 disabled:opacity-40">
          <QrCode className="h-4 w-4" /> Generar enlace y QR
        </button>
      </div>
      {url && (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-zinc-800 bg-zinc-950 p-3 sm:flex-row sm:items-center">
          <div className="rounded-lg bg-white p-2">
            <img src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`} alt="Código QR de WhatsApp" className="h-44 w-44" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="break-all text-xs text-zinc-300">{url}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void copiar()} className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-zinc-700 px-3 text-xs text-white">
                <Copy className="h-4 w-4" /> {copied ? 'Copiado' : 'Copiar enlace'}
              </button>
              <button type="button" onClick={() => window.print()} className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-zinc-700 px-3 text-xs text-white">
                <Printer className="h-4 w-4" /> Imprimir QR
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
