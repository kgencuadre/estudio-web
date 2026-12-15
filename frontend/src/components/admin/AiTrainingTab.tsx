import { Activity, ArrowDown, ArrowUp, Check, RefreshCw, RotateCcw, Send } from 'lucide-react';
import { t } from '../../lib/terms';
import { BaseConocimiento } from '../../admin/ia/BaseConocimiento';

export interface ProviderStatusInfo {
  status: 'available' | 'no_key' | 'error' | 'exhausted';
  models: string[];
  balance: { available: boolean; total: string; currency: string } | null;
  ratelimit?: {
    requests_remaining?: string;
    requests_limit?: string;
    tokens_remaining?: string;
    tokens_limit?: string;
    reset?: string;
  };
  note: string;
  daily_limit?: number;
  usage: {
    h5: { requests: number; errors: number; tokens: number };
    h24: { requests: number; errors: number; tokens: number };
    d7: { requests: number; errors: number; tokens: number };
  };
}

export interface AIConfigData {
  has_gemini_key: boolean;
  gemini_key_preview: string;
  has_deepseek_key: boolean;
  deepseek_key_preview: string;
  has_claude_key: boolean;
  claude_key_preview: string;
  has_openai_key: boolean;
  openai_key_preview: string;
  has_openrouter_key: boolean;
  openrouter_key_preview: string;
  gemini_model: string;
  deepseek_model: string;
  claude_model: string;
  openai_model: string;
  openrouter_model: string;
  provider_priority: string[];
  last_provider_used: string;
  cached_status?: Record<string, ProviderStatusInfo>;
  identity: string;
  personality: string;
  conversation_flow: string;
  studio_info: string;
  faq: string;
  limits: string;
  examples: string;
  conversation_files: string[];
  last_error: string;
}

export type AISectionKey =
  | 'identity'
  | 'personality'
  | 'conversation_flow'
  | 'studio_info'
  | 'faq'
  | 'limits'
  | 'examples';

export const AI_SECTION_FIELDS: { key: AISectionKey; label: string; rows: number; help: string }[] = [
  { key: 'identity', label: '1. Quién eres', rows: 6, help: t('Nombre {del|de la negocio}, qué vendes y cuál es el objetivo del asistente.') },
  { key: 'personality', label: '2. Personalidad y forma de escribir', rows: 9, help: 'Tono, largo de los mensajes, emojis, humor. Da ejemplos concretos.' },
  { key: 'conversation_flow', label: '3. Cómo llevar la conversación (flujo de venta)', rows: 12, help: 'Pasos en orden: saludo → fecha → agenda → planes → reserva → cierre.' },
  { key: 'studio_info', label: t('4. Información {del|de la negocio}'), rows: 12, help: t('Los planes y precios se toman automáticamente de la pestaña {Servicios}. Aquí va lo demás: adicionales, horarios, pagos, datos de transferencia, {entregas}.') },
  { key: 'faq', label: '5. Preguntas frecuentes', rows: 5, help: 'Pregunta y respuesta, una por línea.' },
  { key: 'limits', label: '6. Límites (lo que nunca debes hacer)', rows: 6, help: 'Lo prohibido y cuándo derivar a una persona del equipo.' },
  { key: 'examples', label: '7. Ejemplos de conversación', rows: 12, help: 'Conversaciones modelo. También lee los .md de la carpeta conocimiento/conversaciones/.' },
];

interface AiTrainingTabProps {
  aiCfg: AIConfigData;
  setAiCfg: (cfg: AIConfigData) => void;
  apiKeysDraft: { gemini: string; deepseek: string; claude: string; openai: string; openrouter: string };
  setApiKeysDraft: React.Dispatch<
    React.SetStateAction<{ gemini: string; deepseek: string; claude: string; openai: string; openrouter: string }>
  >;
  providerStatus: Record<string, ProviderStatusInfo>;
  checkingStatus: boolean;
  applyingAi: boolean;
  onRefreshStatus: () => Promise<void>;
  onApplyAiProviders: () => Promise<void>;
  onQuickSaveRouting: (patch: Partial<AIConfigData>) => Promise<void>;
  aiSaved: boolean;
  onSaveAiConfig: (e: React.FormEvent) => Promise<void>;
  aiTestMsg: string;
  setAiTestMsg: (val: string) => void;
  aiTestLog: { role: string; content: string; fallback?: boolean }[];
  aiTestLoading: boolean;
  onTestAi: (e: React.FormEvent) => Promise<void>;
  onResetAiTest: () => Promise<void>;
}

export function AiTrainingTab({
  aiCfg,
  setAiCfg,
  apiKeysDraft,
  setApiKeysDraft,
  providerStatus,
  checkingStatus,
  applyingAi,
  onRefreshStatus,
  onApplyAiProviders,
  onQuickSaveRouting,
  aiSaved,
  onSaveAiConfig,
  aiTestMsg,
  setAiTestMsg,
  aiTestLog,
  aiTestLoading,
  onTestAi,
  onResetAiTest,
}: AiTrainingTabProps) {
  return (
    <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-3">
      <form
        onSubmit={onSaveAiConfig}
        className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 md:col-span-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">Entrenamiento del Asistente IA</h2>
            <p className="text-xs text-zinc-400">
              Todo lo que guardes aquí se aplica al instante en el chatbot de tu web y en WhatsApp.
            </p>
          </div>
          {aiSaved && (
            <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
              ✓ Entrenamiento guardado
            </span>
          )}
        </div>

        <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-zinc-200">
                Proveedores de IA y Prioridad (Failover automático)
              </p>
              <p className="text-xs text-zinc-400">
                Si la API #1 se queda sin créditos, tokens o falla, pasa automáticamente a la #2, #3 o #4.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {aiCfg.last_provider_used && (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 uppercase">
                  Último: {aiCfg.last_provider_used}
                </span>
              )}
              <button
                type="button"
                disabled={checkingStatus || applyingAi}
                onClick={onRefreshStatus}
                className="min-h-11 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${checkingStatus ? 'animate-spin' : ''}`} />
                {checkingStatus ? 'Analizando...' : 'Analizar Modelos y Cuotas'}
              </button>
              <button
                type="button"
                disabled={applyingAi || checkingStatus}
                onClick={onApplyAiProviders}
                className="min-h-11 inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1 text-xs font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
              >
                <Check className="h-3 w-3" />
                {applyingAi ? 'Aplicando...' : 'Aplicar'}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {(aiCfg.provider_priority || ['gemini', 'deepseek', 'claude', 'openai', 'openrouter']).map((prov, idx, arr) => {
              const meta: Record<
                string,
                {
                  title: string;
                  hasKey: boolean;
                  preview: string;
                  placeholder: string;
                  modelKey: 'gemini_model' | 'deepseek_model' | 'claude_model' | 'openai_model' | 'openrouter_model';
                  fallbackModels: string[];
                }
              > = {
                gemini: {
                  title: 'Google Gemini',
                  hasKey: aiCfg.has_gemini_key,
                  preview: aiCfg.gemini_key_preview,
                  placeholder: 'AIza... (aistudio.google.com)',
                  modelKey: 'gemini_model',
                  fallbackModels: ['gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro'],
                },
                deepseek: {
                  title: 'DeepSeek',
                  hasKey: aiCfg.has_deepseek_key,
                  preview: aiCfg.deepseek_key_preview,
                  placeholder: 'sk-... (platform.deepseek.com)',
                  modelKey: 'deepseek_model',
                  fallbackModels: ['deepseek-chat', 'deepseek-reasoner'],
                },
                claude: {
                  title: 'Anthropic Claude',
                  hasKey: aiCfg.has_claude_key,
                  preview: aiCfg.claude_key_preview,
                  placeholder: 'sk-ant-... (console.anthropic.com)',
                  modelKey: 'claude_model',
                  fallbackModels: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-latest'],
                },
                openai: {
                  title: 'OpenAI (GPT)',
                  hasKey: aiCfg.has_openai_key,
                  preview: aiCfg.openai_key_preview,
                  placeholder: 'sk-... (platform.openai.com)',
                  modelKey: 'openai_model',
                  fallbackModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
                },
                openrouter: {
                  title: 'OpenRouter',
                  hasKey: aiCfg.has_openrouter_key,
                  preview: aiCfg.openrouter_key_preview,
                  placeholder: 'sk-or-... (openrouter.ai/keys)',
                  modelKey: 'openrouter_model',
                  fallbackModels: ['openrouter/free'],
                },
              };
              const info = meta[prov];
              if (!info) return null;
              const live = providerStatus[prov];
              const availableModels = live?.models?.length ? live.models : info.fallbackModels;
              const selectedModel = aiCfg[info.modelKey] || availableModels[0];
              const modelOptions = availableModels.includes(selectedModel)
                ? availableModels
                : [selectedModel, ...availableModels];

              const move = (dir: -1 | 1) => {
                const next = [...arr];
                const target = idx + dir;
                if (target < 0 || target >= next.length) return;
                [next[idx], next[target]] = [next[target], next[idx]];
                setAiCfg({ ...aiCfg, provider_priority: next });
                onQuickSaveRouting({ provider_priority: next });
              };
              const draftKey = apiKeysDraft[prov as keyof typeof apiKeysDraft] || '';

              const dailyLimit = live?.daily_limit || 1500;
              const h24Pct = live ? Math.min(100, Math.round((live.usage.h24.requests / dailyLimit) * 100)) : 0;

              return (
                <details key={prov} className="group rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <summary className="min-h-11 flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-white">
                    <span className="text-amber-400">#{idx + 1}</span>
                    <span>{info.title}</span>
                    <span className={`h-2 w-2 rounded-full ${live?.status === 'available' ? 'bg-emerald-400' : live?.status === 'no_key' || !live ? 'bg-zinc-600' : 'bg-red-400'}`} />
                    <span className={`text-xs font-normal ${info.hasKey ? 'text-emerald-400' : 'text-zinc-500'}`}>{info.hasKey ? `Activa (${info.preview})` : 'Sin clave'}</span>
                    <span className="ml-auto text-zinc-500 transition group-open:rotate-180">⌄</span>
                  </summary>
                  <div className="mt-3 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => move(-1)}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-30"
                        title="Subir prioridad"
                        aria-label={`Subir prioridad de ${info.title}`}
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === arr.length - 1}
                        onClick={() => move(1)}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-30"
                        title="Bajar prioridad"
                        aria-label={`Bajar prioridad de ${info.title}`}
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>
                    <select
                      value={selectedModel}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAiCfg({ ...aiCfg, [info.modelKey]: val });
                        onQuickSaveRouting({ [info.modelKey]: val } as Partial<AIConfigData>);
                      }}
                      className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-amber-300 focus:border-amber-400 focus:outline-none"
                      title="Elegir modelo"
                      aria-label={`Modelo de ${info.title}`}
                    >
                      {[...new Set([...(prov === 'openrouter' ? ['openrouter/free'] : []), ...availableModels])].map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>

                    <input
                      type="password"
                      autoComplete="off"
                      value={draftKey}
                      onChange={(e) => setApiKeysDraft((prev) => ({ ...prev, [prov]: e.target.value }))}
                      aria-label={`Clave de ${info.title}`}
                      placeholder={info.hasKey ? 'Dejar vacío para mantener clave...' : info.placeholder}
                      className="flex-1 min-w-[160px] rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  {live && info.hasKey && (
                    <div className="grid grid-cols-1 gap-2 border-t border-zinc-800/70 pt-2 text-xs sm:grid-cols-4">
                      <div className="rounded-lg bg-zinc-950 px-2.5 py-1.5">
                        <span className="text-zinc-500">Estado / Cuota</span>
                        <p
                          className={`mt-0.5 font-semibold truncate ${
                            live.status === 'available' ? 'text-emerald-300' : 'text-red-400'
                          }`}
                          title={live.note}
                        >
                          {live.balance
                            ? `$${live.balance.total} ${live.balance.currency}`
                            : live.ratelimit?.requests_remaining
                            ? `${live.ratelimit.requests_remaining}/${live.ratelimit.requests_limit} reqs`
                            : live.status === 'available'
                            ? 'Disponible'
                            : live.note}
                        </p>
                      </div>
                      <div className="rounded-lg bg-zinc-950 px-2.5 py-1.5">
                        <span className="flex items-center gap-1 text-zinc-500">
                          <Activity className="h-3 w-3 text-sky-400" /> Últimas 5h
                        </span>
                        <p className="mt-0.5 font-semibold text-white">
                          {live.usage.h5.requests} msgs · {(live.usage.h5.tokens / 1000).toFixed(1)}k tok
                        </p>
                      </div>
                      <div className="rounded-lg bg-zinc-950 px-2.5 py-1.5">
                        <div className="flex items-center justify-between text-zinc-500">
                          <span>Hoy (24h)</span>
                          {live.daily_limit && <span>{h24Pct}%</span>}
                        </div>
                        <p className="mt-0.5 font-semibold text-white">
                          {live.usage.h24.requests}
                          {live.daily_limit ? ` / ${live.daily_limit}` : ' msgs'}
                        </p>
                        {live.daily_limit && (
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                            <div
                              className={`h-full rounded-full ${h24Pct > 85 ? 'bg-red-400' : 'bg-emerald-400'}`}
                              style={{ width: `${h24Pct}%` }}
                            />
                          </div>
                        )}
                      </div>
                      <div className="rounded-lg bg-zinc-950 px-2.5 py-1.5">
                        <span className="text-zinc-500">Semana (7 días)</span>
                        <p className="mt-0.5 font-semibold text-white">
                          {live.usage.d7.requests} msgs · {(live.usage.d7.tokens / 1000).toFixed(1)}k tok
                        </p>
                      </div>
                    </div>
                  )}
                  </div>
                </details>
              );
            })}
          </div>
          {aiCfg.last_error && (
            <p className="text-xs text-red-400">Último aviso de failover: {aiCfg.last_error}</p>
          )}
        </div>

        {AI_SECTION_FIELDS.map((f) => (
          <details key={f.key} className="group rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
            <summary className="min-h-11 flex cursor-pointer list-none items-start gap-2"><span><span className="block text-xs font-semibold text-zinc-300">{f.label}</span><span className="mt-0.5 block text-xs text-zinc-500">{f.help}</span></span><span className="ml-auto text-zinc-500 transition group-open:rotate-180">⌄</span></summary>
            <div className="mt-3">
            <textarea
              aria-label={f.label}
              rows={f.rows}
              value={aiCfg[f.key]}
              onChange={(e) => setAiCfg({ ...aiCfg, [f.key]: e.target.value })}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
            />
            {f.key === 'examples' && (
              <p className="mt-1.5 text-xs text-zinc-400">
                {aiCfg.conversation_files.length > 0
                  ? `Conversaciones reales cargadas desde conocimiento/conversaciones/: ${aiCfg.conversation_files.join(', ')}`
                  : 'No hay conversaciones en conocimiento/conversaciones/ (opcional; ver conocimiento/LEEME.md).'}
              </p>
            )}
            </div>
          </details>
        ))}

        <button
          type="submit"
          className="min-h-11 rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
        >
          Guardar Entrenamiento
        </button>
      </form>

      <details className="group self-start rounded-2xl border border-zinc-800 bg-zinc-900/80 p-5 lg:sticky lg:top-24">
        <summary className="min-h-11 flex cursor-pointer list-none items-center justify-between gap-2"><span className="text-base font-bold text-white">Probar IA en vivo</span><span className="ml-auto text-zinc-500 transition group-open:rotate-180">⌄</span></summary>
        <div className="mt-3 flex h-[500px] flex-col">
        <div className="flex items-center justify-between gap-2">
          <h3 className="sr-only">Probar IA en vivo</h3>
          <button
            type="button"
            onClick={onResetAiTest}
            title="Reiniciar conversación de prueba"
            className="min-h-11 inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            <RotateCcw className="h-3 w-3" /> Reiniciar
          </button>
        </div>
        <p className="mt-1 text-xs text-zinc-400">
          Responde con lo que ves escrito en los textos, aunque no lo hayas guardado. Si agenda algo, queda como pendiente.
        </p>

        <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto rounded-xl bg-zinc-950 p-3 text-xs">
          {aiTestLog.length === 0 ? (
            <p className="text-zinc-500">{t('Prueba escribiendo: "Hola, quiero reservar {un|una cita}"')}</p>
          ) : (
            aiTestLog.map((m, idx) => (
              <div key={idx} className={m.role === 'user' ? 'text-right' : 'text-left'}>
                <span
                  className={`inline-block max-w-[90%] whitespace-pre-wrap rounded-xl px-3 py-2 ${
                    m.role === 'user' ? 'bg-amber-400 font-medium text-zinc-950' : 'bg-zinc-800 text-zinc-100'
                  }`}
                >
                  {m.content}
                </span>
                {m.fallback && (
                  <p className="mt-1 text-xs text-amber-400">
                    ⚠ Modo respaldo (agrega tu GEMINI_API_KEY arriba)
                  </p>
                )}
              </div>
            ))
          )}
        </div>

        <form onSubmit={onTestAi} className="mt-3 flex gap-2">
          <input
            type="text"
            value={aiTestMsg}
            onChange={(e) => setAiTestMsg(e.target.value)}
            placeholder="Escribe un mensaje de prueba..."
            aria-label="Mensaje de prueba"
            className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Enviar mensaje de prueba"
            disabled={aiTestLoading}
            className="min-h-11 rounded-xl bg-amber-400 px-3.5 py-2 text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
        </div>
      </details>

      <BaseConocimiento />
    </div>
  );
}
