import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, KeyRound, Loader2, Lock, Save, Server, X } from 'lucide-react';
import { IS_STATIC_DEMO, api } from '../api/client';
import { useT } from '../i18n';
import { useGraphStore } from '../store/useGraphStore';

export const SettingsModal: React.FC = () => {
  const { t } = useT();
  const {
    settingsModalOpen,
    setSettingsModalOpen,
    settings,
    account,
    accountError,
    refreshSettings,
    refreshAccount,
    notify,
  } = useGraphStore();

  const [apiBase, setApiBase] = useState('https://fofa.info');
  const [apiKey, setApiKey] = useState('');
  const [cacheTtl, setCacheTtl] = useState(24);
  const [fetchSize, setFetchSize] = useState(50);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (settingsModalOpen && settings) {
      setApiBase(settings.fofa_api_base || 'https://fofa.info');
      setApiKey('');
      setCacheTtl(settings.cache_ttl_hours);
      setFetchSize(settings.default_fetch_size);
    }
  }, [settingsModalOpen, settings]);

  if (!settingsModalOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (IS_STATIC_DEMO) return;
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        fofa_api_base: apiBase.trim() || 'https://fofa.info',
        cache_ttl_hours: cacheTtl,
        default_fetch_size: fetchSize,
      };
      if (apiKey.trim()) {
        payload.fofa_api_key = apiKey.trim();
      }
      await api.updateSettings(payload);
      await refreshSettings();
      await refreshAccount();
      notify('success', 'FOFA API 配置已保存');
    } catch (err: any) {
      notify('error', err?.message || '保存配置失败');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      await refreshAccount();
      if (useGraphStore.getState().account) {
        notify('success', 'FOFA API 连接测试通过');
      } else {
        notify('error', useGraphStore.getState().accountError || '连接测试失败');
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-[#111115] border border-white/[0.1] rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-zinc-300" />
            <h3 className="text-sm font-semibold text-zinc-100">{t('settingsTitle')}</h3>
          </div>
          <button
            onClick={() => setSettingsModalOpen(false)}
            className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          {IS_STATIC_DEMO && (
            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.09] flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-xs font-medium text-zinc-200">{t('demoSettingsTitle')}</div>
                <p className="text-[11px] leading-relaxed text-zinc-400">{t('demoSettingsDesc')}</p>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs text-zinc-300 mb-1.5 flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-zinc-500" />
              FOFA API Base URL
            </label>
            <input
              value={apiBase}
              onChange={(e) => setApiBase(e.target.value)}
              placeholder="https://fofa.info"
              disabled={IS_STATIC_DEMO}
              readOnly={IS_STATIC_DEMO}
              className="w-full h-9 bg-zinc-950 border border-white/[0.1] rounded-lg px-3 text-xs font-mono text-zinc-100 focus:outline-none focus:border-zinc-500 disabled:opacity-50 disabled:cursor-not-allowed transition"
            />
            <p className="text-[11px] text-zinc-500 mt-1">
              {t('apiBaseHint')} <code className="text-zinc-300">https://fofa.info</code>
            </p>
          </div>

          <div>
            <label className="block text-xs text-zinc-300 mb-1.5">
              FOFA API Key
              {!IS_STATIC_DEMO && settings?.fofa_api_key_configured && (
                <span className="text-emerald-400 font-mono ml-1.5 text-[11px]">
                  ({settings.fofa_api_key_masked})
                </span>
              )}
            </label>
            <input
              type="password"
              value={IS_STATIC_DEMO ? '' : apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              disabled={IS_STATIC_DEMO}
              readOnly={IS_STATIC_DEMO}
              placeholder={
                IS_STATIC_DEMO
                  ? t('demoSettingsKeyDisabled')
                  : settings?.fofa_api_key_configured
                  ? t('apiKeyPlaceholderKeep')
                  : t('apiKeyPlaceholderNew')
              }
              className="w-full h-9 bg-zinc-950 border border-white/[0.1] rounded-lg px-3 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 disabled:opacity-50 disabled:cursor-not-allowed transition"
            />
            <p className="text-[11px] text-zinc-500 mt-1">{t('apiKeyLocalHint')}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1.5">{t('cacheTtlLabel')}</label>
              <input
                type="number"
                min={0}
                max={720}
                value={cacheTtl}
                onChange={(e) => setCacheTtl(Number(e.target.value))}
                disabled={IS_STATIC_DEMO}
                readOnly={IS_STATIC_DEMO}
                className="w-full h-9 bg-zinc-950 border border-white/[0.1] rounded-lg px-3 text-xs font-mono text-zinc-100 focus:outline-none focus:border-zinc-500 disabled:opacity-50 disabled:cursor-not-allowed transition"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1.5">{t('defaultSizeLabel')}</label>
              <input
                type="number"
                min={10}
                max={1000}
                value={fetchSize}
                onChange={(e) => setFetchSize(Number(e.target.value))}
                disabled={IS_STATIC_DEMO}
                readOnly={IS_STATIC_DEMO}
                className="w-full h-9 bg-zinc-950 border border-white/[0.1] rounded-lg px-3 text-xs font-mono text-zinc-100 focus:outline-none focus:border-zinc-500 disabled:opacity-50 disabled:cursor-not-allowed transition"
              />
            </div>
          </div>

          {/* Live Account Card */}
          {!IS_STATIC_DEMO && account && (
            <div className="p-3 rounded-xl bg-emerald-500/[0.08] border border-emerald-500/25 text-xs space-y-1">
              <div className="flex items-center gap-1.5 text-emerald-300 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t('accountConnected')}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-zinc-300 pt-1 font-mono">
                <div>{t('accountUser')}: {account.username || account.email || '-'}</div>
                <div>{t('accountVip')}: VIP {account.vip_level ?? (account.isvip ? '✓' : '-')}</div>
                {typeof account.fofa_point === 'number' && <div>{t('accountFpoint')}: {account.fofa_point}</div>}
                {typeof account.remain_api_query === 'number' && <div>{t('accountRemainQuery')}: {account.remain_api_query}</div>}
              </div>
            </div>
          )}

          {!IS_STATIC_DEMO && accountError && !account && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {accountError}
            </div>
          )}

          <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
            {IS_STATIC_DEMO ? (
              <a
                href="https://github.com/xunmint/FofaGraph#readme"
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-zinc-200 inline-flex items-center gap-1.5 transition"
              >
                <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                {t('demoSelfHostLink')}
              </a>
            ) : (
              <button
                type="button"
                onClick={handleTest}
                disabled={testing}
                className="h-8 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-zinc-200 flex items-center gap-1.5 transition"
              >
                {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {t('testConnection')}
              </button>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className={
                  IS_STATIC_DEMO
                    ? 'h-8 px-4 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs transition'
                    : 'h-8 px-3.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06] transition'
                }
              >
                {t('close')}
              </button>
              {!IS_STATIC_DEMO && (
                <button
                  type="submit"
                  disabled={saving}
                  className="h-8 px-4 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs flex items-center gap-1.5 transition"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  {t('saveConfig')}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
