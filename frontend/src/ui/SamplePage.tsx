import { useState } from 'react';
import { brandTokens, contrast, DEFAULT_BRAND, type Theme } from './brand';
import { CONTROL_PAIRS, TEXT_PAIRS } from './pairs';
import { SampleComponents } from './SampleComponents';

const THEMES: { id: Theme; label: string }[] = [{ id: 'dark', label: 'Tema oscuro' }, { id: 'light', label: 'Tema claro' }];

function measure(theme: Theme, brand: string) {
  const probe = document.createElement('div');
  probe.dataset.theme = theme;
  document.body.append(probe);
  const styles = getComputedStyle(probe);
  const tokens = brandTokens(brand, theme);
  const own: Record<string, string> = { brand: tokens.brand, 'on-brand': tokens.onBrand, 'brand-text': tokens.brandText };
  const color = (name: string) => own[name] ?? styles.getPropertyValue(`--ui-${name}`).trim();
  const brandPairs: [string, string][] = [['on-brand', 'brand'], ['brand-text', 'bg'], ['brand-text', 'surface']];
  const rows = [...TEXT_PAIRS, ...brandPairs, ...CONTROL_PAIRS].map(([front, back]) => ({
    front, back, fg: color(front), bg: color(back), ratio: contrast(color(front), color(back)),
    minimum: CONTROL_PAIRS.some(([a, b]) => a === front && b === back) ? 3 : 4.5,
  }));
  probe.remove();
  return rows;
}

/** Muestra de todos los colores con su contraste medido (solo para revisar el diseño). */
export function SamplePage() {
  const [brand, setBrand] = useState(DEFAULT_BRAND);
  return (
    <main className="min-h-screen bg-zinc-950 p-4 text-zinc-100 sm:p-8">
      <h1 className="font-ui-display text-3xl">Muestra de diseño</h1>
      <label className="mt-4 flex min-h-11 w-fit items-center gap-3 text-sm">
        Probar un color de marca
        <input type="color" value={brand} onChange={(event) => setBrand(event.target.value)} className="h-11 w-16" />
      </label>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {THEMES.map((theme) => <ThemeSample key={theme.id} theme={theme.id} label={theme.label} brand={brand} />)}
      </div>
      <div className="mt-6"><SampleComponents /></div>
    </main>
  );
}

function ThemeSample({ theme, label, brand }: { theme: Theme; label: string; brand: string }) {
  const rows = measure(theme, brand);
  const failed = rows.filter((row) => !(row.ratio >= row.minimum)).length;
  return (
    <section data-theme={theme} className="rounded-ui border border-ui-border bg-ui-bg p-4 text-ui-text shadow-ui">
      <h2 className="font-ui-display text-2xl">{label}</h2>
      <p className={failed ? 'text-ui-danger' : 'text-ui-success'}>
        {failed ? `${failed} parejas sin contraste suficiente` : `${rows.length} parejas con contraste suficiente`}
      </p>
      <ul className="mt-3 grid gap-2">
        {rows.map((row) => (
          <li key={`${row.front}-${row.back}`} style={{ color: row.fg, background: row.bg }} className="flex justify-between gap-2 rounded-ui-sm border border-ui-border px-3 py-2 text-sm">
            <span>{row.front} sobre {row.back}</span>
            <span>{row.ratio.toFixed(2)}:1 (mín. {row.minimum})</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
