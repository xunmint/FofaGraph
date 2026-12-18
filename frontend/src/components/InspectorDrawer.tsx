import React, { useEffect, useState } from 'react';
import {
  Bot,
  Compass,
  Copy,
  Plus,
  Route,
  Save,
  ShieldAlert,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useGraphStore } from '../store/useGraphStore';
import { ENTITY_META, type PivotOption } from '../types/graph';

const COLOR_SWATCHES = ['#0284c7', '#059669', '#d97706', '#dc2626', '#7c3aed', '#db2777', '#475569'];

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
    <aside className="w-80 shrink-0 bg-panel border-l border-slate-800/90 flex flex-col overflow-hidden z-20">
      {/* Header */}
      <div className="p-3.5 border-b border-slate-800 flex items-start justify-between gap-2 bg-slate-900/50">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${meta.badgeBg}`}>
              {meta.label}
            </span>
            {node.is_noise && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                CDN/噪音
              </span>
            )}
          </div>
          <div className="text-sm font-semibold text-white break-all">{node.label}</div>
          <div className="text-[11px] font-mono text-slate-400 break-all mt-0.5 flex items-center gap-1">
            <span>{node.value}</span>
            <button
              onClick={() => handleCopy(node.value, '节点值')}
              className="p-0.5 text-slate-500 hover:text-cyan-300 shrink-0"
              title="复制标识值"
            >
              <Copy className="w-3 h-3" />
            </button>
          </div>
        </div>
        <button
          onClick={() => setSelectedNodeId(null)}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
        {/* Icon Preview if Icon Node */}
        {node.node_type === 'Icon' && node.properties?.icon_data_url && (
          <div className="flex items-center gap-3 p-3 rounded-xl bg-surface border border-slate-800">
            <img
              src={node.properties.icon_data_url}
              alt="Favicon"
              className="w-10 h-10 rounded-lg bg-slate-950 p-1 border border-slate-700 object-contain"
            />
            <div className="text-xs">
              <div className="text-slate-200 font-medium">站点 Favicon 缩略图</div>
              <div className="text-slate-400 font-mono text-[11px]">hash: {node.value}</div>
            </div>
          </div>
        )}

        {/* Noise Reason Banner */}
        {node.is_noise && (
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>{node.noise_reason || '已标记为噪音/CDN 节点，展开前请注意收敛条件。'}</div>
          </div>
        )}

        {/* Quick Pivot Actions */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <Compass className="w-3.5 h-3.5 text-cyan-400" />
              <span>FOFA 拓线动作</span>
            </div>
            <button
              onClick={() => openAutoPivotModal(node)}
              className="text-[11px] text-cyan-300 hover:text-cyan-200 flex items-center gap-1 bg-cyan-500/10 border border-cyan-500/30 px-2 py-0.5 rounded-md"
            >
              <Bot className="w-3 h-3" />
              自动扩散
            </button>
          </div>
          <div className="space-y-1.5">
            {pivots.map((opt) => (
              <div
                key={opt.action}
                className="rounded-lg bg-surface/80 border border-slate-800 hover:border-cyan-500/50 p-2.5 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => openPivotModal(node, opt)}
                    className="text-xs font-medium text-cyan-300 hover:text-cyan-200 text-left"
                  >
                    {opt.title} →
                  </button>
                  <button
                    onClick={() => handleCopy(opt.query, 'FOFA 查询语法')}
                    className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700"
                    title="复制 FOFA 语法"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
                <div className="text-[10px] font-mono text-slate-400 truncate mt-1">{opt.query}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Attributes */}
        {propEntries.length > 0 && (
          <section>
            <div className="text-xs font-semibold text-slate-300 mb-2">资产属性详情</div>
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 divide-y divide-slate-800/80 text-xs">
              {propEntries.map(([key, val]) => (
                <div key={key} className="px-3 py-2 flex items-start justify-between gap-3">
                  <span className="text-slate-400 font-mono text-[11px] shrink-0">{key}</span>
                  <span className="text-slate-200 text-right break-all font-mono text-[11px]">
                    {Array.isArray(val) ? val.join(', ') : String(val)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tags */}
        <section>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2">
            <Tag className="w-3.5 h-3.5 text-cyan-400" />
            <span>自定义研判标签</span>
          </div>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {node.tags.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-cyan-500/15 text-cyan-200 border border-cyan-500/30"
              >
                #{t}
                <button onClick={() => handleRemoveTag(t)} className="hover:text-rose-300">
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            ))}
          </div>
          <form onSubmit={handleAddTag} className="flex gap-1.5">
            <input
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="添加标签（如 真实源站）…"
              className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>
        </section>

        {/* Color Override */}
        <section>
          <div className="text-xs font-semibold text-slate-300 mb-2">节点分组配色</div>
          <div className="flex items-center gap-2">
            {COLOR_SWATCHES.map((c) => (
              <button
                key={c}
                onClick={() => updateNodeLocalAndRemote(node.id, { color: c })}
                className={`w-5 h-5 rounded-full border-2 transition ${
                  node.color === c ? 'border-white scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
            {node.color && (
              <button
                onClick={() => updateNodeLocalAndRemote(node.id, { color: null })}
                className="text-[11px] text-slate-400 hover:text-white ml-1"
              >
                重置
              </button>
            )}
          </div>
        </section>

        {/* Analyst Note */}
        <section>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-slate-300">分析师笔记（会写入导出报告）</span>
            <button
              onClick={handleSaveNote}
              className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
            >
              <Save className="w-3 h-3" />
              保存
            </button>
          </div>
          <textarea
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="记录该实体的研判依据、关联线索或处置建议…"
            className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500 resize-y"
          />
        </section>

        {/* Source Query & Footer Actions */}
        {node.source_query && (
          <div className="text-[10px] text-slate-500 font-mono break-all">
            来源: {node.source_query}
          </div>
        )}

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
          <button
            onClick={() => handleNodePathClick(node.id)}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-surface hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 transition"
          >
            <Route className="w-3.5 h-3.5 text-cyan-400" />
            最短路径寻路
          </button>
          <button
            onClick={() => deleteNodeRemote(node.id)}
            className="px-3 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs text-rose-300 transition"
            title="删除节点"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
};
