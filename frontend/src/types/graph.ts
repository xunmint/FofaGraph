export type NodeType =
  | 'IP'
  | 'Domain'
  | 'Service'
  | 'Cert'
  | 'Icon'
  | 'JARM'
  | 'ICP'
  | 'ASN'
  | 'FID';

export type LayoutType = 'force' | 'dagre' | 'radial' | 'concentric';

export interface Workspace {
  id: string;
  name: string;
  description: string;
  node_count: number;
  edge_count: number;
  created_at: string;
  updated_at: string;
}

export interface GraphNode {
  id: string;
  workspace_id: string;
  node_type: NodeType;
  value: string;
  label: string;
  properties: Record<string, any>;
  tags: string[];
  note: string;
  color: string | null;
  is_noise: boolean;
  noise_reason: string;
  collapsed: boolean;
  x: number | null;
  y: number | null;
  source_query: string;
  created_at: string;
  updated_at: string;
}

export interface GraphEdge {
  id: string;
  workspace_id: string;
  source_id: string;
  target_id: string;
  edge_type: string;
  label: string;
  properties: Record<string, any>;
  created_at: string;
}

export interface GraphStats {
  total_nodes: number;
  total_edges: number;
  noise_nodes: number;
  connected_components: number;
  type_counts: Record<string, number>;
  top_hubs: Array<{
    id: string;
    label: string;
    node_type: NodeType;
    degree: number;
    is_noise: boolean;
  }>;
}

export interface GraphStateResponse {
  workspace: Workspace;
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: GraphStats;
}

export interface PivotOption {
  action: string;
  title: string;
  description: string;
  query: string;
  endpoint: 'search' | 'host';
}

export interface PivotPreviewResponse {
  node_id: string;
  action: string;
  query: string;
  endpoint: string;
  estimated_total: number;
  risk_level: 'safe' | 'warning' | 'danger';
  risk_message: string;
  noise_warning: string;
  top_countries: Array<{ name: string; count: number }>;
  top_ports: Array<{ name: string; count: number }>;
  top_titles: Array<{ name: string; count: number }>;
  top_servers: Array<{ name: string; count: number }>;
  cached: boolean;
}

export interface PivotExecuteResponse {
  query: string;
  endpoint: string;
  fetched_records: number;
  total_available: number;
  added_nodes: GraphNode[];
  added_edges: GraphEdge[];
  cached: boolean;
  warnings: string[];
}

export interface PathFindResponse {
  found: boolean;
  node_ids: string[];
  edge_ids: string[];
  hop_count: number;
  summary: string;
}

export interface AppSettings {
  fofa_api_base: string;
  fofa_api_key_configured: boolean;
  fofa_api_key_masked: string;
  cache_ttl_hours: number;
  default_fetch_size: number;
}

export interface FofaAccountInfo {
  email?: string;
  username?: string;
  fcoin?: number;
  fofa_point?: number;
  isvip?: boolean;
  vip_level?: number;
  remain_api_query?: number;
  remain_api_data?: number;
  [key: string]: any;
}

export interface AuditLog {
  id: number;
  workspace_id: string;
  endpoint: string;
  query_text: string;
  result_count: number;
  cached: boolean;
  duration_ms: number;
  error_msg: string;
  created_at: string;
}

export interface EntityMeta {
  type: NodeType;
  label: string;
  short: string;
  fill: string;
  stroke: string;
  badgeBg: string;
  size: number;
}

export const ENTITY_META: Record<NodeType, EntityMeta> = {
  IP: {
    type: 'IP',
    label: 'IP 主机',
    short: 'IP',
    fill: '#0284c7',
    stroke: '#38bdf8',
    badgeBg: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    size: 40,
  },
  Domain: {
    type: 'Domain',
    label: '域名',
    short: 'DOM',
    fill: '#059669',
    stroke: '#34d399',
    badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    size: 40,
  },
  Service: {
    type: 'Service',
    label: 'Web/端口服务',
    short: 'SVC',
    fill: '#4f46e5',
    stroke: '#818cf8',
    badgeBg: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    size: 34,
  },
  Cert: {
    type: 'Cert',
    label: 'TLS 证书',
    short: 'CRT',
    fill: '#d97706',
    stroke: '#fbbf24',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    size: 38,
  },
  Icon: {
    type: 'Icon',
    label: 'Favicon 图标',
    short: 'ICO',
    fill: '#db2777',
    stroke: '#f472b6',
    badgeBg: 'bg-pink-500/20 text-pink-300 border-pink-500/40',
    size: 42,
  },
  JARM: {
    type: 'JARM',
    label: 'JARM 指纹',
    short: 'JRM',
    fill: '#7c3aed',
    stroke: '#a78bfa',
    badgeBg: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
    size: 36,
  },
  ICP: {
    type: 'ICP',
    label: 'ICP 备案',
    short: 'ICP',
    fill: '#0d9488',
    stroke: '#2dd4bf',
    badgeBg: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    size: 38,
  },
  ASN: {
    type: 'ASN',
    label: 'ASN 组织',
    short: 'ASN',
    fill: '#475569',
    stroke: '#94a3b8',
    badgeBg: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
    size: 36,
  },
  FID: {
    type: 'FID',
    label: 'FOFA FID',
    short: 'FID',
    fill: '#ea580c',
    stroke: '#fb923c',
    badgeBg: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    size: 34,
  },
};

export const ALL_NODE_TYPES: NodeType[] = [
  'Domain',
  'IP',
  'Service',
  'Cert',
  'Icon',
  'JARM',
  'ICP',
  'ASN',
  'FID',
];
