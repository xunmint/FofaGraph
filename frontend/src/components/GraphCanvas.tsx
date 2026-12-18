import React, { useEffect, useMemo, useRef } from 'react';
import { CanvasEvent, Graph, NodeEvent, type LayoutOptions } from '@antv/g6';
import {
  Crosshair,
  GitBranch,
  Maximize2,
  RefreshCw,
  Route,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useGraphStore } from '../store/useGraphStore';
import { ENTITY_META, type GraphNode, type LayoutType } from '../types/graph';

function buildLayoutConfig(layoutType: LayoutType): LayoutOptions {
  switch (layoutType) {
    case 'dagre':
      return {
        type: 'antv-dagre',
        rankdir: 'LR',
        nodesep: 48,
        ranksep: 96,
        preLayout: true,
      };
    case 'radial':
      return {
        type: 'radial',
        unitRadius: 150,
        preventOverlap: true,
        nodeSize: 78,
        strictRadial: false,
        preLayout: true,
      };
    case 'concentric':
      return {
        type: 'concentric',
        preventOverlap: true,
        nodeSize: 80,
        minNodeSpacing: 52,
        equidistant: false,
        preLayout: true,
      };
    case 'force':
    default:
      return {
        type: 'fruchterman',
        gravity: 6,
        speed: 5,
        maxIteration: 450,
        clustering: false,
        preventOverlap: true,
        nodeSize: 82,
        preLayout: true,
      } as LayoutOptions;
  }
}

function truncateLabel(text: string, maxLen = 24): string {
  if (!text) return '';
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

export const GraphCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const graphRef = useRef<Graph | null>(null);
  const nodeMapRef = useRef<Map<string, GraphNode>>(new Map());
  const readyRef = useRef<boolean>(false);

  const {
    nodes,
    edges,
    visibleTypes,
    hideNoise,
    searchQuery,
    layoutType,
    layoutTrigger,
    selectedNodeId,
    activePath,
    pathSourceId,
    focusNodeId,
    setSelectedNodeId,
    openContextMenu,
    closeContextMenu,
    handleNodePathClick,
    clearPath,
    triggerRelayout,
    registerCanvasExporter,
    openPivotModal,
    notify,
  } = useGraphStore();

  // Compute filtered nodes & edges (pure structural view)
  const { filteredNodes, filteredEdges } = useMemo(() => {
    const fNodes = nodes.filter((n) => {
      if (!visibleTypes[n.node_type]) return false;
      if (hideNoise && n.is_noise) return false;
      return true;
    });
    const allowedIds = new Set(fNodes.map((n) => n.id));
    const fEdges = edges.filter((e) => allowedIds.has(e.source_id) && allowedIds.has(e.target_id));
    return { filteredNodes: fNodes, filteredEdges: fEdges };
  }, [nodes, edges, visibleTypes, hideNoise]);

  useEffect(() => {
    const map = new Map<string, GraphNode>();
    filteredNodes.forEach((n) => map.set(n.id, n));
    nodeMapRef.current = map;
  }, [filteredNodes]);

  // Build structural G6 data WITHOUT depending on selectedNodeId / activePath / searchQuery
  // so clicking, searching, or highlighting never re-triggers layout or collapses nodes.
  const structureData = useMemo(() => {
    const count = Math.max(filteredNodes.length, 1);

    return {
      nodes: filteredNodes.map((n, idx) => {
        const meta = ENTITY_META[n.node_type];
        const fillColor = n.color || (n.is_noise ? '#334155' : meta.fill);
        const strokeColor = n.is_noise ? '#f59e0b' : meta.stroke;
        const iconDataUrl = n.node_type === 'Icon' ? n.properties?.icon_data_url : undefined;

        // Deterministic spiral initial positions so force layouts never start with zero-distance overlap
        const angle = (2 * Math.PI * idx) / count + idx * 0.35;
        const radius = 140 + Math.sqrt(idx + 1) * 75;
        const initX = n.x ?? Math.cos(angle) * radius;
        const initY = n.y ?? Math.sin(angle) * radius;

        const badges: Array<Record<string, any>> = [];
        if (n.is_noise) {
          badges.push({
            text: 'CDN/噪',
            placement: 'top-right',
            backgroundFill: '#f59e0b',
            fill: '#0f172a',
            fontSize: 9,
            fontWeight: 700,
            padding: [2, 4],
          });
        } else if (n.tags.length > 0) {
          badges.push({
            text: n.tags[0].slice(0, 6),
            placement: 'top-right',
            backgroundFill: '#0f172a',
            backgroundStroke: strokeColor,
            backgroundLineWidth: 1,
            fill: '#e2e8f0',
            fontSize: 9,
            padding: [2, 5],
          });
        }

        const style: Record<string, any> = {
          x: initX,
          y: initY,
          size: meta.size,
          fill: fillColor,
          stroke: strokeColor,
          opacity: 1,
          iconOpacity: 1,
          lineWidth: n.is_noise ? 2.5 : 2,
          lineDash: n.is_noise ? [4, 3] : undefined,
          shadowColor: strokeColor,
          shadowBlur: 10,
          labelText: truncateLabel(n.label, 26),
          labelFill: '#e2e8f0',
          labelOpacity: 1,
          labelFontSize: 11,
          labelFontWeight: 500,
          labelPlacement: 'bottom',
          labelOffsetY: 8,
          labelBackground: true,
          labelBackgroundFill: 'rgba(6, 11, 22, 0.85)',
          labelBackgroundRadius: 4,
          labelPadding: [2, 6],
          badges,
        };

        if (iconDataUrl) {
          style.iconSrc = iconDataUrl;
          style.iconWidth = 22;
          style.iconHeight = 22;
          style.iconRadius = 4;
        } else {
          style.iconText = meta.short;
          style.iconFill = '#ffffff';
          style.iconFontSize = 11;
          style.iconFontWeight = 700;
        }

        return {
          id: n.id,
          data: {
            nodeType: n.node_type,
            value: n.value,
            isNoise: n.is_noise,
          },
          style,
        };
      }),
      edges: filteredEdges.map((e) => ({
        id: e.id,
        source: e.source_id,
        target: e.target_id,
        style: {
          stroke: '#334155',
          lineWidth: 1.5,
          opacity: 1,
          shadowBlur: 0,
          shadowColor: 'transparent',
          endArrow: true,
          endArrowSize: 6,
          endArrowFill: '#475569',
          labelText: e.label || '',
          labelFill: '#94a3b8',
          labelOpacity: 1,
          labelFontSize: 10,
          labelBackground: true,
          labelBackgroundFill: 'rgba(6, 11, 22, 0.78)',
          labelBackgroundRadius: 3,
          labelPadding: [1, 4],
        },
      })),
    };
  }, [filteredNodes, filteredEdges]);

  // Helper to apply visual highlight states without re-running layout
  const syncVisualStates = () => {
    const graph = graphRef.current;
    if (!graph || !readyRef.current) return;

    const q = searchQuery.trim().toLowerCase();
    const pathNodeSet = new Set(activePath?.found ? activePath.node_ids : []);
    const pathEdgeSet = new Set(activePath?.found ? activePath.edge_ids : []);
    const hasPath = pathNodeSet.size > 0;

    const stateMap: Record<string, string[]> = {};

    for (const n of filteredNodes) {
      const states: string[] = [];
      if (n.id === selectedNodeId) states.push('selected');

      const isMatch =
        q.length > 0 &&
        (n.label.toLowerCase().includes(q) ||
          n.value.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q)));

      if (hasPath) {
        states.push(pathNodeSet.has(n.id) ? 'path' : 'dimmed');
      } else if (q.length > 0) {
        states.push(isMatch ? 'search' : 'dimmed');
      }
      stateMap[n.id] = states;
    }

    for (const e of filteredEdges) {
      const states: string[] = [];
      if (hasPath) {
        states.push(pathEdgeSet.has(e.id) ? 'path' : 'dimmed');
      }
      stateMap[e.id] = states;
    }

    try {
      graph.setElementState(stateMap, false);
      graph.draw();
    } catch {
      // ignore if elements are mid-transition
    }
  };

  // Initialize AntV G6 v5 Graph instance once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const graph = new Graph({
      container: el,
      width: el.clientWidth || 800,
      height: el.clientHeight || 600,
      autoFit: 'view',
      padding: 48,
      animation: false,
      behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
      node: {
        type: 'circle',
        state: {
          selected: {
            lineWidth: 3.5,
            stroke: '#22d3ee',
            shadowColor: '#22d3ee',
            shadowBlur: 24,
          },
          path: {
            lineWidth: 3.5,
            stroke: '#22d3ee',
            shadowColor: '#22d3ee',
            shadowBlur: 26,
          },
          search: {
            lineWidth: 3.5,
            stroke: '#facc15',
            shadowColor: '#facc15',
            shadowBlur: 24,
          },
          dimmed: {
            opacity: 0.2,
            iconOpacity: 0.2,
            labelOpacity: 0.2,
          },
        },
      },
      edge: {
        type: 'quadratic',
        state: {
          path: {
            stroke: '#22d3ee',
            lineWidth: 3.2,
            endArrowFill: '#22d3ee',
            labelFill: '#67e8f9',
            shadowColor: '#22d3ee',
            shadowBlur: 14,
          },
          dimmed: {
            opacity: 0.14,
            labelOpacity: 0.12,
          },
        },
      },
      layout: buildLayoutConfig(layoutType),
    });

    graphRef.current = graph;

    registerCanvasExporter(async () => {
      if (!graphRef.current) return null;
      return await graphRef.current.toDataURL({ mode: 'overall', type: 'image/png' });
    });

    graph.on(NodeEvent.CLICK, (evt: any) => {
      const targetId = evt?.target?.id;
      if (!targetId) return;
      closeContextMenu();
      const origEvent = evt?.originalEvent as MouseEvent | undefined;
      if (origEvent?.shiftKey) {
        handleNodePathClick(targetId);
      } else {
        setSelectedNodeId(targetId);
      }
    });

    graph.on(NodeEvent.DBLCLICK, (evt: any) => {
      const targetId = evt?.target?.id;
      if (!targetId) return;
      const node = nodeMapRef.current.get(targetId);
      if (!node) return;
      if (node.node_type === 'IP') {
        openPivotModal(node, {
          action: 'host_detail',
          title: '主机全量画像 (/v1/host)',
          description: '拉取该 IP 开放端口、协议、产品指纹与 ASN 聚合详情',
          query: `ip="${node.value}"`,
          endpoint: 'host',
        });
      }
    });

    graph.on(NodeEvent.CONTEXT_MENU, (evt: any) => {
      evt?.preventDefault?.();
      evt?.originalEvent?.preventDefault?.();
      const targetId = evt?.target?.id;
      if (!targetId) return;
      const node = nodeMapRef.current.get(targetId);
      if (!node) return;
      const clientX = evt?.originalEvent?.clientX ?? evt?.client?.x ?? 320;
      const clientY = evt?.originalEvent?.clientY ?? evt?.client?.y ?? 240;
      openContextMenu(clientX, clientY, node);
    });

    graph.on(CanvasEvent.CLICK, () => {
      closeContextMenu();
      const st = useGraphStore.getState();
      if (st.activePath || st.pathSourceId) {
        st.clearPath();
      }
      if (st.selectedNodeId) {
        st.setSelectedNodeId(null);
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const st = useGraphStore.getState();
        st.closeContextMenu();
        if (st.activePath || st.pathSourceId) st.clearPath();
        if (st.searchQuery) st.setSearchQuery('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    const resizeObserver = new ResizeObserver(() => {
      if (!containerRef.current || !graphRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      if (w > 0 && h > 0) {
        graphRef.current.setSize(w, h);
      }
    });
    resizeObserver.observe(el);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      readyRef.current = false;
      resizeObserver.disconnect();
      registerCanvasExporter(null);
      graph.destroy();
      graphRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-render & re-layout ONLY when graph structure or layout settings change
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    let cancelled = false;
    readyRef.current = false;

    const run = async () => {
      try {
        graph.stopLayout();
      } catch {
        // ignore if no layout running
      }
      graph.setLayout(buildLayoutConfig(layoutType));
      graph.setData(structureData as any);
      try {
        await graph.render();
        if (cancelled) return;
        readyRef.current = true;
        if (structureData.nodes.length > 0) {
          await graph.fitView({ padding: 56 } as any);
        }
        syncVisualStates();
      } catch {
        // ignore superseded render
      }
    };

    run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structureData, layoutType, layoutTrigger]);

  // Apply selection / path / search highlight states without re-running layout
  useEffect(() => {
    syncVisualStates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNodeId, activePath, searchQuery, filteredNodes, filteredEdges]);

  // Focus specific node when clicked from sidebar top hubs
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph || !focusNodeId || !readyRef.current) return;
    try {
      graph.focusElement(focusNodeId, true);
    } catch {
      // ignore if node is currently filtered out
    }
  }, [focusNodeId]);

  const handleZoomIn = () => graphRef.current?.zoomBy(1.2, true);
  const handleZoomOut = () => graphRef.current?.zoomBy(0.82, true);
  const handleFitView = () => graphRef.current?.fitView();

  return (
    <div
      className="relative flex-1 h-full graph-dot-grid overflow-hidden select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Empty canvas guidance */}
      {filteredNodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
          <div className="w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mb-4">
            <GitBranch className="w-8 h-8 text-cyan-400" />
          </div>
          <h3 className="text-lg font-semibold text-slate-200 mb-1">当前画布暂无可见实体</h3>
          <p className="text-sm text-slate-400 max-w-md">
            点击顶部「新增种子 / 探针」输入 IP、域名、URL 或 FOFA 语法开启溯源，或点击「演示案例」立即加载离线同源基础设施图谱。
          </p>
        </div>
      )}

      {/* Active Path Banner */}
      {(pathSourceId || activePath) && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-2xl bg-slate-900/95 border border-cyan-500/50 rounded-xl px-4 py-2.5 shadow-xl shadow-cyan-950/50 backdrop-blur flex items-center gap-3">
          <Route className="w-4 h-4 text-cyan-400 shrink-0" />
          <div className="text-xs text-slate-200 truncate">
            {activePath ? activePath.summary : '已选定寻路起点，请按住 Shift 点击画布中另一个节点查找最短关联路径…'}
          </div>
          <button
            onClick={clearPath}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
            title="清除路径高亮"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Bottom Floating Canvas Controls */}
      <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1.5 bg-slate-900/90 border border-slate-700/70 rounded-xl p-1.5 backdrop-blur shadow-lg">
        <button
          onClick={handleZoomIn}
          className="p-2 rounded-lg text-slate-300 hover:text-cyan-300 hover:bg-slate-800 transition"
          title="放大画布"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          onClick={handleZoomOut}
          className="p-2 rounded-lg text-slate-300 hover:text-cyan-300 hover:bg-slate-800 transition"
          title="缩小画布"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          onClick={handleFitView}
          className="p-2 rounded-lg text-slate-300 hover:text-cyan-300 hover:bg-slate-800 transition"
          title="自适应全图视野"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <div className="w-px h-5 bg-slate-700 mx-0.5" />
        <button
          onClick={triggerRelayout}
          className="p-2 rounded-lg text-slate-300 hover:text-cyan-300 hover:bg-slate-800 transition"
          title="重新计算当前布局"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
        <button
          onClick={() => notify('info', '操作提示：右键任意节点可按 FOFA 多维拓线；按住 Shift 依次点击两个节点可高亮最短关联路径。')}
          className="px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-cyan-300 hover:bg-slate-800 flex items-center gap-1.5 transition"
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>右键拓线 · Shift+点击寻路</span>
        </button>
      </div>
    </div>
  );
};
