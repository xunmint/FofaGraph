import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Copy,
  Plus,
  Route,
  Save,
  ShieldAlert,
  Trash2,
  Workflow,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useGraphStore } from '../store/useGraphStore';
import { ENTITY_META, type PivotOption } from '../types/graph';

const COLOR_SWATCHES = ['#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#ec4899', '#71717a'];

export const InspectorDrawer: React.FC = () => {
  const {
    activeWorkspaceId,
    nodes,
    selectedNodeId,
    setSelectedNodeId,
    openPivotModal,
    openAutoPivotModal,
    handleNodePathClick,
    updateNodeLocalAndRemote,
    deleteNodeRemote,
    notify,
  } = useGraphStore();

  const node = nodes.find((n) => n.id === selectedNodeId) || null;
  const [pivots, setPivots] = useState<PivotOption[]>([]);
  const [note, setNote] = useState('');
  const [tagInput, setTagInput] = useState('');

  useEffect(() => {
    if (!node || !activeWorkspaceId) {
      setPivots([]);
      return;
    }
    setNote(node.note || '');
    api
      .getNodePivots(activeWorkspaceId, node.id)
      .then(setPivots)
      .catch(() => setPivots([]));
  }, [node?.id, activeWorkspaceId]);

  if (!node) return null;

  const meta = ENTITY_META[node.node_type];

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    notify('info', `已复制${label}`);
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tagInput.trim();
    if (!cleaned) return;
    const nextTags = Array.from(new Set([...node.tags, cleaned]));
    await updateNodeLocalAndRemote(node.id, { tags: nextTags });
    setTagInput('');
  };

  const handleRemoveTag = async (tag: string) => {
    await updateNodeLocalAndRemote(node.id, { tags: node.tags.filter((t) => t !== tag) });
  };

  const handleSaveNote = async () => {
    await updateNodeLocalAndRemote(node.id, { note });
  };

  const propEntries = Object.entries(node.properties || {}).filter(
    ([k, v]) => k !== 'icon_data_url' && v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)
  );

  return (
    <aside className="w-[300px] shrink-0 bg-panel border-l border-white/[0.07] flex flex-col overflow-hidden z-20">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-white/[0.06] flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: meta.stroke }} />
              {meta.label}
            </span>
            {node.is_noise && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">
                CDN/噪音
              </span>
            )}
          </div>
          <div className="text-[13px] font-semibold text-zinc-100 break-all leading-snug">{node.label}</div>
          <div className="text-[11px] font-mono text-zinc-500 break-all mt-1 flex items-center gap-1.5">
            <span>{node.value}</span>
            <button
              onClick={() => handleCopy(node.value, '节点值')}
              className="text-zinc-500 hover:text-zinc-200 shrink-0 transition"
              title="复制标识值"
            >
              <Copy className="w-3 h-3" />
            </button>
          </div>
        </div>
        <button
          onClick={() => setSelectedNodeId(null)}
          className="p-1 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] shrink-0 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-5">
        {/* Icon Preview if Icon Node */}
        {node.node_type === 'Icon' && node.properties?.icon_data_url && (
          <div className="flex items-center gap-3 p-2.5 rounded-lg bg-white/[0.03] border border-white/[0.06]">
            <img
              src={node.properties.icon_data_url}
              alt="Favicon"
              className="w-9 h-9 rounded-md bg-zinc-950 p-1 border border-white/[0.08] object-contain"
            />
            <div className="text-xs">
              <div className="text-zinc-200 font-medium">站点 Favicon</div>
              <div className="text-zinc-500 font-mono text-[11px]">{node.value}</div>
            </div>
          </div>
        )}

        {/* Noise Reason Banner */}
        {node.is_noise && (
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200/90 flex items-start gap-2">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">{node.noise_reason || '已标记为噪音/CDN 节点，展开前请注意收敛条件。'}</div>
          </div>
        )}

        {/* FOFA Pivot Actions */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-medium text-zinc-500 tracking-wide">FOFA 拓线</span>
            <button
              onClick={() => openAutoPivotModal(node)}
              className="text-[11px] text-zinc-300 hover:text-white flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] transition"
            >
              <Workflow className="w-3 h-3" />
              自动扩散
            </button>
          </div>
          <div className="space-y-1">
            {pivots.map((opt) => (
              <div
                key={opt.action}
                className="group rounded-lg bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.06] hover:border-white/[0.12] px-2.5 py-2 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => openPivotModal(node, opt)}
                    className="text-xs font-medium text-zinc-200 group-hover:text-white text-left flex items-center gap-1"
                  >
                    <span>{opt.title}</span>
                    <ArrowUpRight className="w-3 h-3 text-zinc-500 group-hover:text-zinc-200" />
                  </button>
                  <button
                    onClick={() => handleCopy(opt.query, 'FOFA 查询语法')}
                    className="p-1 rounded text-zinc-500 hover:text-zinc-200"
                    title="复制 FOFA 语法"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
                <div className="text-[10px] font-mono text-zinc-500 truncate mt-0.5">{opt.query}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Attributes */}
        {propEntries.length > 0 && (
          <section>
            <div className="text-[11px] font-medium text-zinc-500 tracking-wide mb-2">资产属性</div>
            <div className="divide-y divide-white/[0.05] border-t border-b border-white/[0.05] text-xs">
              {propEntries.map(([key, val]) => (
                <div key={key} className="py-1.5 flex items-start justify-between gap-3">
                  <span className="text-zinc-500 font-mono text-[11px] shrink-0">{key}</span>
                  <span className="text-zinc-200 text-right break-all font-mono text-[11px]">
                    {Array.isArray(val) ? val.join(', ') : String(val)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tags */}
        <section>
          <div className="text-[11px] font-medium text-zinc-500 tracking-wide mb-2">标签</div>
          {node.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {node.tags.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-white/[0.06] text-zinc-200 border border-white/[0.08]"
                >
                  {t}
                  <button onClick={() => handleRemoveTag(t)} className="text-zinc-500 hover:text-rose-400">
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <form onSubmit={handleAddTag} className="flex gap-1.5">
            <input
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="添加研判标签…"
              className="flex-1 h-7 bg-white/[0.04] border border-white/[0.07] rounded-md px-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-white/[0.2]"
            />
            <button
              type="submit"
              className="h-7 w-7 rounded-md bg-white/[0.06] hover:bg-white/[0.1] text-zinc-300 flex items-center justify-center transition"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>
        </section>

        {/* Color Override */}
        <section>
          <div className="text-[11px] font-medium text-zinc-500 tracking-wide mb-2">节点标记色</div>
          <div className="flex items-center gap-2">
            {COLOR_SWATCHES.map((c) => (
              <button
                key={c}
                onClick={() => updateNodeLocalAndRemote(node.id, { color: c })}
                className={`w-4 h-4 rounded-full transition ${
                  node.color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-panel' : 'opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
            {node.color && (
              <button
                onClick={() => updateNodeLocalAndRemote(node.id, { color: null })}
                className="text-[11px] text-zinc-500 hover:text-zinc-200 ml-1"
              >
                重置
              </button>
            )}
          </div>
        </section>

        {/* Analyst Note */}
        <section>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-medium text-zinc-500 tracking-wide">研判笔记</span>
            <button
              onClick={handleSaveNote}
              className="text-[11px] text-zinc-400 hover:text-zinc-100 flex items-center gap-1 transition"
            >
              <Save className="w-3 h-3" />
              保存
            </button>
          </div>
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="记录研判线索或处置建议（会同步写入导出报告）…"
            className="w-full bg-white/[0.03] border border-white/[0.07] rounded-lg p-2.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-white/[0.2] resize-y"
          />
        </section>

        {node.source_query && (
          <div className="text-[10px] text-zinc-600 font-mono break-all">
            来源: {node.source_query}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="px-4 py-3 border-t border-white/[0.06] flex items-center gap-2">
        <button
          onClick={() => handleNodePathClick(node.id)}
          className="flex-1 h-8 flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-zinc-200 transition"
        >
          <Route className="w-3.5 h-3.5 text-zinc-400" />
          最短路径寻路
        </button>
        <button
          onClick={() => deleteNodeRemote(node.id)}
          className="h-8 w-8 rounded-lg hover:bg-rose-500/15 text-zinc-500 hover:text-rose-400 flex items-center justify-center transition"
          title="删除节点"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
};
