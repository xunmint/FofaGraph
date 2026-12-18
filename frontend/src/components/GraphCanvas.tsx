import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasEvent, Graph, NodeEvent, type LayoutOptions } from '@antv/g6';
import {
  Crosshair,
  GitBranch,
  Maximize2,
  Play,
  Plus,
  RefreshCw,
  Route,
  Workflow,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useGraphStore } from '../store/useGraphStore';
import { ENTITY_META, type GraphEdge, type GraphNode, type LayoutType } from '../types/graph';

const EDGE_PALETTE: Record<string, { stroke: string; dash?: number[] }> = {
  RESOLVES_TO: { stroke: 'rgba(52, 211, 153, 0.55)' },
  USES_CERT: { stroke: 'rgba(251, 191, 36, 0.55)' },
  HAS_ICON: { stroke: 'rgba(244, 114, 182, 0.6)' },
  HAS_JARM: { stroke: 'rgba(167, 139, 250, 0.55)' },
  MATCHES_FID: { stroke: 'rgba(251, 146, 60, 0.55)' },
  REGISTERED_BY: { stroke: 'rgba(45, 212, 191, 0.55)' },
  SAME_SUBNET: { stroke: 'rgba(56, 189, 248, 0.45)', dash: [4, 4] },
  BELONGS_TO_ASN: { stroke: 'rgba(100, 116, 139, 0.35)', dash: [3, 4] },
  EXPOSES: { stroke: 'rgba(99, 102, 241, 0.32)' },
};

// Deep jewel-tone inner fills paired with crisp neon borders for high-contrast readability
const NODE_INNER_FILL: Record<string, string> = {
  IP: '#0c2d48',
  Domain: '#063327',
  Service: '#1a1b4b',
  Cert: '#3d2407',
  Icon: '#42102c',
  JARM: '#29154d',
  ICP: '#0a3330',
  ASN: '#1e293b',
  FID: '#431a08',
};

function buildLayoutConfig(layoutType: LayoutType, nodeCount: number, isIncremental = false): LayoutOptions {
  const spacingScale = nodeCount > 40 ? 1.15 : 1;
  switch (layoutType) {
    case 'dagre':
      return {
        type: 'antv-dagre',
        rankdir: 'LR',
        nodesep: 56,
        ranksep: 120,
        preLayout: true,
      };
    case 'radial':
      return {
        type: 'radial',
        unitRadius: 175,
        preventOverlap: true,
        nodeSize: 96,
        strictRadial: false,
        preLayout: true,
      };
    case 'concentric':
      return {
        type: 'concentric',
        preventOverlap: true,
        nodeSize: 96,
        minNodeSpacing: 64,
        equidistant: false,
        preLayout: true,
      };
    case 'force':
    default:
      return {
        type: 'fruchterman',
        gravity: nodeCount > 35 ? 3.2 : 4.2,
        speed: isIncremental ? 4 : 6,
        maxIteration: isIncremental ? 180 : 480,
        clustering: false,
        preventOverlap: true,
        nodeSize: Math.round(104 * spacingScale),
        preLayout: true,
      } as LayoutOptions;
  }
}

function findFreeSpot(
  anchor: [number, number],
  occupied: Array<[number, number]>,
  outwardAngle: number,
  slotIndex: number,
  bounds?: { minX: number; maxX: number; minY: number; maxY: number },
  minDist = 104
): [number, number] {
  const radii = [135, 195, 255, 315];
  const angleOffsets = [0, 0.52, -0.52, 1.04, -1.04, 1.56, -1.56, 2.08, -2.08, 2.6, -2.6, Math.PI];

  const baseAngle = outwardAngle + (slotIndex % 2 === 0 ? 1 : -1) * Math.ceil(slotIndex / 2) * 0.45;
  let firstValidOutside: [number, number] | null = null;

  for (const r of radii) {
    for (const off of angleOffsets) {
      const theta = baseAngle + off;
      const cx = anchor[0] + Math.cos(theta) * r;
      const cy = anchor[1] + Math.sin(theta) * r;
      const clear = occupied.every(([ox, oy]) => {
        const dx = cx - ox;
        const dy = cy - oy;
        return dx * dx + dy * dy >= minDist * minDist;
      });
      if (!clear) continue;

      const inside =
        !bounds ||
        (cx >= bounds.minX && cx <= bounds.maxX && cy >= bounds.minY && cy <= bounds.maxY);
      if (inside) {
        return [cx, cy];
      }
      if (!firstValidOutside) {
        firstValidOutside = [cx, cy];
      }
    }
  }
  if (firstValidOutside) return firstValidOutside;
  const fallbackAngle = baseAngle + slotIndex * 0.7;
  return [anchor[0] + Math.cos(fallbackAngle) * 200, anchor[1] + Math.sin(fallbackAngle) * 200];
}

function truncateLabel(text: string, maxLen = 22): string {
  if (!text) return '';
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

function formatSmartLabel(n: GraphNode): string {
  if (n.node_type === 'Service') {
    const port = n.properties?.port ? String(n.properties.port) : '';
    const proto = n.properties?.protocol ? String(n.properties.protocol).toLowerCase() : '';
    const title = n.properties?.title ? String(n.properties.title).trim() : '';
    if (port) {
      const prefix = proto ? `${proto}:${port}` : `:${port}`;
      return title ? `${prefix} · ${truncateLabel(title, 14)}` : prefix;
    }
    return truncateLabel(n.label.replace(/^https?:\/\//i, ''), 20);
  }
  if (n.node_type === 'ASN') {
    return truncateLabel(n.label, 20);
  }
  if (n.node_type === 'Cert') {
    return truncateLabel(n.properties?.subject_cn || n.properties?.subject_org || n.label, 22);
  }
  return truncateLabel(n.label, 24);
}

interface ClusterInfo {
  id: string;
  ownerId: string;
  ownerLabel: string;
  count: number;
  portPreview: string;
  childIds: string[];
}

export const GraphCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const graphRef = useRef<Graph | null>(null);
  const nodeMapRef = useRef<Map<string, GraphNode>>(new Map());
  const clusterMapRef = useRef<Map<string, ClusterInfo>>(new Map());
  const adjacencyRef = useRef<Map<string, { neighbors: Set<string>; edges: Set<string> }>>(new Map());
  const posCacheRef = useRef<Map<string, [number, number]>>(new Map());
  const prevNodeIdsRef = useRef<Set<string>>(new Set());
  const prevEdgeIdsRef = useRef<Set<string>>(new Set());
  const lastWorkspaceRef = useRef<string | null>(null);
  const lastLayoutRef = useRef<string>('');
  const newcomerTimerRef = useRef<number | null>(null);
  const animRafRef = useRef<number | null>(null);
  const readyRef = useRef<boolean>(false);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [newcomerIds, setNewcomerIds] = useState<Set<string>>(() => new Set());
  const [expandedClusterOwners, setExpandedClusterOwners] = useState<Set<string>>(() => new Set());

  const {
    activeWorkspaceId,
    nodes,
    edges,
    visibleTypes,
    hideNoise,
    collapseLeafServices,
    showEdgeLabels,
    hoverFocus,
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
    openAutoPivotModal,
    setSeedModalOpen,
    startLiveDemoPlayback,
    notify,
  } = useGraphStore();

  // Reset per-cluster expansions & cached positions when switching workspaces
  useEffect(() => {
    setExpandedClusterOwners(new Set());
    setHoveredId(null);
    setNewcomerIds(new Set());
    posCacheRef.current.clear();
    prevNodeIdsRef.current.clear();
    prevEdgeIdsRef.current.clear();
  }, [activeWorkspaceId]);

  useEffect(() => {
    setExpandedClusterOwners(new Set());
  }, [collapseLeafServices]);

  // Step 1: Filter nodes/edges & optionally fold pure leaf Service nodes into neat cluster capsules
  const { displayNodes, displayEdges, clusters, degreeMap } = useMemo(() => {
    const baseNodes = nodes.filter((n) => {
      if (!visibleTypes[n.node_type]) return false;
      if (hideNoise && n.is_noise) return false;
      return true;
    });
    const allowedIds = new Set(baseNodes.map((n) => n.id));
    const baseEdges = edges.filter((e) => allowedIds.has(e.source_id) && allowedIds.has(e.target_id));

    // Degree calculation on base graph
    const deg = new Map<string, number>();
    const incident = new Map<string, GraphEdge[]>();
    for (const e of baseEdges) {
      deg.set(e.source_id, (deg.get(e.source_id) || 0) + 1);
      deg.set(e.target_id, (deg.get(e.target_id) || 0) + 1);
      if (!incident.has(e.source_id)) incident.set(e.source_id, []);
      if (!incident.has(e.target_id)) incident.set(e.target_id, []);
      incident.get(e.source_id)!.push(e);
      incident.get(e.target_id)!.push(e);
    }

    const baseNodeMap = new Map<string, GraphNode>();
    baseNodes.forEach((n) => baseNodeMap.set(n.id, n));

    const hiddenLeafIds = new Set<string>();
    const clusterList: ClusterInfo[] = [];

    if (collapseLeafServices && !searchQuery.trim()) {
      // Group pure degree-1 Service leaves by their single parent owner
      const leavesByOwner = new Map<string, GraphNode[]>();
      for (const n of baseNodes) {
        if (n.node_type !== 'Service') continue;
        if (n.tags.length > 0 || n.note.trim()) continue;
        const inc = incident.get(n.id) || [];
        if (inc.length !== 1) continue;
        const edge = inc[0];
        if (edge.edge_type !== 'EXPOSES') continue;
        const ownerId = edge.source_id === n.id ? edge.target_id : edge.source_id;
        if (expandedClusterOwners.has(ownerId)) continue;
        if (!leavesByOwner.has(ownerId)) leavesByOwner.set(ownerId, []);
        leavesByOwner.get(ownerId)!.push(n);
      }

      for (const [ownerId, leafList] of leavesByOwner.entries()) {
        if (leafList.length < 3) continue; // Only fold when an IP/Domain has 3+ isolated leaf services
        const owner = baseNodeMap.get(ownerId);
        const ports = Array.from(
          new Set(
            leafList
              .map((s) => String(s.properties?.port || '').trim())
              .filter(Boolean)
          )
        ).slice(0, 4);
        const portPreview = ports.length > 0 ? ports.join(', ') + (leafList.length > ports.length ? '…' : '') : '';
        clusterList.push({
          id: `cluster_${ownerId}`,
          ownerId,
          ownerLabel: owner?.label || ownerId,
          count: leafList.length,
          portPreview,
          childIds: leafList.map((s) => s.id),
        });
        leafList.forEach((s) => hiddenLeafIds.add(s.id));
      }
    }

    const finalNodes = baseNodes.filter((n) => !hiddenLeafIds.has(n.id));
    const finalEdges = baseEdges.filter(
      (e) => !hiddenLeafIds.has(e.source_id) && !hiddenLeafIds.has(e.target_id)
    );

    return {
      displayNodes: finalNodes,
      displayEdges: finalEdges,
      clusters: clusterList,
      degreeMap: deg,
    };
  }, [
    nodes,
    edges,
    visibleTypes,
    hideNoise,
    collapseLeafServices,
    expandedClusterOwners,
    searchQuery,
  ]);

  // Keep fast lookup refs updated
  useEffect(() => {
    const nMap = new Map<string, GraphNode>();
    displayNodes.forEach((n) => nMap.set(n.id, n));
    nodeMapRef.current = nMap;

    const cMap = new Map<string, ClusterInfo>();
    clusters.forEach((c) => cMap.set(c.id, c));
    clusterMapRef.current = cMap;

    const adj = new Map<string, { neighbors: Set<string>; edges: Set<string> }>();
    const addLink = (u: string, v: string, eid: string) => {
      if (!adj.has(u)) adj.set(u, { neighbors: new Set(), edges: new Set() });
      if (!adj.has(v)) adj.set(v, { neighbors: new Set(), edges: new Set() });
      adj.get(u)!.neighbors.add(v);
      adj.get(u)!.edges.add(eid);
      adj.get(v)!.neighbors.add(u);
      adj.get(v)!.edges.add(eid);
    };
    displayEdges.forEach((e) => addLink(e.source_id, e.target_id, e.id));
    clusters.forEach((c) => addLink(c.ownerId, c.id, `edge_${c.id}`));
    adjacencyRef.current = adj;
  }, [displayNodes, displayEdges, clusters]);

  // Step 2: Build clean structural G6 data (premium jewel-dark palette + dynamic hub sizing)
  const structureData = useMemo(() => {
    const totalCount = Math.max(displayNodes.length + clusters.length, 1);

    const g6Nodes: any[] = displayNodes.map((n, idx) => {
      const meta = ENTITY_META[n.node_type];
      const deg = degreeMap.get(n.id) || 1;
      const isHub = deg >= 4;
      const isLeafSvc = n.node_type === 'Service' && deg <= 1;

      const baseSize = isLeafSvc ? 26 : meta.size;
      const dynamicSize = isHub ? Math.min(56, baseSize + Math.round(Math.sqrt(deg) * 4)) : baseSize;

      const innerFill = n.color || (n.is_noise ? '#292524' : NODE_INNER_FILL[n.node_type] || meta.fill);
      const strokeColor = n.is_noise ? '#f59e0b' : meta.stroke;
      const iconDataUrl = n.node_type === 'Icon' ? n.properties?.icon_data_url : undefined;

      const angle = (2 * Math.PI * idx) / totalCount + idx * 0.42;
      const radius = 150 + Math.sqrt(idx + 1) * 85;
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
          backgroundFill: '#0b1220',
          backgroundStroke: strokeColor,
          backgroundLineWidth: 1,
          fill: strokeColor,
          fontSize: 9,
          fontWeight: 600,
          padding: [2, 5],
        });
      } else if (isHub) {
        badges.push({
          text: `${deg}`,
          placement: 'top-right',
          backgroundFill: strokeColor,
          fill: '#060b16',
          fontSize: 9,
          fontWeight: 800,
          padding: [1, 5],
        });
      }

      const style: Record<string, any> = {
        x: initX,
        y: initY,
        size: dynamicSize,
        fill: innerFill,
        stroke: strokeColor,
        opacity: 1,
        iconOpacity: 1,
        lineWidth: isHub ? 2.5 : n.is_noise ? 2 : 1.8,
        lineDash: n.is_noise ? [4, 3] : undefined,
        halo: isHub,
        haloStroke: strokeColor,
        haloLineWidth: isHub ? 5 : 0,
        haloStrokeOpacity: isHub ? 0.11 : 0,
        shadowColor: strokeColor,
        shadowBlur: isHub ? 10 : 0,
        labelText: formatSmartLabel(n),
        labelFill: isHub ? '#f8fafc' : isLeafSvc ? '#94a3b8' : '#cbd5e1',
        labelOpacity: 1,
        labelFontSize: isHub ? 12 : isLeafSvc ? 10 : 11,
        labelFontWeight: isHub ? 600 : 500,
        labelPlacement: 'bottom',
        labelOffsetY: 8,
        labelBackground: true,
        labelBackgroundFill: 'rgba(6, 11, 22, 0.88)',
        labelBackgroundStroke: isHub ? 'rgba(56, 189, 248, 0.28)' : 'transparent',
        labelBackgroundLineWidth: isHub ? 1 : 0,
        labelBackgroundRadius: 5,
        labelPadding: [2, 7],
        badges,
      };

      if (iconDataUrl) {
        style.iconSrc = iconDataUrl;
        style.iconWidth = 22;
        style.iconHeight = 22;
        style.iconRadius = 4;
      } else {
        style.iconText = meta.short;
        style.iconFill = strokeColor;
        style.iconFontSize = isHub ? 12 : isLeafSvc ? 9 : 10;
        style.iconFontWeight = 800;
      }

      return {
        id: n.id,
        data: { nodeType: n.node_type, value: n.value, isNoise: n.is_noise },
        style,
      };
    });

    // Add visual cluster capsules for folded leaf services
    clusters.forEach((c, cIdx) => {
      const idx = displayNodes.length + cIdx;
      const angle = (2 * Math.PI * idx) / totalCount;
      const radius = 220 + cIdx * 40;
      g6Nodes.push({
        id: c.id,
        data: { isCluster: true, ownerId: c.ownerId, count: c.count },
        style: {
          x: Math.cos(angle) * radius,
          y: Math.sin(angle) * radius,
          size: 36,
          fill: '#1e1b4b',
          stroke: '#818cf8',
          lineWidth: 2,
          lineDash: [4, 2],
          opacity: 1,
          iconOpacity: 1,
          halo: true,
          haloStroke: '#818cf8',
          haloLineWidth: 8,
          haloStrokeOpacity: 0.14,
          shadowColor: '#818cf8',
          shadowBlur: 12,
          iconText: `+${c.count}`,
          iconFill: '#c7d2fe',
          iconFontSize: 12,
          iconFontWeight: 800,
          labelText: c.portPreview ? `${c.count} 个端口 (${c.portPreview})` : `${c.count} 个端口服务`,
          labelFill: '#a5b4fc',
          labelOpacity: 1,
          labelFontSize: 10,
          labelFontWeight: 600,
          labelPlacement: 'bottom',
          labelOffsetY: 8,
          labelBackground: true,
          labelBackgroundFill: 'rgba(30, 27, 75, 0.9)',
          labelBackgroundStroke: 'rgba(129, 140, 248, 0.4)',
          labelBackgroundLineWidth: 1,
          labelBackgroundRadius: 5,
          labelPadding: [2, 7],
        },
      });
    });

    const g6Edges: any[] = displayEdges.map((e) => {
      const palette = EDGE_PALETTE[e.edge_type] || { stroke: 'rgba(100, 116, 139, 0.4)' };
      return {
        id: e.id,
        source: e.source_id,
        target: e.target_id,
        style: {
          stroke: palette.stroke,
          lineWidth: e.edge_type === 'EXPOSES' ? 1.2 : 1.7,
          lineDash: palette.dash,
          opacity: 1,
          shadowBlur: 0,
          shadowColor: 'transparent',
          endArrow: true,
          endArrowSize: 5,
          endArrowFill: palette.stroke,
          labelText: e.label || '',
          labelFill: '#94a3b8',
          labelOpacity: showEdgeLabels ? 0.9 : 0,
          labelFontSize: 10,
          labelBackground: showEdgeLabels,
          labelBackgroundFill: 'rgba(6, 11, 22, 0.82)',
          labelBackgroundRadius: 3,
          labelPadding: [1, 4],
        },
      };
    });

    clusters.forEach((c) => {
      g6Edges.push({
        id: `edge_${c.id}`,
        source: c.ownerId,
        target: c.id,
        style: {
          stroke: 'rgba(129, 140, 248, 0.5)',
          lineWidth: 1.8,
          lineDash: [4, 3],
          opacity: 1,
          shadowBlur: 0,
          shadowColor: 'transparent',
          endArrow: true,
          endArrowSize: 5,
          endArrowFill: '#818cf8',
          labelText: '点击展开',
          labelFill: '#a5b4fc',
          labelOpacity: showEdgeLabels ? 0.85 : 0,
          labelFontSize: 10,
          labelBackground: showEdgeLabels,
          labelBackgroundFill: 'rgba(6, 11, 22, 0.82)',
          labelBackgroundRadius: 3,
          labelPadding: [1, 4],
        },
      });
    });

    return { nodes: g6Nodes, edges: g6Edges };
  }, [displayNodes, displayEdges, clusters, degreeMap, showEdgeLabels]);

  // Step 3: Pure visual state spotlight (selection, shortest path, search, or hover 1-hop neighborhood)
  const syncVisualStates = () => {
    const graph = graphRef.current;
    if (!graph || !readyRef.current) return;

    const q = searchQuery.trim().toLowerCase();
    const pathNodeSet = new Set(activePath?.found ? activePath.node_ids : []);
    const pathEdgeSet = new Set(activePath?.found ? activePath.edge_ids : []);
    const hasPath = pathNodeSet.size > 0;

    // Determine hover 1-hop spotlight when no path or search is active
    const spotlightId = !hasPath && !q && hoverFocus ? hoveredId : null;
    const spotlightAdj = spotlightId ? adjacencyRef.current.get(spotlightId) : null;

    const stateMap: Record<string, string[]> = {};
    const allNodeIds = [...displayNodes.map((n) => n.id), ...clusters.map((c) => c.id)];

    for (const id of allNodeIds) {
      const n = nodeMapRef.current.get(id);
      const states: string[] = [];
      if (id === selectedNodeId) states.push('selected');

      if (hasPath) {
        states.push(pathNodeSet.has(id) ? 'path' : 'dimmed');
      } else if (q.length > 0) {
        const isMatch =
          !!n &&
          (n.label.toLowerCase().includes(q) ||
            n.value.toLowerCase().includes(q) ||
            n.tags.some((t) => t.toLowerCase().includes(q)));
        states.push(isMatch ? 'search' : 'dimmed');
      } else if (spotlightId) {
        if (id === spotlightId || spotlightAdj?.neighbors.has(id)) {
          states.push('focus');
        } else {
          states.push('dimmed');
        }
      } else if (newcomerIds.has(id)) {
        states.push('newcomer');
      }
      stateMap[id] = states;
    }

    const allEdgeIds = [...displayEdges.map((e) => e.id), ...clusters.map((c) => `edge_${c.id}`)];
    for (const eid of allEdgeIds) {
      const states: string[] = [];
      if (hasPath) {
        states.push(pathEdgeSet.has(eid) ? 'path' : 'dimmed');
      } else if (spotlightId) {
        states.push(spotlightAdj?.edges.has(eid) ? 'focus' : 'dimmed');
      }
      stateMap[eid] = states;
    }

    try {
      graph.setElementState(stateMap, false);
      graph.draw();
    } catch {
      // ignore mid-transition draw
    }
  };

  // Initialize AntV G6 v5 instance once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const graph = new Graph({
      container: el,
      width: el.clientWidth || 800,
      height: el.clientHeight || 600,
      padding: [72, 72, 72, 72],
      animation: false,
      behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
      node: {
        type: 'circle',
        state: {
          selected: {
            lineWidth: 2.5,
            stroke: '#f4f4f5',
            shadowColor: 'rgba(255, 255, 255, 0.35)',
            shadowBlur: 12,
            halo: true,
            haloStroke: '#ffffff',
            haloLineWidth: 5,
            haloStrokeOpacity: 0.14,
          },
          newcomer: {
            lineWidth: 2.4,
            halo: true,
            haloLineWidth: 6,
            haloStrokeOpacity: 0.15,
            shadowBlur: 12,
            labelFill: '#ffffff',
          },
          focus: {
            lineWidth: 2.5,
            shadowBlur: 12,
            labelFill: '#ffffff',
            labelOpacity: 1,
            opacity: 1,
          },
          path: {
            lineWidth: 2.8,
            stroke: '#f4f4f5',
            shadowColor: 'rgba(255, 255, 255, 0.3)',
            shadowBlur: 12,
            halo: true,
            haloStroke: '#e4e4e7',
            haloLineWidth: 5,
            haloStrokeOpacity: 0.14,
            opacity: 1,
            labelOpacity: 1,
          },
          search: {
            lineWidth: 2.8,
            stroke: '#fbbf24',
            shadowColor: 'rgba(251, 191, 36, 0.35)',
            shadowBlur: 12,
            opacity: 1,
            labelOpacity: 1,
          },
          dimmed: {
            opacity: 0.16,
            iconOpacity: 0.16,
            labelOpacity: 0.14,
            haloStrokeOpacity: 0,
          },
        },
      },
      edge: {
        type: 'quadratic',
        state: {
          focus: {
            stroke: '#38bdf8',
            lineWidth: 2.4,
            endArrowFill: '#38bdf8',
            opacity: 1,
            labelOpacity: 1,
            labelFill: '#e0f2fe',
            labelBackground: true,
            labelBackgroundFill: 'rgba(6, 11, 22, 0.92)',
            shadowColor: '#38bdf8',
            shadowBlur: 10,
          },
          path: {
            stroke: '#22d3ee',
            lineWidth: 3.2,
            endArrowFill: '#22d3ee',
            opacity: 1,
            labelOpacity: 1,
            labelFill: '#67e8f9',
            labelBackground: true,
            labelBackgroundFill: 'rgba(6, 11, 22, 0.92)',
            shadowColor: '#22d3ee',
            shadowBlur: 14,
          },
          dimmed: {
            opacity: 0.08,
            labelOpacity: 0,
          },
        },
      },
      layout: buildLayoutConfig(layoutType, 20),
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

      // Clicking a folded service cluster expands all leaf ports for that owner IP/Domain
      const cluster = clusterMapRef.current.get(targetId);
      if (cluster) {
        setExpandedClusterOwners((prev) => {
          const next = new Set(prev);
          next.add(cluster.ownerId);
          return next;
        });
        notify('info', `已展开 ${cluster.ownerLabel} 下的 ${cluster.count} 个端口服务`);
        return;
      }

      const origEvent = evt?.originalEvent as MouseEvent | undefined;
      if (origEvent?.shiftKey) {
        handleNodePathClick(targetId);
      } else {
        setSelectedNodeId(targetId);
      }
    });

    graph.on(NodeEvent.POINTER_ENTER, (evt: any) => {
      const targetId = evt?.target?.id;
      if (targetId) setHoveredId(targetId);
    });

    graph.on(NodeEvent.POINTER_LEAVE, () => {
      setHoveredId(null);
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
      setHoveredId(null);
      const st = useGraphStore.getState();
      if (st.activePath || st.pathSourceId) st.clearPath();
      if (st.selectedNodeId) st.setSelectedNodeId(null);
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHoveredId(null);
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

  // Re-render full layout on workspace/layout switch; keep existing nodes 100% stationary on incremental additions!
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    let cancelled = false;

    const layoutKey = `${layoutType}:${layoutTrigger}`;
    const isSameSession =
      readyRef.current &&
      lastWorkspaceRef.current === activeWorkspaceId &&
      lastLayoutRef.current === layoutKey &&
      prevNodeIdsRef.current.size > 0 &&
      structureData.nodes.length > 0;

    lastWorkspaceRef.current = activeWorkspaceId;
    lastLayoutRef.current = layoutKey;

    const currentIds = new Set<string>(structureData.nodes.map((n: any) => n.id));
    const currentEdgeIds = new Set<string>(structureData.edges.map((e: any) => e.id));

    if (isSameSession) {
      // --- INCREMENTAL MODE: Existing nodes NEVER move! Only newly added nodes glide out from their parent ---
      const runIncremental = async () => {
        // 1. Refresh current positions of all existing nodes (in case user dragged any)
        prevNodeIdsRef.current.forEach((id) => {
          try {
            const pt = graph.getElementPosition(id);
            if (Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
              posCacheRef.current.set(id, [pt[0], pt[1]]);
            }
          } catch {
            // ignore
          }
        });

        const removedNodeIds = Array.from(prevNodeIdsRef.current).filter((id) => !currentIds.has(id));
        const removedEdgeIds = Array.from(prevEdgeIdsRef.current).filter((id) => !currentEdgeIds.has(id));
        const addedRawNodes = structureData.nodes.filter((n: any) => !prevNodeIdsRef.current.has(n.id));
        const addedRawEdges = structureData.edges.filter((e: any) => !prevEdgeIdsRef.current.has(e.id));
        const keptNodes = structureData.nodes.filter((n: any) => prevNodeIdsRef.current.has(n.id));

        // Compute graph centroid so new nodes expand naturally outward
        const occupied: Array<[number, number]> = [];
        let sumX = 0;
        let sumY = 0;
        posCacheRef.current.forEach((pos, id) => {
          if (currentIds.has(id)) {
            occupied.push(pos);
            sumX += pos[0];
            sumY += pos[1];
          }
        });
        const centroid: [number, number] =
          occupied.length > 0 ? [sumX / occupied.length, sumY / occupied.length] : [0, 0];

        // Find parent anchor for each newly added node
        const parentMap = new Map<string, [number, number]>();
        for (const e of structureData.edges) {
          const sPos = posCacheRef.current.get(e.source);
          const tPos = posCacheRef.current.get(e.target);
          if (sPos && !prevNodeIdsRef.current.has(e.target) && !parentMap.has(e.target)) {
            parentMap.set(e.target, sPos);
          } else if (tPos && !prevNodeIdsRef.current.has(e.source) && !parentMap.has(e.source)) {
            parentMap.set(e.source, tPos);
          }
        }

        const spawnNodes: any[] = [];
        const targetPositions: Record<string, [number, number]> = {};
        const siblingCounter = new Map<string, number>();

        // Compute visible canvas bounds in world coordinates so new nodes stay cleanly inside the current viewport without any viewport jump
        let visibleBounds: { minX: number; maxX: number; minY: number; maxY: number } | undefined;
        if (containerRef.current) {
          try {
            const cw = containerRef.current.clientWidth;
            const ch = containerRef.current.clientHeight;
            const topLeft = graph.getCanvasByViewport([72, 72] as any);
            const bottomRight = graph.getCanvasByViewport([cw - 72, ch - 84] as any);
            if (Array.isArray(topLeft) && Array.isArray(bottomRight)) {
              visibleBounds = {
                minX: Math.min(topLeft[0], bottomRight[0]),
                maxX: Math.max(topLeft[0], bottomRight[0]),
                minY: Math.min(topLeft[1], bottomRight[1]),
                maxY: Math.max(topLeft[1], bottomRight[1]),
              };
            }
          } catch {
            // fallback to unconstrained placement
          }
        }

        addedRawNodes.forEach((n: any, idx: number) => {
          const anchor = parentMap.get(n.id) || centroid;
          const anchorKey = `${Math.round(anchor[0])},${Math.round(anchor[1])}`;
          const slot = siblingCounter.get(anchorKey) || 0;
          siblingCounter.set(anchorKey, slot + 1);

          const dx = anchor[0] - centroid[0];
          const dy = anchor[1] - centroid[1];
          const outwardAngle =
            Math.hypot(dx, dy) > 10 ? Math.atan2(dy, dx) : (idx * 2 * Math.PI) / Math.max(addedRawNodes.length, 1);

          const target = findFreeSpot(anchor, occupied, outwardAngle, slot, visibleBounds, 102);
          occupied.push(target);
          posCacheRef.current.set(n.id, target);
          targetPositions[n.id] = target;

          // Start gently at the parent anchor with soft fade-in, then smoothly glide to target via RAF
          spawnNodes.push({
            ...n,
            style: {
              ...n.style,
              x: anchor[0],
              y: anchor[1],
              opacity: 0.1,
              iconOpacity: 0.1,
              labelOpacity: 0,
            },
          });
        });

        try {
          if (animRafRef.current) {
            cancelAnimationFrame(animRafRef.current);
            animRafRef.current = null;
          }

          if (removedEdgeIds.length > 0 || removedNodeIds.length > 0) {
            graph.removeData({
              edges: removedEdgeIds,
              nodes: removedNodeIds,
            });
            removedNodeIds.forEach((id) => posCacheRef.current.delete(id));
          }

          // Update styling/badges/sizes of existing nodes WITHOUT changing their x/y coordinates
          if (keptNodes.length > 0) {
            graph.updateNodeData(
              keptNodes.map((n: any) => {
                const { x: _x, y: _y, ...restStyle } = n.style || {};
                return { id: n.id, data: n.data, style: restStyle };
              })
            );
          }

          if (spawnNodes.length > 0 || addedRawEdges.length > 0) {
            graph.addData({
              nodes: spawnNodes,
              edges: addedRawEdges,
            });
          }

          await graph.draw();
          if (cancelled) return;

          // Custom 60fps RAF ease-out glide + subtle scale & fade-in ONLY for newly added nodes
          const animItems = spawnNodes.map((n: any) => ({
            id: n.id as string,
            fromX: n.style.x as number,
            fromY: n.style.y as number,
            toX: targetPositions[n.id][0],
            toY: targetPositions[n.id][1],
            targetSize: (n.style.size as number) || 36,
          }));

          if (animItems.length > 0) {
            await new Promise<void>((resolve) => {
              const duration = 380;
              const startTime = performance.now();

              const tick = (now: number) => {
                if (cancelled || !graphRef.current) {
                  animRafRef.current = null;
                  resolve();
                  return;
                }
                const rawT = Math.min(1, (now - startTime) / duration);
                const eased = 1 - Math.pow(1 - rawT, 3);
                const alpha = 0.15 + 0.85 * eased;
                const scaleFactor = 0.78 + 0.22 * eased;

                try {
                  graph.updateNodeData(
                    animItems.map((it) => ({
                      id: it.id,
                      style: {
                        x: it.fromX + (it.toX - it.fromX) * eased,
                        y: it.fromY + (it.toY - it.fromY) * eased,
                        size: Math.round(it.targetSize * scaleFactor),
                        opacity: alpha,
                        iconOpacity: alpha,
                        labelOpacity: rawT > 0.35 ? Math.min(1, (rawT - 0.35) / 0.65) : 0,
                      },
                    }))
                  );
                  graph.draw();
                } catch {
                  animRafRef.current = null;
                  resolve();
                  return;
                }

                if (rawT < 1) {
                  animRafRef.current = requestAnimationFrame(tick);
                } else {
                  animRafRef.current = null;
                  resolve();
                }
              };

              animRafRef.current = requestAnimationFrame(tick);
            });
          }

          if (cancelled) return;
          prevNodeIdsRef.current = currentIds;
          prevEdgeIdsRef.current = currentEdgeIds;

          if (addedRawNodes.length > 0) {
            const addedSet = new Set<string>(addedRawNodes.map((n: any) => n.id));
            if (newcomerTimerRef.current) window.clearTimeout(newcomerTimerRef.current);
            setNewcomerIds(addedSet);
            newcomerTimerRef.current = window.setTimeout(() => {
              setNewcomerIds(new Set());
            }, 1300);
          }

          syncVisualStates();
        } catch {
          // ignore superseded update
        }
      };

      runIncremental();
      return () => {
        cancelled = true;
        if (animRafRef.current) {
          cancelAnimationFrame(animRafRef.current);
          animRafRef.current = null;
        }
      };
    }

    // --- FULL LAYOUT MODE: Initial load, workspace switch, or explicit relayout ---
    readyRef.current = false;
    posCacheRef.current.clear();
    prevNodeIdsRef.current.clear();
    prevEdgeIdsRef.current.clear();

    const runFull = async () => {
      try {
        graph.stopLayout();
      } catch {
        // ignore
      }
      graph.setLayout(buildLayoutConfig(layoutType, structureData.nodes.length, false));
      graph.setData(structureData as any);
      try {
        await graph.render();
        if (cancelled) return;
        readyRef.current = true;
        prevNodeIdsRef.current = currentIds;
        prevEdgeIdsRef.current = currentEdgeIds;

        currentIds.forEach((id) => {
          try {
            const pt = graph.getElementPosition(id);
            if (Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
              posCacheRef.current.set(id, [pt[0], pt[1]]);
            }
          } catch {
            // ignore
          }
        });

        if (structureData.nodes.length > 0) {
          // Reserve comfortable breathing room around small starter graphs so subsequent steps grow inside viewport with zero jumps
          if (structureData.nodes.length <= 8) {
            await graph.zoomTo(0.82, false);
            await graph.fitCenter(false);
          } else {
            await graph.fitView({ when: 'always', direction: 'both' }, false);
          }
        }
        syncVisualStates();
      } catch {
        // ignore superseded render
      }
    };

    runFull();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structureData, layoutType, layoutTrigger]);

  // Apply pure visual state spotlight without re-running layout
  useEffect(() => {
    syncVisualStates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNodeId, activePath, searchQuery, hoveredId, hoverFocus, newcomerIds, displayNodes, displayEdges, clusters]);

  // Focus specific node when clicked from sidebar top hubs
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph || !focusNodeId || !readyRef.current) return;
    try {
      graph.focusElement(focusNodeId, true);
    } catch {
      // ignore
    }
  }, [focusNodeId]);

  const handleZoomIn = () => graphRef.current?.zoomBy(1.2, false);
  const handleZoomOut = () => graphRef.current?.zoomBy(0.82, false);
  const handleFitView = () => graphRef.current?.fitView({ when: 'always', direction: 'both' }, false);

  const totalFoldedCount = clusters.reduce((sum, c) => sum + c.count, 0);

  return (
    <div
      className="relative flex-1 h-full graph-dot-grid overflow-hidden select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Empty canvas guidance */}
      {displayNodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6 z-10">
          <div className="w-12 h-12 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-4">
            <GitBranch className="w-5 h-5 text-zinc-400" />
          </div>
          <h3 className="text-sm font-semibold text-zinc-100 mb-1.5">画布暂无可见实体</h3>
          <p className="text-xs text-zinc-500 max-w-sm leading-relaxed mb-5">
            输入目标发起自动多跳溯源，或直接播放内置的 6 阶段实时演示案例，直观体验完整拓线过程。
          </p>
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => openAutoPivotModal(null)}
              className="h-8 px-3.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs flex items-center gap-1.5 transition"
            >
              <Workflow className="w-3.5 h-3.5" />
              <span>开始自动溯源</span>
            </button>
            <button
              onClick={startLiveDemoPlayback}
              className="h-8 px-3.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.1] text-zinc-100 font-medium text-xs flex items-center gap-1.5 transition"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>启用演示案例</span>
            </button>
            <button
              onClick={() => setSeedModalOpen(true)}
              className="h-8 px-3 rounded-lg hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-200 text-xs flex items-center gap-1 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>手动添加种子</span>
            </button>
          </div>
        </div>
      )}

      {/* Folded Leaf Services Hint Chip */}
      {totalFoldedCount > 0 && !activePath && !pathSourceId && (
        <div className="absolute top-3 left-3 z-20 bg-[#121216]/90 border border-white/[0.09] rounded-lg px-3 py-1.5 text-[11px] text-zinc-300 backdrop-blur flex items-center gap-2 shadow-lg">
          <span>
            已折叠 <strong className="font-mono text-zinc-100">{totalFoldedCount}</strong> 个孤立端口为{' '}
            <strong className="font-mono text-zinc-100">{clusters.length}</strong> 个聚合簇（点击虚线节点可展开）
          </span>
          {expandedClusterOwners.size > 0 && (
            <button
              onClick={() => setExpandedClusterOwners(new Set())}
              className="text-zinc-100 underline underline-offset-2 shrink-0"
            >
              全部收起
            </button>
          )}
        </div>
      )}

      {/* Active Path Banner */}
      {(pathSourceId || activePath) && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-2xl bg-[#121216]/95 border border-white/[0.14] rounded-lg px-3.5 py-2 shadow-2xl backdrop-blur flex items-center gap-3">
          <Route className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <div className="text-xs text-zinc-200 truncate">
            {activePath ? activePath.summary : '已选定寻路起点，请按住 Shift 点击另一个节点查找最短关联路径…'}
          </div>
          <button
            onClick={clearPath}
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.08] shrink-0"
            title="清除路径高亮 (Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Bottom Floating Canvas Controls */}
      <div className="absolute bottom-4 left-4 z-20 flex items-center gap-0.5 bg-[#121216]/90 border border-white/[0.09] rounded-lg p-1 backdrop-blur shadow-xl">
        <button
          onClick={handleZoomIn}
          className="h-7 w-7 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] flex items-center justify-center transition"
          title="放大画布"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleZoomOut}
          className="h-7 w-7 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] flex items-center justify-center transition"
          title="缩小画布"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleFitView}
          className="h-7 w-7 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] flex items-center justify-center transition"
          title="自适应全图"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-white/[0.08] mx-1" />
        <button
          onClick={triggerRelayout}
          className="h-7 w-7 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] flex items-center justify-center transition"
          title="重新布局"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => notify('info', '悬停节点聚光灯聚焦 1 跳邻域；右键节点拓线；Shift+点击双节点寻路；点击空白或按 Esc 恢复。')}
          className="h-7 px-2 rounded-md text-[11px] text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] flex items-center gap-1.5 transition"
        >
          <Crosshair className="w-3 h-3" />
          <span>右键拓线 · Shift 寻路</span>
        </button>
      </div>
    </div>
  );
};
