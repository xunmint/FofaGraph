import type {
  AppSettings,
  AuditLog,
  FofaAccountInfo,
  GraphNode,
  GraphStateResponse,
  NodeType,
  PathFindResponse,
  PivotExecuteResponse,
  PivotOption,
  PivotPreviewResponse,
  Workspace,
} from '../types/graph';
import {
  IS_STATIC_DEMO,
  createFullStaticDemoWorkspace,
  createStaticWorkspace,
  deleteStaticNode,
  deleteStaticWorkspace,
  executeStaticPivot,
  exportStaticText,
  findStaticPath,
  getStaticAuditLogs,
  getStaticGraph,
  getStaticNodePivots,
  listStaticWorkspaces,
  previewStaticPivot,
  staticDemoAccount,
  staticSettings,
  updateStaticNode,
} from './staticDemo';

export { IS_STATIC_DEMO };

const TOKEN_STORAGE_KEY = 'fofagraph_auth_token';
let unauthorizedHandler: (() => void) | null = null;

export function getAuthToken(): string {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage restrictions
  }
}

export function getAuthHeaders(): Record<string, string> {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function registerUnauthorizedHandler(cb: () => void): void {
  unauthorizedHandler = cb;
}

export interface AuthUser {
  id: string;
  username: string;
  role: string;
  created_at: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
      ...(init?.headers || {}),
    },
    ...init,
  });

  if (resp.status === 401 && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/setup')) {
    setAuthToken(null);
    unauthorizedHandler?.();
  }

  if (!resp.ok) {
    let detail = `请求失败 (${resp.status})`;
    try {
      const data = await resp.json();
      if (data?.detail) detail = String(data.detail);
    } catch {
      const txt = await resp.text();
      if (txt) detail = txt.slice(0, 200);
    }
    throw new Error(detail);
  }
  return resp.json() as Promise<T>;
}

const DEMO_USER: AuthUser = {
  id: 'u_demo',
  username: 'demo',
  role: 'demo',
  created_at: new Date().toISOString(),
};

let demoSignedOut = false;

export const api = {
  // Auth
  getAuthStatus: async () => {
    if (IS_STATIC_DEMO) return { initialized: true, version: '0.4.0' };
    return request<{ initialized: boolean; version: string }>('/api/auth/status');
  },
  authSetup: async (username: string, password: string) => {
    if (IS_STATIC_DEMO) {
      demoSignedOut = false;
      return { token: 'demo-token', expires_at: '', user: { ...DEMO_USER, username: username || 'demo' } };
    }
    return request<{ token: string; expires_at: string; user: AuthUser }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },
  authLogin: async (username: string, password: string) => {
    if (IS_STATIC_DEMO) {
      demoSignedOut = false;
      return { token: 'demo-token', expires_at: '', user: { ...DEMO_USER, username: username || 'demo' } };
    }
    return request<{ token: string; expires_at: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },
  authLogout: async () => {
    if (IS_STATIC_DEMO) {
      demoSignedOut = true;
      return { logged_out: true };
    }
    return request<{ logged_out: boolean }>('/api/auth/logout', { method: 'POST' });
  },
  authMe: async () => {
    if (IS_STATIC_DEMO) {
      if (demoSignedOut) throw new Error('请登录');
      return DEMO_USER;
    }
    return request<AuthUser>('/api/auth/me');
  },
  authChangePassword: async (current_password: string, new_password: string) => {
    if (IS_STATIC_DEMO) {
      return { token: 'demo-token', expires_at: '', user: DEMO_USER };
    }
    return request<{ token: string; expires_at: string; user: AuthUser }>('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ current_password, new_password }),
    });
  },

  // Settings & FOFA Account
  getSettings: async () => {
    if (IS_STATIC_DEMO) return staticSettings;
    return request<AppSettings>('/api/settings');
  },
  updateSettings: async (payload: Partial<{ fofa_api_base: string; fofa_api_key: string; cache_ttl_hours: number; default_fetch_size: number }>) => {
    if (IS_STATIC_DEMO) return staticSettings;
    return request<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
  },
  getFofaAccount: async () => {
    if (IS_STATIC_DEMO) return { connected: true, account: staticDemoAccount };
    return request<{ connected: boolean; account: FofaAccountInfo }>('/api/fofa/account');
  },

  // Audit & Cache
  listAuditLogs: async (limit = 100) => {
    if (IS_STATIC_DEMO) return getStaticAuditLogs();
    return request<AuditLog[]>(`/api/audit?limit=${limit}`);
  },
  getCacheStats: async () => {
    if (IS_STATIC_DEMO) return { total_entries: 3, valid_entries: 3 };
    return request<{ total_entries: number; valid_entries: number }>('/api/cache/stats');
  },
  clearCache: async () => {
    if (IS_STATIC_DEMO) return { cleared: 0 };
    return request<{ cleared: number }>('/api/cache', { method: 'DELETE' });
  },

  // Workspaces
  listWorkspaces: async () => {
    if (IS_STATIC_DEMO) return listStaticWorkspaces();
    return request<Workspace[]>('/api/workspaces');
  },
  createWorkspace: async (name: string, description = '') => {
    if (IS_STATIC_DEMO) return createStaticWorkspace(name, description);
    return request<Workspace>('/api/workspaces', { method: 'POST', body: JSON.stringify({ name, description }) });
  },
  createDemoWorkspace: async () => {
    if (IS_STATIC_DEMO) return createFullStaticDemoWorkspace();
    return request<Workspace>('/api/workspaces/demo', { method: 'POST' });
  },
  deleteWorkspace: async (id: string) => {
    if (IS_STATIC_DEMO) {
      deleteStaticWorkspace(id);
      return { deleted: true };
    }
    return request<{ deleted: boolean }>(`/api/workspaces/${id}`, { method: 'DELETE' });
  },

  // Graph
  getGraph: async (workspaceId: string) => {
    if (IS_STATIC_DEMO) return getStaticGraph(workspaceId);
    return request<GraphStateResponse>(`/api/workspaces/${workspaceId}/graph`);
  },
  clearGraph: async (workspaceId: string) => {
    if (IS_STATIC_DEMO) return { cleared: true };
    return request<{ cleared: boolean }>(`/api/workspaces/${workspaceId}/graph`, { method: 'DELETE' });
  },
  getNodePivots: async (workspaceId: string, nodeId: string) => {
    if (IS_STATIC_DEMO) return getStaticNodePivots(workspaceId, nodeId);
    return request<PivotOption[]>(`/api/workspaces/${workspaceId}/nodes/${nodeId}/pivots`);
  },
  updateNode: async (
    workspaceId: string,
    nodeId: string,
    payload: Partial<{
      label: string;
      tags: string[];
      note: string;
      color: string | null;
      collapsed: boolean;
      is_noise: boolean;
      noise_reason: string;
    }>
  ) => {
    if (IS_STATIC_DEMO) return updateStaticNode(workspaceId, nodeId, payload);
    return request<GraphNode>(`/api/workspaces/${workspaceId}/nodes/${nodeId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  deleteNode: async (workspaceId: string, nodeId: string) => {
    if (IS_STATIC_DEMO) {
      deleteStaticNode(workspaceId, nodeId);
      return { deleted: true };
    }
    return request<{ deleted: boolean }>(`/api/workspaces/${workspaceId}/nodes/${nodeId}`, { method: 'DELETE' });
  },
  savePositions: async (workspaceId: string, positions: Array<{ id: string; x: number; y: number }>) => {
    if (IS_STATIC_DEMO) return { updated: positions.length };
    return request<{ updated: number }>(`/api/workspaces/${workspaceId}/positions`, {
      method: 'PUT',
      body: JSON.stringify({ positions }),
    });
  },

  // Seeding
  seedEntity: async (
    workspaceId: string,
    payload: { input_value: string; node_type?: NodeType | null; auto_expand?: boolean; size?: number; exclude_honeypot?: boolean }
  ) => {
    if (IS_STATIC_DEMO) {
      throw new Error('在线演示站仅支持离线仿真案例，本地部署并配置 FOFA API Key 后即可实时查询任意目标。');
    }
    return request<{ seed_node: GraphNode; pivot_result: PivotExecuteResponse | null }>(
      `/api/workspaces/${workspaceId}/seed/entity`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },
  seedQuery: async (
    workspaceId: string,
    payload: { query: string; size?: number; full?: boolean; exclude_honeypot?: boolean; use_next?: boolean }
  ) => {
    if (IS_STATIC_DEMO) {
      throw new Error('在线演示站仅支持离线仿真案例，本地部署并配置 FOFA API Key 后即可实时执行 FOFA 语法。');
    }
    return request<PivotExecuteResponse>(`/api/workspaces/${workspaceId}/seed/query`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  seedProbe: async (workspaceId: string, url: string) => {
    if (IS_STATIC_DEMO) {
      throw new Error('在线演示站已禁用主动外网探针，请使用本地或 Docker 部署体验完整探针能力。');
    }
    return request<{
      url: string;
      resolved_ip: string;
      title: string;
      icon_hash: string;
      added_nodes: GraphNode[];
      added_edges: any[];
      warnings: string[];
    }>(`/api/workspaces/${workspaceId}/seed/probe`, {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
  },

  // Pivoting
  previewPivot: async (
    workspaceId: string,
    payload: {
      node_id: string;
      action: string;
      exclude_honeypot?: boolean;
      status_200_only?: boolean;
      country?: string;
      extra_filter?: string;
      full?: boolean;
    }
  ) => {
    if (IS_STATIC_DEMO) return previewStaticPivot(workspaceId, payload.node_id, payload.action);
    return request<PivotPreviewResponse>(`/api/workspaces/${workspaceId}/pivot/preview`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  executePivot: async (
    workspaceId: string,
    payload: {
      node_id: string;
      action: string;
      size?: number;
      exclude_honeypot?: boolean;
      status_200_only?: boolean;
      country?: string;
      extra_filter?: string;
      full?: boolean;
      use_next?: boolean;
      force_refresh?: boolean;
    }
  ) => {
    if (IS_STATIC_DEMO) return executeStaticPivot(workspaceId, payload.node_id, payload.action);
    return request<PivotExecuteResponse>(`/api/workspaces/${workspaceId}/pivot/execute`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Analysis & Exports
  findPath: async (workspaceId: string, source_id: string, target_id: string, ignore_noise = false) => {
    if (IS_STATIC_DEMO) return findStaticPath(workspaceId, source_id, target_id, ignore_noise);
    return request<PathFindResponse>(`/api/workspaces/${workspaceId}/path`, {
      method: 'POST',
      body: JSON.stringify({ source_id, target_id, ignore_noise }),
    });
  },
  getExportText: async (workspaceId: string, fmt: 'json' | 'graphml' | 'md') => {
    if (IS_STATIC_DEMO) return exportStaticText(workspaceId, fmt);
    const resp = await fetch(`/api/workspaces/${workspaceId}/export/${fmt}`, {
      credentials: 'include',
      headers: getAuthHeaders(),
    });
    if (resp.status === 401) {
      setAuthToken(null);
      unauthorizedHandler?.();
      throw new Error('登录已失效，请重新登录');
    }
    if (!resp.ok) throw new Error(`导出失败 (${resp.status})`);
    return resp.text();
  },
};
