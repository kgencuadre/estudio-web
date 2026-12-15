import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Download, Plus, Trash2, TrendingDown, Wallet } from 'lucide-react';
import { apiFetch, getAdminToken } from '../../api';

interface ExpenseItem {
  id: number;
  description: string;
  category: string;
  amount: number;
  expense_date: string;
  client_name: string;
}

interface FinanceSummary {
  income: number;
  expenses: number;
  net_profit: number;
  pending_receivables: number;
  overdue_total: number;
  overdue_receivables: { client_id: number; client_name: string; session_date: string; balance: number }[];
}

function money(val: number): string {
  return '$' + Math.round(val || 0).toLocaleString('es-CL');
}

async function downloadCsv() {
  const resp = await fetch('/api/admin/finances/export.csv', {
    headers: { Authorization: `Bearer ${getAdminToken()}` },
  });
  if (!resp.ok) return;
  const blob = await resp.blob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'resumen-financiero.csv';
  link.click();
  URL.revokeObjectURL(link.href);
}

export function FinanzasPanel() {
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [sum, exp] = await Promise.all([
        apiFetch<FinanceSummary>('/api/admin/finances/summary', {}, true),
        apiFetch<ExpenseItem[]>('/api/admin/expenses', {}, true),
      ]);
      setSummary(sum);
      setExpenses(exp);
    } catch {
      // ignora si aún no hay datos
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!description.trim() || Number(amount) <= 0) {
      setError('Ingresa una descripción y un monto mayor a cero.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/admin/expenses', {
        method: 'POST',
        body: JSON.stringify({
          description: description.trim(),
          category: category.trim() || 'General',
          amount: Number(amount),
          expense_date: expenseDate,
        }),
      }, true);
      setDescription('');
      setAmount('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el gasto.');
    } finally {
      setBusy(false);
    }
  };

  const removeExpense = async (id: number) => {
    await apiFetch(`/api/admin/expenses/${id}`, { method: 'DELETE' }, true);
    await load();
  };

  if (!summary) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-base font-semibold text-white">
          <Wallet className="h-4 w-4 text-amber-400" aria-hidden="true" /> Finanzas reales y gastos
        </h3>
        <button
          type="button"
          onClick={() => void downloadCsv()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 text-sm font-semibold text-white hover:bg-zinc-800"
        >
          <Download className="h-4 w-4" aria-hidden="true" /> Exportar CSV
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <p className="text-xs text-zinc-400">Ingresos</p>
          <p className="mt-1 text-2xl font-bold text-white">{money(summary.income)}</p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <p className="flex items-center gap-1.5 text-xs text-zinc-400">
            <TrendingDown className="h-4 w-4 text-rose-400" aria-hidden="true" /> Gastos
          </p>
          <p className="mt-1 text-2xl font-bold text-white">{money(summary.expenses)}</p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <p className="text-xs text-zinc-400">Ganancia neta</p>
          <p className={`mt-1 text-2xl font-bold ${summary.net_profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {money(summary.net_profit)}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <p className="flex items-center gap-1.5 text-xs text-zinc-400">
            <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" /> Por cobrar vencido
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-300">{money(summary.overdue_total)}</p>
        </div>
      </div>

      {summary.overdue_receivables.length > 0 && (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
          <h4 className="font-semibold text-amber-300">Cuentas por cobrar vencidas</h4>
          <ul className="mt-2 space-y-1.5">
            {summary.overdue_receivables.map((row) => (
              <li key={row.client_id} className="flex items-center justify-between gap-2 text-xs text-zinc-200">
                <span>{row.client_name} · fecha {row.session_date}</span>
                <span className="font-semibold text-amber-300">{money(row.balance)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
        <h4 className="font-semibold text-white">Registrar gasto</h4>
        <form onSubmit={addExpense} className="mt-3 grid gap-2 sm:grid-cols-5">
          <input
            aria-label="Descripción del gasto"
            placeholder="Ej. Impresión o arriendo"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white sm:col-span-2"
          />
          <input
            aria-label="Categoría del gasto"
            placeholder="Categoría"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
          />
          <input
            type="number"
            min="1"
            aria-label="Monto del gasto"
            placeholder="Monto"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
          />
          <input
            type="date"
            aria-label="Fecha del gasto"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
          />
          <div className="sm:col-span-5">
            {error && <p role="alert" className="mb-2 text-xs text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-semibold text-zinc-950 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> {busy ? 'Guardando…' : 'Agregar gasto'}
            </button>
          </div>
        </form>

        {expenses.length > 0 && (
          <ul className="mt-4 space-y-2 border-t border-zinc-800 pt-4">
            {expenses.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium text-white">{item.description}</p>
                  <p className="text-xs text-zinc-400">
                    {item.expense_date} · {item.category}{item.client_name ? ` · ${item.client_name}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-rose-300">-{money(item.amount)}</span>
                  <button
                    type="button"
                    onClick={() => void removeExpense(item.id)}
                    aria-label={`Eliminar gasto ${item.description}`}
                    className="flex h-11 w-11 items-center justify-center rounded-lg text-red-300 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
