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

export const api = {
  // Auth
  getAuthStatus: () => request<{ initialized: boolean; version: string }>('/api/auth/status'),
  authSetup: (username: string, password: string) =>
    request<{ token: string; expires_at: string; user: AuthUser }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  authLogin: (username: string, password: string) =>
    request<{ token: string; expires_at: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  authLogout: () => request<{ logged_out: boolean }>('/api/auth/logout', { method: 'POST' }),
  authMe: () => request<AuthUser>('/api/auth/me'),
  authChangePassword: (current_password: string, new_password: string) =>
    request<{ token: string; expires_at: string; user: AuthUser }>('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ current_password, new_password }),
    }),

  // Settings & FOFA Account
  getSettings: () => request<AppSettings>('/api/settings'),
  updateSettings: (payload: Partial<{ fofa_api_base: string; fofa_api_key: string; cache_ttl_hours: number; default_fetch_size: number }>) =>
    request<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  getFofaAccount: () => request<{ connected: boolean; account: FofaAccountInfo }>('/api/fofa/account'),

  // Audit & Cache
  listAuditLogs: (limit = 100) => request<AuditLog[]>(`/api/audit?limit=${limit}`),
  getCacheStats: () => request<{ total_entries: number; valid_entries: number }>('/api/cache/stats'),
  clearCache: () => request<{ cleared: number }>('/api/cache', { method: 'DELETE' }),

  // Workspaces
  listWorkspaces: () => request<Workspace[]>('/api/workspaces'),
  createWorkspace: (name: string, description = '') =>
    request<Workspace>('/api/workspaces', { method: 'POST', body: JSON.stringify({ name, description }) }),
  createDemoWorkspace: () => request<Workspace>('/api/workspaces/demo', { method: 'POST' }),
  deleteWorkspace: (id: string) => request<{ deleted: boolean }>(`/api/workspaces/${id}`, { method: 'DELETE' }),

  // Graph
  getGraph: (workspaceId: string) => request<GraphStateResponse>(`/api/workspaces/${workspaceId}/graph`),
  clearGraph: (workspaceId: string) => request<{ cleared: boolean }>(`/api/workspaces/${workspaceId}/graph`, { method: 'DELETE' }),
  getNodePivots: (workspaceId: string, nodeId: string) =>
    request<PivotOption[]>(`/api/workspaces/${workspaceId}/nodes/${nodeId}/pivots`),
  updateNode: (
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
  ) =>
    request<GraphNode>(`/api/workspaces/${workspaceId}/nodes/${nodeId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteNode: (workspaceId: string, nodeId: string) =>
    request<{ deleted: boolean }>(`/api/workspaces/${workspaceId}/nodes/${nodeId}`, { method: 'DELETE' }),
  savePositions: (workspaceId: string, positions: Array<{ id: string; x: number; y: number }>) =>
    request<{ updated: number }>(`/api/workspaces/${workspaceId}/positions`, {
      method: 'PUT',
      body: JSON.stringify({ positions }),
    }),

  // Seeding
  seedEntity: (
    workspaceId: string,
    payload: { input_value: string; node_type?: NodeType | null; auto_expand?: boolean; size?: number; exclude_honeypot?: boolean }
  ) =>
    request<{ seed_node: GraphNode; pivot_result: PivotExecuteResponse | null }>(
      `/api/workspaces/${workspaceId}/seed/entity`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  seedQuery: (
    workspaceId: string,
    payload: { query: string; size?: number; full?: boolean; exclude_honeypot?: boolean; use_next?: boolean }
  ) =>
    request<PivotExecuteResponse>(`/api/workspaces/${workspaceId}/seed/query`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  seedProbe: (workspaceId: string, url: string) =>
    request<{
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
    }),

  // Pivoting
  previewPivot: (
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
  ) =>
    request<PivotPreviewResponse>(`/api/workspaces/${workspaceId}/pivot/preview`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  executePivot: (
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
  ) =>
    request<PivotExecuteResponse>(`/api/workspaces/${workspaceId}/pivot/execute`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Analysis & Exports
  findPath: (workspaceId: string, source_id: string, target_id: string, ignore_noise = false) =>
    request<PathFindResponse>(`/api/workspaces/${workspaceId}/path`, {
      method: 'POST',
      body: JSON.stringify({ source_id, target_id, ignore_noise }),
    }),
  getExportText: async (workspaceId: string, fmt: 'json' | 'graphml' | 'md') => {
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
