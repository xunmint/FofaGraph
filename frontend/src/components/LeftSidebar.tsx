import React from 'react';
import {
  Eye,
  EyeOff,
  Filter,
  GitFork,
  Layers,
  Minimize2,
  Radar,
  Search,
  ShieldAlert,
  Sparkles,
  Tag,
} from 'lucide-react';
import { useGraphStore } from '../store/useGraphStore';
import { ALL_NODE_TYPES, ENTITY_META, type LayoutType } from '../types/graph';

const LAYOUTS: Array<{ id: LayoutType; label: string; desc: string }> = [
  { id: 'force', label: '力导向', desc: '聚类发现' },
  { id: 'dagre', label: '层级树', desc: '溯源血缘' },
  { id: 'radial', label: '辐射网', desc: '中心扩散' },
  { id: 'concentric', label: '同心圆', desc: '核心聚焦' },
];

export const LeftSidebar: React.FC = () => {
  const {
    stats,
    visibleTypes,
    hideNoise,
    collapseLeafServices,
    showEdgeLabels,
    hoverFocus,
    searchQuery,
    layoutType,
    toggleNodeType,
    setAllNodeTypes,
    setHideNoise,
    setCollapseLeafServices,
    setShowEdgeLabels,
    setHoverFocus,
    setSearchQuery,
    setLayoutType,
    focusNode,
  } = useGraphStore();

  return (
    <aside className="w-64 shrink-0 bg-panel border-r border-slate-800/90 flex flex-col overflow-hidden z-20">
      {/* Search inside graph */}
      <div className="p-3 border-b border-slate-800/80">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="在画布内搜索 IP / 域名 / 标签…"
            className="w-full bg-slate-950 border border-slate-700/80 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        {/* Metrics Summary */}
        <section>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-surface/90 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400">实体节点</div>
              <div className="text-lg font-bold text-slate-100 font-mono">
                {stats?.total_nodes ?? 0}
              </div>
            </div>
            <div className="bg-surface/90 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400">关联关系</div>
              <div className="text-lg font-bold text-cyan-300 font-mono">
                {stats?.total_edges ?? 0}
              </div>
            </div>
            <div className="bg-surface/90 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400">连通集群</div>
              <div className="text-sm font-semibold text-emerald-300 font-mono">
                {stats?.connected_components ?? 0}
              </div>
            </div>
            <div className="bg-surface/90 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400">CDN / 噪音</div>
              <div className="text-sm font-semibold text-amber-300 font-mono">
                {stats?.noise_nodes ?? 0}
              </div>
            </div>
          </div>
        </section>

        {/* Layout Selector */}
        <section>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2">
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span>图谱布局</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {LAYOUTS.map((l) => (
              <button
                key={l.id}
                onClick={() => setLayoutType(l.id)}
                className={`px-2.5 py-2 rounded-lg border text-left transition ${
                  layoutType === l.id
                    ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-200'
                    : 'bg-surface/60 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-medium">{l.label}</div>
                <div className="text-[10px] text-slate-400">{l.desc}</div>
              </button>
            ))}
          </div>
        </section>

        {/* Visual Clarity Controls */}
        <section className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            <span>视图清晰度优化</span>
          </div>

          <button
            onClick={() => setCollapseLeafServices(!collapseLeafServices)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition ${
              collapseLeafServices
                ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                : 'bg-surface/60 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
            title="将同一 IP 下无跨节点关联的孤立端口自动折叠为一个聚合节点，点击可展开"
          >
            <span className="flex items-center gap-2">
              <Minimize2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>智能折叠叶子端口</span>
            </span>
            <span className="text-[10px] font-mono">{collapseLeafServices ? '开' : '关'}</span>
          </button>

          <button
            onClick={() => setHoverFocus(!hoverFocus)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition ${
              hoverFocus
                ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                : 'bg-surface/60 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
            title="鼠标悬停节点时聚光灯高亮其直接关联邻域"
          >
            <span className="flex items-center gap-2">
              <Radar className="w-3.5 h-3.5 text-emerald-400" />
              <span>悬停邻域聚光灯</span>
            </span>
            <span className="text-[10px] font-mono">{hoverFocus ? '开' : '关'}</span>
          </button>

          <button
            onClick={() => setShowEdgeLabels(!showEdgeLabels)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition ${
              showEdgeLabels
                ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                : 'bg-surface/60 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
            title="默认仅在高亮时显示连线文字以保持画布整洁"
          >
            <span className="flex items-center gap-2">
              <Tag className="w-3.5 h-3.5 text-indigo-400" />
              <span>常显连线文字</span>
            </span>
            <span className="text-[10px] font-mono">{showEdgeLabels ? '开' : '关'}</span>
          </button>

          <button
            onClick={() => setHideNoise(!hideNoise)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition ${
              hideNoise
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                : 'bg-surface/60 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            <span className="flex items-center gap-2">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
              <span>隐藏 CDN / 蜜罐噪音</span>
            </span>
            {hideNoise ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 text-slate-500" />}
          </button>
        </section>

        {/* Entity Type Legend & Filter */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <Filter className="w-3.5 h-3.5 text-cyan-400" />
              <span>实体图层过滤</span>
            </div>
            <div className="flex gap-2 text-[10px]">
              <button onClick={() => setAllNodeTypes(true)} className="text-cyan-400 hover:underline">
                全选
              </button>
              <button onClick={() => setAllNodeTypes(false)} className="text-slate-400 hover:underline">
                清空
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {ALL_NODE_TYPES.map((t) => {
              const meta = ENTITY_META[t];
              const count = stats?.type_counts?.[t] ?? 0;
              const active = visibleTypes[t];
              return (
                <button
                  key={t}
                  onClick={() => toggleNodeType(t)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition ${
                    active ? 'bg-surface/80 text-slate-200' : 'opacity-40 text-slate-400 hover:opacity-70'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: meta.fill, boxShadow: `0 0 6px ${meta.stroke}` }}
                    />
                    <span>{meta.label}</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">{count}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Top Hubs */}
        {stats?.top_hubs && stats.top_hubs.length > 0 && (
          <section>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2">
              <Radar className="w-3.5 h-3.5 text-cyan-400" />
              <span>高关联度核心枢纽</span>
            </div>
            <div className="space-y-1.5">
              {stats.top_hubs.slice(0, 6).map((hub) => {
                const meta = ENTITY_META[hub.node_type];
                return (
                  <button
                    key={hub.id}
                    onClick={() => focusNode(hub.id)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-surface/60 hover:bg-slate-800 border border-slate-800/80 text-left transition"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span
                        className="text-[9px] font-mono px-1 py-0.5 rounded shrink-0"
                        style={{ backgroundColor: `${meta.fill}33`, color: meta.stroke }}
                      >
                        {meta.short}
                      </span>
                      <span className="text-xs text-slate-200 truncate">{hub.label}</span>
                    </div>
                    <span className="text-[10px] font-mono text-cyan-400 shrink-0 flex items-center gap-0.5">
                      <GitFork className="w-2.5 h-2.5" />
                      {hub.degree}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
};
