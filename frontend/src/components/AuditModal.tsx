import React, { useEffect, useState } from 'react';
import { Activity, Database, Loader2, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';
import { useGraphStore } from '../store/useGraphStore';
import type { AuditLog } from '../types/graph';

export const AuditModal: React.FC = () => {
  const { t } = useT();
  const { auditModalOpen, setAuditModalOpen, notify } = useGraphStore();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [cacheStats, setCacheStats] = useState<{ total_entries: number; valid_entries: number } | null>(null);
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [auditRows, cStats] = await Promise.all([api.listAuditLogs(80), api.getCacheStats()]);
      setLogs(auditRows);
      setCacheStats(cStats);
    } catch (err: any) {
      notify('error', err?.message || '加载审计日志失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (auditModalOpen) loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auditModalOpen]);

  if (!auditModalOpen) return null;

  const handleClearCache = async () => {
    try {
      const res = await api.clearCache();
      notify('info', `已清理 ${res.cleared} 条本地 FOFA 查询缓存`);
      loadData();
    } catch (err: any) {
      notify('error', err?.message || '清理缓存失败');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl bg-panel border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">{t('auditTitle')}</h3>
          </div>
          <button
            onClick={() => setAuditModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-800 bg-slate-900/50 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <Database className="w-4 h-4 text-emerald-400" />
            <span>
              {t('validCachePrefix')}
              <strong className="text-emerald-300 font-mono">{cacheStats?.valid_entries ?? 0}</strong>
              {t('validCacheSuffix')}
            </span>
          </div>
          <button
            onClick={handleClearCache}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t('clearCache')}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
              {t('loadingAudit')}
            </div>
          ) : logs.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">{t('noAuditLogs')}</div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 px-2">{t('colTime')}</th>
                  <th className="py-2 px-2">{t('colEndpoint')}</th>
                  <th className="py-2 px-2">{t('colQuery')}</th>
                  <th className="py-2 px-2 text-right">{t('colCount')}</th>
                  <th className="py-2 px-2 text-center">{t('colSource')}</th>
                  <th className="py-2 px-2 text-right">{t('colDuration')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
                {logs.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-800/40">
                    <td className="py-2 px-2 text-slate-400 whitespace-nowrap">
                      {row.created_at.replace('T', ' ').replace('Z', '')}
                    </td>
                    <td className="py-2 px-2 text-cyan-300 whitespace-nowrap">{row.endpoint}</td>
                    <td className="py-2 px-2 text-slate-200 max-w-xs truncate" title={row.query_text}>
                      {row.query_text}
                      {row.error_msg && <div className="text-rose-400 text-[10px] truncate">{row.error_msg}</div>}
                    </td>
                    <td className="py-2 px-2 text-right text-slate-300">{row.result_count}</td>
                    <td className="py-2 px-2 text-center">
                      {row.error_msg ? (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">{t('statusFailed')}</span>
                      ) : row.cached ? (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">{t('statusCached')}</span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">{t('statusLive')}</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-right text-slate-400">{row.duration_ms}ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
