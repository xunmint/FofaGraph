import React from 'react';
import {
  Bot,
  Compass,
  Loader2,
  Route,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useGraphStore } from '../store/useGraphStore';
import { ENTITY_META } from '../types/graph';

export const ContextMenu: React.FC = () => {
  const {
    contextMenu,
    closeContextMenu,
    openPivotModal,
    openAutoPivotModal,
    handleNodePathClick,
    updateNodeLocalAndRemote,
    deleteNodeRemote,
  } = useGraphStore();

  if (!contextMenu.visible || !contextMenu.node) return null;

  const node = contextMenu.node;
  const meta = ENTITY_META[node.node_type];

  // Clamp coordinates so menu never overflows viewport edges
  const left = Math.min(contextMenu.x, window.innerWidth - 300);
  const top = Math.min(contextMenu.y, window.innerHeight - 340);

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={closeContextMenu} onContextMenu={(e) => { e.preventDefault(); closeContextMenu(); }} />
      <div
        className="fixed z-50 w-68 bg-[#121216]/95 backdrop-blur-md border border-white/[0.1] rounded-xl shadow-2xl overflow-hidden"
        style={{ left: Math.max(12, left), top: Math.max(12, top) }}
      >
        {/* Header */}
        <div className="px-3 py-2 border-b border-white/[0.07]">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: meta.stroke }} />
            <span className="text-xs font-medium text-zinc-100 truncate">{node.label}</span>
          </div>
          {node.is_noise && (
            <div className="mt-1 text-[10px] text-amber-300 truncate">
              ⚠ {node.noise_reason || '已标记为噪音/CDN 节点'}
            </div>
          )}
        </div>

        {/* FOFA Pivot Options */}
        <div className="p-1 border-b border-white/[0.07]">
          <div className="px-2 py-1 text-[10px] font-medium text-zinc-500">FOFA 拓线</div>

          {contextMenu.loading ? (
            <div className="px-2 py-3 flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
              正在加载可用拓线维度…
            </div>
          ) : contextMenu.options.length === 0 ? (
            <div className="px-2 py-2 text-xs text-slate-500">该实体暂无预设拓线维度</div>
          ) : (
            <div className="space-y-0.5">
              {contextMenu.options.map((opt) => (
                <button
                  key={opt.action}
                  onClick={() => openPivotModal(node, opt)}
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-cyan-500/15 group transition"
                >
                  <div className="text-xs font-medium text-slate-100 group-hover:text-cyan-300">
                    {opt.title}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono truncate mt-0.5">{opt.query}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Utility Actions */}
        <div className="p-1.5 space-y-0.5">
          <button
            onClick={() => openAutoPivotModal(node)}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-cyan-300 font-medium hover:bg-cyan-500/15 transition"
          >
            <Bot className="w-3.5 h-3.5 text-cyan-400" />
            <span>从此节点一键自动扩散…</span>
          </button>

          <button
            onClick={() => {
              closeContextMenu();
              handleNodePathClick(node.id);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-slate-800 transition"
          >
            <Route className="w-3.5 h-3.5 text-cyan-400" />
            <span>设为最短路径寻路端点</span>
          </button>

          <button
            onClick={() => {
              closeContextMenu();
              updateNodeLocalAndRemote(node.id, {
                is_noise: !node.is_noise,
                noise_reason: !node.is_noise ? '分析师手动标记为噪音/无关节点' : '',
              });
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-slate-800 transition"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            <span>{node.is_noise ? '取消噪音标记' : '标记为噪音 / CDN 节点'}</span>
          </button>

          <button
            onClick={() => {
              closeContextMenu();
              deleteNodeRemote(node.id);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-rose-300 hover:bg-rose-500/15 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>从画布删除此节点</span>
          </button>
        </div>
      </div>
    </>
  );
};
