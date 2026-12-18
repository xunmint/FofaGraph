import { create } from 'zustand';
import { api } from '../api/client';
import {
  ALL_NODE_TYPES,
  type AppSettings,
  type FofaAccountInfo,
  type GraphEdge,
  type GraphNode,
  type GraphStats,
  type LayoutType,
  type NodeType,
  type PathFindResponse,
  type PivotOption,
  type Workspace,
} from '../types/graph';

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

export interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  node: GraphNode | null;
  options: PivotOption[];
  loading: boolean;
}

export interface PivotModalState {
  open: boolean;
  node: GraphNode | null;
  option: PivotOption | null;
}

interface GraphStore {
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  activeWorkspace: Workspace | null;
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: GraphStats | null;
  loadingGraph: boolean;

  // Filters & visual state
  visibleTypes: Record<NodeType, boolean>;
  hideNoise: boolean;
  collapseLeafServices: boolean;
  showEdgeLabels: boolean;
  hoverFocus: boolean;
  searchQuery: string;
  layoutType: LayoutType;
  layoutTrigger: number;

  // Selection & path finding
  selectedNodeId: string | null;
  pathSourceId: string | null;
  pathTargetId: string | null;
  activePath: PathFindResponse | null;
  focusNodeId: string | null;

  // Overlays & modals
  contextMenu: ContextMenuState;
  pivotModal: PivotModalState;
  autoPivotOpen: boolean;
  autoPivotOpenNonce: number;
  autoPivotStartNode: GraphNode | null;
  demoPlaybackTrigger: number;
  seedModalOpen: boolean;
  settingsModalOpen: boolean;
  exportModalOpen: boolean;
  auditModalOpen: boolean;

  // Settings & Account
  settings: AppSettings | null;
  account: FofaAccountInfo | null;
  accountError: string;

  // Canvas PNG exporter hook registered by GraphCanvas
  exportCanvasPng: (() => Promise<string | null>) | null;

  // Toasts
  toasts: ToastItem[];

  // Actions
  notify: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;
  initApp: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  refreshWorkspaces: () => Promise<Workspace[]>;
  selectWorkspace: (id: string) => Promise<void>;
  createWorkspace: (name: string, description?: string) => Promise<void>;
  loadDemoWorkspace: () => Promise<void>;
  startLiveDemoPlayback: () => void;
  applyPathResult: (sourceId: string, targetId: string, result: PathFindResponse) => void;
  deleteWorkspace: (id: string) => Promise<void>;
  reloadGraph: () => Promise<void>;

  toggleNodeType: (type: NodeType) => void;
  setAllNodeTypes: (visible: boolean) => void;
  setHideNoise: (hide: boolean) => void;
  setCollapseLeafServices: (collapse: boolean) => void;
  setShowEdgeLabels: (show: boolean) => void;
  setHoverFocus: (enabled: boolean) => void;
  setSearchQuery: (q: string) => void;
  setLayoutType: (layout: LayoutType) => void;
  triggerRelayout: () => void;

  setSelectedNodeId: (id: string | null) => void;
  focusNode: (id: string) => void;
  handleNodePathClick: (nodeId: string) => Promise<void>;
  clearPath: () => void;

  openContextMenu: (x: number, y: number, node: GraphNode) => Promise<void>;
  closeContextMenu: () => void;
  openPivotModal: (node: GraphNode, option: PivotOption) => void;
  closePivotModal: () => void;
  openAutoPivotModal: (startNode?: GraphNode | null) => void;
  closeAutoPivotModal: () => void;

  setSeedModalOpen: (open: boolean) => void;
  setSettingsModalOpen: (open: boolean) => void;
  setExportModalOpen: (open: boolean) => void;
  setAuditModalOpen: (open: boolean) => void;
  registerCanvasExporter: (fn: (() => Promise<string | null>) | null) => void;

  updateNodeLocalAndRemote: (nodeId: string, patch: Record<string, any>) => Promise<void>;
  deleteNodeRemote: (nodeId: string) => Promise<void>;
}

const initialVisibleTypes = ALL_NODE_TYPES.reduce(
  (acc, t) => {
    acc[t] = true;
    return acc;
  },
  {} as Record<NodeType, boolean>
);

export const useGraphStore = create<GraphStore>((set, get) => ({
  workspaces: [],
  activeWorkspaceId: null,
  activeWorkspace: null,
  nodes: [],
  edges: [],
  stats: null,
  loadingGraph: false,

  visibleTypes: initialVisibleTypes,
  hideNoise: false,
  collapseLeafServices: true,
  showEdgeLabels: false,
  hoverFocus: true,
  searchQuery: '',
  layoutType: 'force',
  layoutTrigger: 0,

  selectedNodeId: null,
  pathSourceId: null,
  pathTargetId: null,
  activePath: null,
  focusNodeId: null,

  contextMenu: { visible: false, x: 0, y: 0, node: null, options: [], loading: false },
  pivotModal: { open: false, node: null, option: null },
  autoPivotOpen: false,
  autoPivotOpenNonce: 0,
  autoPivotStartNode: null,
  demoPlaybackTrigger: 0,
  seedModalOpen: false,
  settingsModalOpen: false,
  exportModalOpen: false,
  auditModalOpen: false,

  settings: null,
  account: null,
  accountError: '',
  exportCanvasPng: null,
  toasts: [],

  notify: (type, message) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, type, message }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4500);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  initApp: async () => {
    await get().refreshSettings();
    const list = await get().refreshWorkspaces();
    if (list.length > 0) {
      await get().selectWorkspace(list[0].id);
    } else {
      // Automatically create a demo workspace on first launch so the canvas is alive immediately
      await get().loadDemoWorkspace();
    }
    if (get().settings?.fofa_api_key_configured) {
      get().refreshAccount();
    }
  },

  refreshSettings: async () => {
    try {
      const cfg = await api.getSettings();
      set({ settings: cfg });
    } catch {
      // ignore initial settings error
    }
  },

  refreshAccount: async () => {
    try {
      const res = await api.getFofaAccount();
      set({ account: res.account, accountError: '' });
    } catch (err: any) {
      set({ account: null, accountError: err?.message || '无法连接 FOFA 账号接口' });
    }
  },

  refreshWorkspaces: async () => {
    try {
      const list = await api.listWorkspaces();
      set({ workspaces: list });
      return list;
    } catch (err: any) {
      get().notify('error', err?.message || '加载工作空间失败');
      return [];
    }
  },

  selectWorkspace: async (id) => {
    set({
      activeWorkspaceId: id,
      loadingGraph: true,
      selectedNodeId: null,
      pathSourceId: null,
      pathTargetId: null,
      activePath: null,
      contextMenu: { visible: false, x: 0, y: 0, node: null, options: [], loading: false },
    });
    try {
      const data = await api.getGraph(id);
      set({
        activeWorkspace: data.workspace,
        nodes: data.nodes,
        edges: data.edges,
        stats: data.stats,
        loadingGraph: false,
      });
    } catch (err: any) {
      set({ loadingGraph: false });
      get().notify('error', err?.message || '加载图谱数据失败');
    }
  },

  createWorkspace: async (name, description = '') => {
    try {
      const ws = await api.createWorkspace(name, description);
      await get().refreshWorkspaces();
      await get().selectWorkspace(ws.id);
      get().notify('success', `已创建项目「${ws.name}」`);
    } catch (err: any) {
      get().notify('error', err?.message || '创建项目失败');
    }
  },

  loadDemoWorkspace: async () => {
    try {
      const ws = await api.createDemoWorkspace();
      await get().refreshWorkspaces();
      await get().selectWorkspace(ws.id);
      get().notify('success', '已加载离线仿真溯源案例（无需 FOFA API Key 即可体验完整图谱交互）');
    } catch (err: any) {
      get().notify('error', err?.message || '加载演示案例失败');
    }
  },

  startLiveDemoPlayback: () => set((s) => ({ demoPlaybackTrigger: s.demoPlaybackTrigger + 1 })),

  applyPathResult: (sourceId, targetId, result) =>
    set({
      pathSourceId: sourceId,
      pathTargetId: targetId,
      activePath: result,
    }),

  deleteWorkspace: async (id) => {
    try {
      await api.deleteWorkspace(id);
      const list = await get().refreshWorkspaces();
      if (get().activeWorkspaceId === id) {
        if (list.length > 0) {
          await get().selectWorkspace(list[0].id);
        } else {
          set({ activeWorkspaceId: null, activeWorkspace: null, nodes: [], edges: [], stats: null });
        }
      }
      get().notify('info', '已删除工作空间');
    } catch (err: any) {
      get().notify('error', err?.message || '删除工作空间失败');
    }
  },

  reloadGraph: async () => {
    const id = get().activeWorkspaceId;
    if (!id) return;
    try {
      const data = await api.getGraph(id);
      set({
        activeWorkspace: data.workspace,
        nodes: data.nodes,
        edges: data.edges,
        stats: data.stats,
      });
      await get().refreshWorkspaces();
    } catch (err: any) {
      get().notify('error', err?.message || '刷新图谱失败');
    }
  },

  toggleNodeType: (type) =>
    set((s) => ({
      visibleTypes: { ...s.visibleTypes, [type]: !s.visibleTypes[type] },
    })),

  setAllNodeTypes: (visible) =>
    set({
      visibleTypes: ALL_NODE_TYPES.reduce(
        (acc, t) => {
          acc[t] = visible;
          return acc;
        },
        {} as Record<NodeType, boolean>
      ),
    }),

  setHideNoise: (hideNoise) => set({ hideNoise }),
  setCollapseLeafServices: (collapseLeafServices) => set({ collapseLeafServices }),
  setShowEdgeLabels: (showEdgeLabels) => set({ showEdgeLabels }),
  setHoverFocus: (hoverFocus) => set({ hoverFocus }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setLayoutType: (layoutType) => set((s) => ({ layoutType, layoutTrigger: s.layoutTrigger + 1 })),
  triggerRelayout: () => set((s) => ({ layoutTrigger: s.layoutTrigger + 1 })),

  setSelectedNodeId: (selectedNodeId) => set({ selectedNodeId }),
  focusNode: (focusNodeId) => set({ focusNodeId, selectedNodeId: focusNodeId }),

  handleNodePathClick: async (nodeId) => {
    const { pathSourceId, activeWorkspaceId, hideNoise, notify } = get();
    if (!activeWorkspaceId) return;
    if (!pathSourceId || pathSourceId === nodeId) {
      set({ pathSourceId: nodeId, pathTargetId: null, activePath: null });
      notify('info', '已选中寻路起点，请按住 Shift 点击另一个目标节点以查找最短关联路径');
      return;
    }
    set({ pathTargetId: nodeId });
    try {
      const res = await api.findPath(activeWorkspaceId, pathSourceId, nodeId, hideNoise);
      set({ activePath: res });
      notify(res.found ? 'success' : 'warning', res.summary);
    } catch (err: any) {
      notify('error', err?.message || '路径查找失败');
    }
  },

  clearPath: () => set({ pathSourceId: null, pathTargetId: null, activePath: null }),

  openContextMenu: async (x, y, node) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;
    set({
      selectedNodeId: node.id,
      contextMenu: { visible: true, x, y, node, options: [], loading: true },
    });
    try {
      const options = await api.getNodePivots(wsId, node.id);
      set((s) => ({
        contextMenu: { ...s.contextMenu, options, loading: false },
      }));
    } catch (err: any) {
      set((s) => ({ contextMenu: { ...s.contextMenu, loading: false } }));
      get().notify('error', err?.message || '获取拓线维度失败');
    }
  },

  closeContextMenu: () =>
    set((s) => ({
      contextMenu: { ...s.contextMenu, visible: false },
    })),

  openPivotModal: (node, option) =>
    set({
      pivotModal: { open: true, node, option },
      contextMenu: { visible: false, x: 0, y: 0, node: null, options: [], loading: false },
    }),

  closePivotModal: () => set({ pivotModal: { open: false, node: null, option: null } }),

  openAutoPivotModal: (startNode = null) =>
    set((s) => ({
      autoPivotOpen: true,
      autoPivotOpenNonce: s.autoPivotOpenNonce + 1,
      autoPivotStartNode: startNode,
      contextMenu: { visible: false, x: 0, y: 0, node: null, options: [], loading: false },
    })),

  closeAutoPivotModal: () => set({ autoPivotOpen: false, autoPivotStartNode: null }),

  setSeedModalOpen: (seedModalOpen) => set({ seedModalOpen }),
  setSettingsModalOpen: (settingsModalOpen) => set({ settingsModalOpen }),
  setExportModalOpen: (exportModalOpen) => set({ exportModalOpen }),
  setAuditModalOpen: (auditModalOpen) => set({ auditModalOpen }),
  registerCanvasExporter: (fn) => set({ exportCanvasPng: fn }),

  updateNodeLocalAndRemote: async (nodeId, patch) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;
    try {
      const updated = await api.updateNode(wsId, nodeId, patch);
      set((s) => ({
        nodes: s.nodes.map((n) => (n.id === nodeId ? updated : n)),
      }));
      get().notify('success', '节点信息已更新');
    } catch (err: any) {
      get().notify('error', err?.message || '更新节点失败');
    }
  },

  deleteNodeRemote: async (nodeId) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;
    try {
      await api.deleteNode(wsId, nodeId);
      set((s) => ({
        selectedNodeId: s.selectedNodeId === nodeId ? null : s.selectedNodeId,
      }));
      await get().reloadGraph();
      get().notify('info', '已从画布移除该节点');
    } catch (err: any) {
      get().notify('error', err?.message || '删除节点失败');
    }
  },
}));
