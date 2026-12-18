import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Loader2,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';
import { useGraphStore } from '../store/useGraphStore';
import type { PivotPreviewResponse } from '../types/graph';

export const PivotGuardModal: React.FC = () => {
  const { t } = useT();
  const {
    pivotModal,
    closePivotModal,
    activeWorkspaceId,
    settings,
    reloadGraph,
    notify,
  } = useGraphStore();

  const [excludeHoneypot, setExcludeHoneypot] = useState(true);
  const [status200Only, setStatus200Only] = useState(false);
  const [country, setCountry] = useState('');
  const [extraFilter, setExtraFilter] = useState('');
  const [full, setFull] = useState(false);
  const [size, setSize] = useState(50);
  const [useNext, setUseNext] = useState(false);
  const [forceRefresh, setForceRefresh] = useState(false);

  const [preview, setPreview] = useState<PivotPreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewErr, setPreviewErr] = useState('');
  const [executing, setExecuting] = useState(false);

  const { open, node, option } = pivotModal;

  useEffect(() => {
    if (!open) return;
    setSize(settings?.default_fetch_size || 50);
    setExcludeHoneypot(true);
    setStatus200Only(false);
    setCountry('');
    setExtraFilter('');
    setFull(false);
    setUseNext(false);
    setForceRefresh(false);
    setPreview(null);
    setPreviewErr('');
  }, [open, settings?.default_fetch_size]);

  const fetchPreview = async () => {
    if (!activeWorkspaceId || !node || !option) return;
    setLoadingPreview(true);
    setPreviewErr('');
    try {
      const res = await api.previewPivot(activeWorkspaceId, {
        node_id: node.id,
        action: option.action,
        exclude_honeypot: excludeHoneypot,
        status_200_only: status200Only,
        country: country.trim() || undefined,
        extra_filter: extraFilter.trim(),
        full,
      });
      setPreview(res);
    } catch (err: any) {
      setPreviewErr(err?.message || '预检请求失败');
    } finally {
      setLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (open && node && option) {
      fetchPreview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, node?.id, option?.action]);

  const handleExecute = async () => {
    if (!activeWorkspaceId || !node || !option) return;
    setExecuting(true);
    try {
      const res = await api.executePivot(activeWorkspaceId, {
        node_id: node.id,
        action: option.action,
        size,
        exclude_honeypot: excludeHoneypot,
        status_200_only: status200Only,
        country: country.trim() || undefined,
        extra_filter: extraFilter.trim(),
        full,
        use_next: useNext,
        force_refresh: forceRefresh,
      });
      await reloadGraph();
      const cacheTag = res.cached ? '（命中本地缓存，0 F点消耗）' : '';
      notify(
        'success',
        `拓线完成：拉取 ${res.fetched_records} 条记录，新增/更新 ${res.added_nodes.length} 个实体节点${cacheTag}`
      );
      res.warnings.forEach((w) => notify('warning', w));
      closePivotModal();
    } catch (err: any) {
      notify('error', err?.message || '执行拓线失败');
    } finally {
      setExecuting(false);
    }
  };

  if (!open || !node || !option) return null;

  const isHostEndpoint = option.endpoint === 'host';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl bg-panel border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center">
              <Compass className="w-4 h-4 text-cyan-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">{t('pivotGuardTitle')}</h3>
              <p className="text-xs text-slate-400">
                {option.title} · {t('pivotTarget')}: <span className="font-mono text-cyan-300">{node.value}</span>
              </p>
            </div>
          </div>
          <button onClick={closePivotModal} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Preview Risk Banner */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-300">{t('previewSection')}</span>
              <button
                onClick={fetchPreview}
                disabled={loadingPreview}
                className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${loadingPreview ? 'animate-spin' : ''}`} />
                {t('recheck')}
              </button>
            </div>

            {loadingPreview ? (
              <div className="py-4 flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                {t('previewLoading')}
              </div>
            ) : previewErr ? (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {previewErr}
              </div>
            ) : preview ? (
              <div className="space-y-3">
                <div
                  className={`p-3 rounded-lg border flex items-start gap-2.5 text-xs ${
                    preview.risk_level === 'danger'
                      ? 'bg-rose-500/10 border-rose-500/40 text-rose-200'
                      : preview.risk_level === 'warning'
                      ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  }`}
                >
                  {preview.risk_level === 'danger' ? (
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  ) : preview.risk_level === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-semibold">
                      {t('estimatedHits', { count: preview.estimated_total.toLocaleString() })}
                      {preview.cached ? ` ${t('cachedTag')}` : ''}
                    </div>
                    <div className="mt-0.5 opacity-90">{preview.risk_message}</div>
                    {preview.noise_warning && (
                      <div className="mt-1 text-amber-300">{t('nodeWarningPrefix')}{preview.noise_warning}</div>
                    )}
                  </div>
                </div>

                {/* Final Query Preview */}
                <div className="bg-slate-900 rounded-lg px-3 py-2 font-mono text-[11px] text-cyan-300 break-all border border-slate-800">
                  {preview.query}
                </div>

                {/* Stats Mini Breakdown */}
                {(preview.top_countries.length > 0 || preview.top_ports.length > 0) && (
                  <div className="grid grid-cols-2 gap-3 text-[11px]">
                    {preview.top_countries.length > 0 && (
                      <div className="bg-slate-900/70 rounded-lg p-2.5 border border-slate-800">
                        <div className="text-slate-400 font-semibold mb-1.5">{t('topCountries')}</div>
                        <div className="space-y-1">
                          {preview.top_countries.slice(0, 4).map((c) => (
                            <div key={c.name} className="flex justify-between">
                              <span className="text-slate-200 truncate">{c.name}</span>
                              <span className="font-mono text-cyan-400">{c.count}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {preview.top_ports.length > 0 && (
                      <div className="bg-slate-900/70 rounded-lg p-2.5 border border-slate-800">
                        <div className="text-slate-400 font-semibold mb-1.5">{t('topPorts')}</div>
                        <div className="space-y-1">
                          {preview.top_ports.slice(0, 4).map((p) => (
                            <div key={p.name} className="flex justify-between">
                              <span className="text-slate-200 font-mono">:{p.name}</span>
                              <span className="font-mono text-cyan-400">{p.count}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* Filter & Quota Controls (only for search endpoint) */}
          {!isHostEndpoint && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    {t('maxFetchCount')}: <span className="font-mono text-cyan-300 font-semibold">{size}</span>
                  </label>
                  <input
                    type="range"
                    min={10}
                    max={500}
                    step={10}
                    value={size}
                    onChange={(e) => setSize(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>{t('saveFpoint')}</span>
                    <span>100</span>
                    <span>500</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">{t('countryOptional')}</label>
                  <input
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder={t('countryPlaceholder')}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">{t('extraFilterLabel')}</label>
                <input
                  value={extraFilter}
                  onChange={(e) => setExtraFilter(e.target.value)}
                  placeholder={t('extraFilterPlaceholder')}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-300 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={excludeHoneypot}
                    onChange={(e) => setExcludeHoneypot(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  {t('excludeHoneypot')}
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={status200Only}
                    onChange={(e) => setStatus200Only(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  {t('onlyHttp200')}
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={full}
                    onChange={(e) => setFull(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  {t('searchFullHistory')}
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useNext}
                    onChange={(e) => setUseNext(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  {t('useNextCursor')}
                </label>
              </div>
            </div>
          )}

          <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={forceRefresh}
              onChange={(e) => setForceRefresh(e.target.checked)}
              className="accent-cyan-500"
            />
            {t('forceRefresh')}
          </label>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-900/60 flex items-center justify-end gap-2.5">
          <button
            onClick={closePivotModal}
            className="px-4 py-2 rounded-lg text-xs text-slate-300 hover:bg-slate-800 transition"
          >
            {t('cancel')}
          </button>
          <button
            onClick={handleExecute}
            disabled={executing}
            className="flex items-center gap-2 px-5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-xs shadow-lg shadow-cyan-500/20 transition"
          >
            {executing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{executing ? t('executingPivot') : t('confirmPivot')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
