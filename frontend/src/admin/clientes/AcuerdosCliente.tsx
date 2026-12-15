import { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, FilePlus2 } from 'lucide-react';
import { apiFetch, getAdminToken } from '../../api';
import type { ContractItem, ContractTemplate } from '../../types';

async function downloadContractPdf(contractId: number) {
  const resp = await fetch(`/api/admin/contracts/${contractId}/pdf`, {
    headers: { Authorization: `Bearer ${getAdminToken()}` },
  });
  if (!resp.ok) return;
  const blob = await resp.blob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `acuerdo-${contractId}.pdf`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function AcuerdosCliente({ clientId }: { clientId: number }) {
  const [contracts, setContracts] = useState<ContractItem[]>([]);
  const [templates, setTemplates] = useState<ContractTemplate[]>([]);
  const [templateId, setTemplateId] = useState('');
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    void Promise.all([
      apiFetch<ContractItem[]>(`/api/admin/contracts?client_id=${clientId}`, {}, true),
      apiFetch<ContractTemplate[]>('/api/admin/contract-templates', {}, true),
    ]).then(([items, tpls]) => {
      setContracts(items);
      setTemplates(tpls);
      if (tpls.length > 0) setTemplateId(String(tpls[0].id));
    }).catch(() => {});
  }, [clientId]);

  const create = async () => {
    setCreating(true);
    try {
      const created = await apiFetch<ContractItem>('/api/admin/contracts', {
        method: 'POST',
        body: JSON.stringify({
          client_id: clientId,
          template_id: templateId ? Number(templateId) : null,
        }),
      }, true);
      setContracts((prev) => [created, ...prev]);
    } finally {
      setCreating(false);
    }
  };

  const copyLink = async (item: ContractItem) => {
    await navigator.clipboard?.writeText(`${window.location.origin}${item.sign_url}`).catch(() => {});
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId((curr) => (curr === item.id ? null : curr)), 1800);
  };

  return (
    <section aria-label="Acuerdos" className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-sm">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Acuerdos y contratos</h4>
      <div className="flex flex-wrap gap-2">
        {templates.length > 0 && (
          <select
            aria-label="Plantilla de acuerdo"
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            className="min-h-11 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white"
          >
            {templates.map((t) => <option key={t.id} value={String(t.id)}>{t.name}</option>)}
          </select>
        )}
        <button
          type="button"
          onClick={() => void create()}
          disabled={creating}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-amber-400 px-3 text-sm font-semibold text-zinc-950 disabled:opacity-50"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" /> {creating ? 'Creando…' : 'Crear acuerdo'}
        </button>
      </div>
      {contracts.length === 0 ? (
        <p className="text-xs text-zinc-400">Sin acuerdos enviados todavía.</p>
      ) : (
        <ul className="space-y-2">
          {contracts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-1.5 rounded-lg border border-zinc-800 px-2.5 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-white">{c.title}</p>
                <p className="text-xs text-zinc-400">
                  {c.status === 'firmado' ? `Firmado por ${c.signer_name}` : 'Pendiente de firma'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void copyLink(c)}
                aria-label={`Copiar enlace de ${c.title}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
              >
                {copiedId === c.id ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              </button>
              <a
                href={c.sign_url}
                target="_blank"
                rel="noreferrer"
                aria-label={`Abrir acuerdo ${c.title}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300 hover:bg-amber-400/30"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={() => void downloadContractPdf(c.id)}
                aria-label={`Descargar PDF de ${c.title}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
              >
                <Download className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
