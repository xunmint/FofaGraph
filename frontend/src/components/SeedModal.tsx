import React, { useState } from 'react';
import { Globe, Loader2, Radar, Search, Terminal, X } from 'lucide-react';
import { api } from '../api/client';
import { useGraphStore } from '../store/useGraphStore';
import { ALL_NODE_TYPES, ENTITY_META, type NodeType } from '../types/graph';

type SeedTab = 'entity' | 'probe' | 'query';

export const SeedModal: React.FC = () => {
  const {
    seedModalOpen,
    setSeedModalOpen,
    activeWorkspaceId,
    nodes,
    refreshWorkspaces,
    selectWorkspace,
    reloadGraph,
    notify,
  } = useGraphStore();

  const [tab, setTab] = useState<SeedTab>('entity');
  const [createNewWs, setCreateNewWs] = useState(false);
  const [entityInput, setEntityInput] = useState('');
  const [nodeType, setNodeType] = useState<NodeType | ''>('');
  const [autoExpand, setAutoExpand] = useState(true);
  const [probeUrl, setProbeUrl] = useState('');
  const [fofaQuery, setFofaQuery] = useState('');
  const [size, setSize] = useState(50);
  const [excludeHoneypot, setExcludeHoneypot] = useState(true);
  const [useNext, setUseNext] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!seedModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) return;
    setSubmitting(true);
    try {
      let targetWsId = activeWorkspaceId;
      if (createNewWs) {
        const rawLabel = (tab === 'entity' ? entityInput : tab === 'probe' ? probeUrl : fofaQuery)
          .trim()
          .replace(/^https?:\/\//i, '')
          .slice(0, 42);
        if (rawLabel) {
          const newWs = await api.createWorkspace(`项目：${rawLabel}`);
          await refreshWorkspaces();
          await selectWorkspace(newWs.id);
          targetWsId = newWs.id;
        }
      }

      if (tab === 'entity') {
        if (!entityInput.trim()) return;
        const res = await api.seedEntity(targetWsId, {
          input_value: entityInput.trim(),
          node_type: nodeType || null,
          auto_expand: autoExpand,
          size,
          exclude_honeypot: excludeHoneypot,
        });
        await reloadGraph();
        if (res.pivot_result) {
          notify(
            'success',
            `种子已加入并展开：拉取 ${res.pivot_result.fetched_records} 条记录，新增 ${res.pivot_result.added_nodes.length} 个节点`
          );
        } else {
          notify('success', `种子节点 [${res.seed_node.node_type}] ${res.seed_node.value} 已添加到画布`);
        }
        setEntityInput('');
        setSeedModalOpen(false);
      } else if (tab === 'probe') {
        if (!probeUrl.trim()) return;
        const res = await api.seedProbe(targetWsId, probeUrl.trim());
        await reloadGraph();
        notify(
          'success',
          `主动探针完成：提取到 ${res.added_nodes.length} 个特征节点${res.icon_hash ? ` (icon_hash=${res.icon_hash})` : ''}`
        );
        res.warnings.forEach((w) => notify('warning', w));
        setProbeUrl('');
        setSeedModalOpen(false);
      } else {
        if (!fofaQuery.trim()) return;
        const res = await api.seedQuery(targetWsId, {
          query: fofaQuery.trim(),
          size,
          exclude_honeypot: excludeHoneypot,
          use_next: useNext,
        });
        await reloadGraph();
        notify(
          'success',
          `FOFA 语法导入完成：共命中 ${res.total_available.toLocaleString()} 条，已绘制 ${res.added_nodes.length} 个实体`
        );
        res.warnings.forEach((w) => notify('warning', w));
        setFofaQuery('');
        setSeedModalOpen(false);
      }
    } catch (err: any) {
      notify('error', err?.message || '添加种子失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-panel border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="text-sm font-semibold text-white">新增溯源起点（Seed）</div>
          <button
            onClick={() => setSeedModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 border-b border-slate-800 bg-slate-900/60 text-xs">
          <button
            type="button"
            onClick={() => setTab('entity')}
            className={`py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition ${
              tab === 'entity'
                ? 'border-cyan-400 text-cyan-300 bg-cyan-500/5 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            智能实体
          </button>
          <button
            type="button"
            onClick={() => setTab('probe')}
            className={`py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition ${
              tab === 'probe'
                ? 'border-cyan-400 text-cyan-300 bg-cyan-500/5 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radar className="w-3.5 h-3.5" />
            URL 主动探针
          </button>
          <button
            type="button"
            onClick={() => setTab('query')}
            className={`py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition ${
              tab === 'query'
                ? 'border-cyan-400 text-cyan-300 bg-cyan-500/5 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            FOFA 语法
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {tab === 'entity' && (
            <>
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  输入 IP、域名、备案号、Icon Hash、JARM 或 ASN
                </label>
                <input
                  autoFocus
                  value={entityInput}
                  onChange={(e) => setEntityInput(e.target.value)}
                  placeholder="例如：1.1.1.1 / example.com / 京ICP备... / -1482930174 / AS13335"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">实体类型（默认自动识别）</label>
                  <select
                    value={nodeType}
                    onChange={(e) => setNodeType(e.target.value as NodeType | '')}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                  >
                    <option value="">自动推断类型</option>
                    {ALL_NODE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {ENTITY_META[t].label} ({t})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">初始展开条数</label>
                  <input
                    type="number"
                    min={10}
                    max={500}
                    value={size}
                    onChange={(e) => setSize(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-5 text-xs text-slate-300">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoExpand}
                    onChange={(e) => setAutoExpand(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  加入画布后立即向 FOFA 展开第一层
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={excludeHoneypot}
                    onChange={(e) => setExcludeHoneypot(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  排除蜜罐
                </label>
              </div>
            </>
          )}

          {tab === 'probe' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-xs text-cyan-200 flex items-start gap-2">
                <Globe className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  直接访问目标站点，自动提取 <strong>DNS 解析 IP</strong>、<strong>Favicon 图标并计算 FOFA MurmurHash3 icon_hash</strong> 及 <strong>TLS 证书字段（CN / Org / SN）</strong>，在画布构建特征起点簇，再右键向 FOFA 全网扩线。
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">目标 URL</label>
                <input
                  autoFocus
                  value={probeUrl}
                  onChange={(e) => setProbeUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>
          )}

          {tab === 'query' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">标准 FOFA 查询语法</label>
                <textarea
                  autoFocus
                  rows={3}
                  value={fofaQuery}
                  onChange={(e) => setFofaQuery(e.target.value)}
                  placeholder='例如: cert.subject.org="Example Corp" && status_code="200"'
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 text-xs text-slate-300">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={excludeHoneypot}
                      onChange={(e) => setExcludeHoneypot(e.target.checked)}
                      className="accent-cyan-500"
                    />
                    排除蜜罐
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useNext}
                      onChange={(e) => setUseNext(e.target.checked)}
                      className="accent-cyan-500"
                    />
                    /search/next 游标拉取
                  </label>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <span>条数:</span>
                  <input
                    type="number"
                    min={10}
                    max={1000}
                    value={size}
                    onChange={(e) => setSize(Number(e.target.value))}
                    className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-slate-100"
                  />
                </div>
              </div>
            </div>
          )}

          {nodes.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-cyan-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={createNewWs}
                onChange={(e) => setCreateNewWs(e.target.checked)}
                className="accent-cyan-500"
              />
              新建独立项目空间（不与当前画布已有 {nodes.length} 个实体混合）
            </label>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSeedModalOpen(false)}
              className="px-4 py-2 rounded-lg text-xs text-slate-300 hover:bg-slate-800"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 px-5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-xs shadow-lg shadow-cyan-500/20"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitting ? '正在处理…' : '添加到画布'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
