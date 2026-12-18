import React, { useEffect, useMemo, useRef } from 'react';
import { CanvasEvent, Graph, NodeEvent, type LayoutOptions } from '@antv/g6';
import {
  Crosshair,
  GitBranch,
  Maximize2,
  RefreshCw,
  Route,
  ZoomIn,
  ZoomOut,
  X,
} from 'lucide-react';
import { useGraphStore } from '../store/useGraphStore';
import { ENTITY_META, type GraphNode, type LayoutType } from '../types/graph';

function buildLayoutConfig(layoutType: LayoutType): LayoutOptions {
  switch (layoutType) {
    case 'dagre':
      return {
        type: 'dagre',
        rankdir: 'LR',
        nodesep: 42,
        ranksep: 90,
      };
    case 'radial':
      return {
        type: 'radial',
        unitRadius: 130,
        preventOverlap: true,
        nodeSize: 56,
        strictRadial: false,
      };
    case 'concentric':
      return {
        type: 'concentric',
        preventOverlap: true,
        nodeSize: 60,
        minNodeSpacing: 44,
        equidistant: false,
      };
    case 'force':
    default:
      return {
        type: 'd3-force',
        preventOverlap: true,
        collide: { radius: 48, strength: 0.8 },
        link: { distance: 135, strength: 0.5 },
        manyBody: { strength: -340 },
      };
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

  // Compute filtered nodes & edges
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

  // Convert domain graph data into AntV G6 v5 GraphData
  const g6Data = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pathNodeSet = new Set(activePath?.found ? activePath.node_ids : []);
    const pathEdgeSet = new Set(activePath?.found ? activePath.edge_ids : []);
    const hasPath = pathNodeSet.size > 0;

    return {
      nodes: filteredNodes.map((n) => {
        const meta = ENTITY_META[n.node_type];
        const fillColor = n.color || (n.is_noise ? '#334155' : meta.fill);
        const strokeColor = n.is_noise ? '#f59e0b' : meta.stroke;
        const iconDataUrl = n.node_type === 'Icon' ? n.properties?.icon_data_url : undefined;
        const isMatch =
          q.length > 0 &&
          (n.label.toLowerCase().includes(q) ||
            n.value.toLowerCase().includes(q) ||
            n.tags.some((t) => t.toLowerCase().includes(q)));

        const states: string[] = [];
        if (n.id === selectedNodeId) states.push('selected');
        if (hasPath) {
          states.push(pathNodeSet.has(n.id) ? 'path' : 'dimmed');
        } else if (q.length > 0) {
          states.push(isMatch ? 'search' : 'dimmed');
        }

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
          size: meta.size,
          fill: fillColor,
          stroke: strokeColor,
          lineWidth: n.is_noise ? 2.5 : 2,
          lineDash: n.is_noise ? [4, 3] : undefined,
          shadowColor: strokeColor,
          shadowBlur: n.id === selectedNodeId ? 20 : 8,
          labelText: truncateLabel(n.label, 26),
          labelFill: '#e2e8f0',
          labelFontSize: 11,
          labelFontWeight: 500,
          labelPlacement: 'bottom',
          labelOffsetY: 8,
          labelBackground: true,
          labelBackgroundFill: 'rgba(6, 11, 22, 0.82)',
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
          states,
          data: {
            nodeType: n.node_type,
            value: n.value,
            isNoise: n.is_noise,
          },
          style,
        };
      }),
      edges: filteredEdges.map((e) => {
        const inPath = pathEdgeSet.has(e.id);
        const states: string[] = [];
        if (hasPath) {
          states.push(inPath ? 'path' : 'dimmed');
        }
        return {
          id: e.id,
          source: e.source_id,
          target: e.target_id,
          states,
          style: {
            stroke: inPath ? '#22d3ee' : '#334155',
            lineWidth: inPath ? 3.2 : 1.4,
            endArrow: true,
            endArrowSize: inPath ? 8 : 6,
            endArrowFill: inPath ? '#22d3ee' : '#475569',
            labelText: e.label || '',
            labelFill: inPath ? '#67e8f9' : '#94a3b8',
            labelFontSize: 10,
            labelBackground: true,
            labelBackgroundFill: 'rgba(6, 11, 22, 0.78)',
            labelBackgroundRadius: 3,
            labelPadding: [1, 4],
          },
        };
      }),
    };
  }, [filteredNodes, filteredEdges, selectedNodeId, activePath, searchQuery]);

  // Initialize AntV G6 v5 Graph instance once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const graph = new Graph({
      container: el,
      width: el.clientWidth || 800,
      height: el.clientHeight || 600,
      autoFit: 'view',
      animation: true,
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

    // Register canvas PNG exporter
    registerCanvasExporter(async () => {
      if (!graphRef.current) return null;
      return await graphRef.current.toDataURL({ mode: 'overall', type: 'image/png' });
    });

    // Interactions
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
    });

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
      resizeObserver.disconnect();
      registerCanvasExporter(null);
      graph.destroy();
      graphRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync data & layout updates into G6
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.setLayout(buildLayoutConfig(layoutType));
    graph.setData(g6Data as any);
    graph.render().catch(() => {
      // ignore transient render interruption
    });
  }, [g6Data, layoutType, layoutTrigger]);

  // Focus specific node when clicked from sidebar search or top hubs
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph || !focusNodeId) return;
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
