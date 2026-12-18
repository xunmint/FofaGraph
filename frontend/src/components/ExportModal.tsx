import React, { useEffect, useState } from 'react';
import { Copy, Download, FileCode2, FileImage, FileJson, FileText, Loader2, X } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';
import { useGraphStore } from '../store/useGraphStore';

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ExportModal: React.FC = () => {
  const { t } = useT();
  const {
    exportModalOpen,
    setExportModalOpen,
    activeWorkspaceId,
    activeWorkspace,
    exportCanvasPng,
    notify,
  } = useGraphStore();

  const [mdPreview, setMdPreview] = useState('');
  const [loadingMd, setLoadingMd] = useState(false);

  useEffect(() => {
    if (!exportModalOpen || !activeWorkspaceId) return;
    setLoadingMd(true);
    api
      .getExportText(activeWorkspaceId, 'md')
      .then(setMdPreview)
      .catch(() => setMdPreview('生成报告预览失败'))
      .finally(() => setLoadingMd(false));
  }, [exportModalOpen, activeWorkspaceId]);

  if (!exportModalOpen || !activeWorkspaceId) return null;

  const baseName = (activeWorkspace?.id || 'fofagraph').replace(/[^a-zA-Z0-9_-]/g, '_');

  const handleExportPng = async () => {
    if (!exportCanvasPng) {
      notify('error', '画布尚未就绪');
      return;
    }
    try {
      const dataUrl = await exportCanvasPng();
      if (!dataUrl) throw new Error('未能生成画布图像');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${baseName}-graph.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      notify('success', '高清图谱 PNG 已导出');
    } catch (err: any) {
      notify('error', err?.message || '导出 PNG 失败');
    }
  };

  const handleExportText = async (fmt: 'json' | 'graphml' | 'md') => {
    try {
      const text = fmt === 'md' && mdPreview ? mdPreview : await api.getExportText(activeWorkspaceId, fmt);
      const ext = fmt === 'md' ? 'report.md' : fmt;
      const mime =
        fmt === 'json'
          ? 'application/json;charset=utf-8'
          : fmt === 'graphml'
          ? 'application/xml;charset=utf-8'
          : 'text/markdown;charset=utf-8';
      triggerDownload(`${baseName}.${ext}`, text, mime);
      notify('success', `已导出 ${fmt.toUpperCase()} 文件`);
    } catch (err: any) {
      notify('error', err?.message || '导出失败');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl bg-panel border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">{t('exportTitle')}</h3>
          </div>
          <button
            onClick={() => setExportModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              onClick={handleExportPng}
              className="p-3 rounded-xl bg-surface hover:bg-slate-800 border border-slate-700/80 hover:border-cyan-500/50 text-left transition"
            >
              <FileImage className="w-5 h-5 text-cyan-400 mb-1.5" />
              <div className="text-xs font-semibold text-slate-100">{t('exportPng')}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{t('exportPngDesc')}</div>
            </button>

            <button
              onClick={() => handleExportText('md')}
              className="p-3 rounded-xl bg-surface hover:bg-slate-800 border border-slate-700/80 hover:border-cyan-500/50 text-left transition"
            >
              <FileText className="w-5 h-5 text-emerald-400 mb-1.5" />
              <div className="text-xs font-semibold text-slate-100">{t('exportMd')}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{t('exportMdDesc')}</div>
            </button>

            <button
              onClick={() => handleExportText('graphml')}
              className="p-3 rounded-xl bg-surface hover:bg-slate-800 border border-slate-700/80 hover:border-cyan-500/50 text-left transition"
            >
              <FileCode2 className="w-5 h-5 text-amber-400 mb-1.5" />
              <div className="text-xs font-semibold text-slate-100">{t('exportGraphml')}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{t('exportGraphmlDesc')}</div>
            </button>

            <button
              onClick={() => handleExportText('json')}
              className="p-3 rounded-xl bg-surface hover:bg-slate-800 border border-slate-700/80 hover:border-cyan-500/50 text-left transition"
            >
              <FileJson className="w-5 h-5 text-violet-400 mb-1.5" />
              <div className="text-xs font-semibold text-slate-100">{t('exportJson')}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{t('exportJsonDesc')}</div>
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-slate-300">{t('mdPreviewTitle')}</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(mdPreview);
                  notify('info', 'Copied');
                }}
                className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
              >
                <Copy className="w-3 h-3" />
                {t('copyAll')}
              </button>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 h-72 overflow-y-auto font-mono text-[11px] text-slate-300 whitespace-pre-wrap leading-relaxed">
              {loadingMd ? (
                <div className="flex items-center gap-2 text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                  {t('generatingReport')}
                </div>
              ) : (
                mdPreview
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
