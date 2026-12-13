import { useState } from 'react';
import { apiFetch } from '../../api';
import { AI_SECTION_FIELDS, type AIConfigData, type ProviderStatusInfo } from '../../components/admin/AiTrainingTab';
import type { Datos } from '../useDatos';
import type { Avisos } from '../useAvisos';

export function useIA(datos: Datos, avisos: Avisos) {
  const { aiCfg, setAiCfg, setProviderStatus, refreshDashboard, refreshConversations } = datos;
  const { runAction } = avisos;
  const [apiKeysDraft, setApiKeysDraft] = useState({ gemini: '', deepseek: '', claude: '', openai: '', openrouter: '' });

  const [checkingStatus, setCheckingStatus] = useState(false);
  const [applyingAi, setApplyingAi] = useState(false);
  const [aiSaved, setAiSaved] = useState(false);
  const [aiTestMsg, setAiTestMsg] = useState('');
  const [aiTestLog, setAiTestLog] = useState<{ role: string; content: string; fallback?: boolean }[]>([]);
  const [aiTestLoading, setAiTestLoading] = useState(false);

  const handleResetAiTest = async () => {
    await runAction(async () => {
      await apiFetch('/api/admin/ai-test/reset', { method: 'POST' }, true);
      setAiTestLog([]);
    }, 'Chat de prueba reiniciado');
  };

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      const updated = await apiFetch<AIConfigData>(
        '/api/admin/ai-config',
        {
          method: 'PUT',
          body: JSON.stringify({
            gemini_api_key: apiKeysDraft.gemini.trim() ? apiKeysDraft.gemini.trim() : null,
            deepseek_api_key: apiKeysDraft.deepseek.trim() ? apiKeysDraft.deepseek.trim() : null,
            claude_api_key: apiKeysDraft.claude.trim() ? apiKeysDraft.claude.trim() : null,
            openai_api_key: apiKeysDraft.openai.trim() ? apiKeysDraft.openai.trim() : null,
            openrouter_api_key: apiKeysDraft.openrouter.trim() ? apiKeysDraft.openrouter.trim() : null,
            gemini_model: aiCfg.gemini_model,
            deepseek_model: aiCfg.deepseek_model,
            claude_model: aiCfg.claude_model,
            openai_model: aiCfg.openai_model,
            openrouter_model: aiCfg.openrouter_model,
            provider_priority: aiCfg.provider_priority,
            ...Object.fromEntries(AI_SECTION_FIELDS.map((f) => [f.key, aiCfg[f.key]])),
          }),
        },
        true
      );
      setAiCfg(updated);
      setApiKeysDraft({ gemini: '', deepseek: '', claude: '', openai: '', openrouter: '' });
      setAiSaved(true);
      setTimeout(() => setAiSaved(false), 3000);
      await refreshDashboard();
    }, 'Entrenamiento guardado');
  };

  const handleRefreshAiStatus = async () => {
    setCheckingStatus(true);
    try {
      const st = await apiFetch<Record<string, ProviderStatusInfo>>('/api/admin/ai-status', {}, true);
      setProviderStatus(st);
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleApplyAiProviders = async () => {
    setApplyingAi(true);
    try {
      await runAction(async () => {
        const updated = await apiFetch<AIConfigData>(
          '/api/admin/ai-config',
          {
            method: 'PUT',
            body: JSON.stringify({
              gemini_api_key: apiKeysDraft.gemini.trim() ? apiKeysDraft.gemini.trim() : null,
              deepseek_api_key: apiKeysDraft.deepseek.trim() ? apiKeysDraft.deepseek.trim() : null,
              claude_api_key: apiKeysDraft.claude.trim() ? apiKeysDraft.claude.trim() : null,
              openai_api_key: apiKeysDraft.openai.trim() ? apiKeysDraft.openai.trim() : null,
              openrouter_api_key: apiKeysDraft.openrouter.trim() ? apiKeysDraft.openrouter.trim() : null,
              gemini_model: aiCfg.gemini_model,
              deepseek_model: aiCfg.deepseek_model,
              claude_model: aiCfg.claude_model,
              openai_model: aiCfg.openai_model,
              openrouter_model: aiCfg.openrouter_model,
              provider_priority: aiCfg.provider_priority,
            }),
          },
          true
        );
        setAiCfg(updated);
        setApiKeysDraft({ gemini: '', deepseek: '', claude: '', openai: '', openrouter: '' });
        const [st] = await Promise.all([
          apiFetch<Record<string, ProviderStatusInfo>>('/api/admin/ai-status', {}, true),
          refreshDashboard(),
        ]);
        setProviderStatus(st);
      }, 'Cambios aplicados y cuotas actualizadas');
    } finally {
      setApplyingAi(false);
    }
  };

  const handleQuickSaveAiRouting = async (patch: Partial<AIConfigData>) => {
    await runAction(async () => {
      const updated = await apiFetch<AIConfigData>(
        '/api/admin/ai-config',
        { method: 'PUT', body: JSON.stringify(patch) },
        true
      );
      setAiCfg(updated);
      await refreshDashboard();
    }, 'Prioridad / modelo actualizado');
  };

  const handleTestAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = aiTestMsg.trim();
    if (!text || aiTestLoading) return;
    setAiTestMsg('');
    setAiTestLog((prev) => [...prev, { role: 'user', content: text }]);
    setAiTestLoading(true);
    try {
      await runAction(async () => {
        const draft = Object.fromEntries(AI_SECTION_FIELDS.map(({ key }) => [key, aiCfg[key]]));
        const res = await apiFetch<{ reply: string; using_fallback: boolean }>(
          '/api/admin/ai-test/message',
          { method: 'POST', body: JSON.stringify({ message: text, draft }) },
          true
        );
        // Solo estado y último proveedor: lo que se está escribiendo no se pisa.
        const ac = await apiFetch<AIConfigData>('/api/admin/ai-config', {}, true);
        setAiCfg((current) => ({ ...current, last_provider_used: ac.last_provider_used, last_error: ac.last_error }));
        if (ac.cached_status) setProviderStatus(ac.cached_status);
        setAiTestLog((prev) => [...prev, { role: 'assistant', content: res.reply, fallback: res.using_fallback }]);
        await Promise.all([refreshConversations(), refreshDashboard()]);
      });
    } finally {
      setAiTestLoading(false);
    }
  };

  return {
    apiKeysDraft, setApiKeysDraft, checkingStatus, applyingAi, aiSaved, aiTestMsg, setAiTestMsg, aiTestLog, aiTestLoading,
    handleResetAiTest, handleSaveAiConfig, handleRefreshAiStatus, handleApplyAiProviders, handleQuickSaveAiRouting, handleTestAi,
  };
}

export type IA = ReturnType<typeof useIA>;
