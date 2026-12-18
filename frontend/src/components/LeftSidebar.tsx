import React from 'react';
import { Search, X } from 'lucide-react';
import { useGraphStore } from '../store/useGraphStore';
import { ALL_NODE_TYPES, ENTITY_META, type LayoutType } from '../types/graph';

const LAYOUTS: Array<{ id: LayoutType; label: string }> = [
  { id: 'force', label: '力导向' },
  { id: 'dagre', label: '层级' },
  { id: 'radial', label: '辐射' },
  { id: 'concentric', label: '同心' },
];

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: () => void;
  title?: string;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, checked, onChange, title }) => (
  <button
    type="button"
    onClick={onChange}
    title={title}
    className="w-full flex items-center justify-between py-1.5 px-1.5 -mx-1.5 rounded-md hover:bg-white/[0.04] transition group"
  >
    <span className="text-xs text-zinc-300 group-hover:text-zinc-100 transition">{label}</span>
    <span
      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-zinc-100' : 'bg-zinc-800 border border-white/[0.08]'
      }`}
    >
      <span
        className={`inline-block h-3 w-3 transform rounded-full transition-transform ${
          checked ? 'translate-x-3.5 bg-zinc-950' : 'translate-x-0.5 bg-zinc-400'
        }`}
      />
    </span>
  </button>
);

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

  const allSelected = ALL_NODE_TYPES.every((t) => visibleTypes[t]);

  return (
    <aside className="w-[248px] shrink-0 bg-panel border-r border-white/[0.07] flex flex-col overflow-hidden z-20">
      {/* Search Bar */}
      <div className="px-3.5 pt-3 pb-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索 IP、域名或标签…"
            className="w-full h-8 bg-white/[0.04] hover:bg-white/[0.06] focus:bg-white/[0.06] border border-white/[0.06] focus:border-white/[0.18] rounded-lg pl-8 pr-7 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none transition"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Compact Horizontal Metrics Strip */}
      <div className="px-3.5 pb-3 border-b border-white/[0.06]">
        <div className="grid grid-cols-4 divide-x divide-white/[0.06] py-1">
          <div className="pr-2">
            <div className="text-[15px] font-semibold text-zinc-100 tabular-nums leading-tight">
              {stats?.total_nodes ?? 0}
            </div>
            <div className="text-[10px] text-zinc-500 mt-0.5">实体</div>
          </div>
          <div className="px-2">
            <div className="text-[15px] font-semibold text-zinc-100 tabular-nums leading-tight">
              {stats?.total_edges ?? 0}
            </div>
            <div className="text-[10px] text-zinc-500 mt-0.5">关联</div>
          </div>
          <div className="px-2">
            <div className="text-[15px] font-semibold text-zinc-100 tabular-nums leading-tight">
              {stats?.connected_components ?? 0}
            </div>
            <div className="text-[10px] text-zinc-500 mt-0.5">集群</div>
          </div>
          <div className="pl-2">
            <div className="text-[15px] font-semibold text-zinc-300 tabular-nums leading-tight">
              {stats?.noise_nodes ?? 0}
            </div>
            <div className="text-[10px] text-zinc-500 mt-0.5">噪音</div>
          </div>
        </div>
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-5">
        {/* Segmented Layout Control */}
        <section>
          <div className="text-[11px] font-medium text-zinc-500 tracking-wide mb-2">布局</div>
          <div className="grid grid-cols-4 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.06]">
            {LAYOUTS.map((l) => (
              <button
                key={l.id}
                onClick={() => setLayoutType(l.id)}
                className={`py-1 rounded-md text-[11px] font-medium transition ${
                  layoutType === l.id
                    ? 'bg-zinc-800 text-zinc-100 shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </section>

        {/* Minimal Toggle Switches */}
        <section>
          <div className="text-[11px] font-medium text-zinc-500 tracking-wide mb-1.5">显示选项</div>
          <div className="space-y-0.5">
            <ToggleRow
              label="折叠叶子端口"
              checked={collapseLeafServices}
              onChange={() => setCollapseLeafServices(!collapseLeafServices)}
              title="将同一 IP 下无跨节点关联的孤立端口折叠为聚合簇"
            />
            <ToggleRow
              label="悬停邻域聚焦"
              checked={hoverFocus}
              onChange={() => setHoverFocus(!hoverFocus)}
              title="鼠标悬停节点时突出显示直接关联邻域"
            />
            <ToggleRow
              label="显示连线标签"
              checked={showEdgeLabels}
              onChange={() => setShowEdgeLabels(!showEdgeLabels)}
              title="常显连线上的关系文字"
            />
            <ToggleRow
              label="隐藏 CDN 噪音"
              checked={hideNoise}
              onChange={() => setHideNoise(!hideNoise)}
              title="隐藏识别出的 CDN / WAF / 蜜罐节点"
            />
          </div>
        </section>

        {/* Entity Layers */}
        <section>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-medium text-zinc-500 tracking-wide">实体图层</span>
            <button
              onClick={() => setAllNodeTypes(!allSelected)}
              className="text-[11px] text-zinc-500 hover:text-zinc-200 transition"
            >
              {allSelected ? '清空' : '全选'}
            </button>
          </div>

          <div className="space-y-0.5">
            {ALL_NODE_TYPES.map((t) => {
              const meta = ENTITY_META[t];
              const count = stats?.type_counts?.[t] ?? 0;
              const active = visibleTypes[t];
              return (
                <button
                  key={t}
                  onClick={() => toggleNodeType(t)}
                  className={`w-full flex items-center justify-between px-1.5 -mx-1.5 py-1 rounded-md text-xs transition ${
                    active
                      ? 'text-zinc-200 hover:bg-white/[0.04]'
                      : 'text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.02]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 transition-opacity ${active ? 'opacity-100' : 'opacity-25'}`}
                      style={{ backgroundColor: meta.stroke }}
                    />
                    <span className="truncate">{meta.label}</span>
                  </span>
                  <span className={`font-mono text-[11px] tabular-nums ${count > 0 && active ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Core Hubs */}
        {stats?.top_hubs && stats.top_hubs.length > 0 && (
          <section>
            <div className="text-[11px] font-medium text-zinc-500 tracking-wide mb-1.5">核心枢纽</div>
            <div className="space-y-0.5">
              {stats.top_hubs.slice(0, 6).map((hub) => {
                const meta = ENTITY_META[hub.node_type];
                return (
                  <button
                    key={hub.id}
                    onClick={() => focusNode(hub.id)}
                    className="w-full flex items-center justify-between gap-2 px-1.5 -mx-1.5 py-1.5 rounded-md hover:bg-white/[0.04] text-left transition group"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: meta.stroke }}
                      />
                      <span className="text-xs text-zinc-300 group-hover:text-white truncate font-mono">
                        {hub.label}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-zinc-500 group-hover:text-zinc-300 tabular-nums shrink-0">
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
