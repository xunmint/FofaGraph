import type {
  AppSettings,
  AuditLog,
  FofaAccountInfo,
  GraphEdge,
  GraphNode,
  GraphStateResponse,
  GraphStats,
  NodeType,
  PathFindResponse,
  PivotExecuteResponse,
  PivotOption,
  PivotPreviewResponse,
  Workspace,
} from '../types/graph';

export const IS_STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === 'true';

function svgDataUrl(bg: string, fg: string, letter: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${bg}"/><text x="32" y="42" font-family="Inter,Arial,sans-serif" font-size="30" font-weight="700" text-anchor="middle" fill="${fg}">${letter}</text></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

interface DemoNodeSeed {
  key: string;
  node_type: NodeType;
  value: string;
  label: string;
  properties?: Record<string, any>;
  tags?: string[];
  note?: string;
  is_noise?: boolean;
  noise_reason?: string;
  source_query?: string;
}

interface DemoEdgeSeed {
  sourceKey: string;
  targetKey: string;
  edge_type: string;
  label: string;
}

export interface StaticDemoStage {
  stage: number;
  title: string;
  running_msg: string;
  done_msg: string;
  query: string;
  pre_logs: Array<{ status: 'skipped' | 'info'; message: string }>;
  nodes: DemoNodeSeed[];
  edges: DemoEdgeSeed[];
}

export function buildStaticDemoStages(): StaticDemoStage[] {
  const iconSso = svgDataUrl('#0284c7', '#ffffff', 'A');
  const iconAdmin = svgDataUrl('#e11d48', '#ffffff', 'M');

  return [
    {
      stage: 1,
      title: 'URL 主动指纹探针起手',
      running_msg: '[阶段 1/6 · 主动探针] 正在访问 sso-portal.aurora-pay-demo.net，提取 DNS、Favicon 哈希与前端特征…',
      done_msg: '[阶段 1/6 · 探针完成] 解析到 Cloudflare 边缘 IP (104.21.48.192)，成功提取独有 Favicon 哈希 -1482930174',
      query: 'probe:https://sso-portal.aurora-pay-demo.net',
      pre_logs: [],
      nodes: [
        {
          key: 'd_seed',
          node_type: 'Domain',
          value: 'sso-portal.aurora-pay-demo.net',
          label: 'sso-portal.aurora-pay-demo.net',
          properties: { category: 'Suspected Phishing SSO' },
          tags: ['初始线索'],
          note: '从告警中提取的可疑仿冒登录域名，前端套用 Cloudflare 隐藏源站。',
          source_query: 'probe:https://sso-portal.aurora-pay-demo.net',
        },
        {
          key: 'ip_cdn',
          node_type: 'IP',
          value: '104.21.48.192',
          label: '104.21.48.192',
          properties: { country: 'United States', asn: 'AS13335', org: 'Cloudflare, Inc.' },
          tags: ['CDN边缘'],
          note: 'Cloudflare 共享代理节点，已自动标记为噪音。',
          is_noise: true,
          noise_reason: '共享 CDN/WAF 节点 (Cloudflare CDN/WAF)',
          source_query: 'probe:https://sso-portal.aurora-pay-demo.net',
        },
        {
          key: 'asn_cf',
          node_type: 'ASN',
          value: 'AS13335',
          label: 'AS13335 Cloudflare',
          properties: { asn: 'AS13335', org: 'Cloudflare, Inc.' },
          is_noise: true,
          noise_reason: '大型云/CDN 自治系统 (Cloudflare CDN/WAF)',
          source_query: 'probe:https://sso-portal.aurora-pay-demo.net',
        },
        {
          key: 'svc_seed',
          node_type: 'Service',
          value: 'https://sso-portal.aurora-pay-demo.net',
          label: 'https://sso-portal.aurora-pay-demo.net · Aurora SSO',
          properties: { ip: '104.21.48.192', port: '443', protocol: 'https', title: 'Aurora SSO Login', server: 'cloudflare', status_code: '200' },
          tags: ['仿冒入口'],
          source_query: 'probe:https://sso-portal.aurora-pay-demo.net',
        },
        {
          key: 'icon_sso',
          node_type: 'Icon',
          value: '-1482930174',
          label: 'Icon -1482930174',
          properties: { icon_hash: '-1482930174', icon_data_url: iconSso },
          tags: ['穿透枢轴'],
          note: '定制登录页 Favicon 哈希，可绕过 CDN 直接全网反查真实源站。',
          source_query: 'probe:https://sso-portal.aurora-pay-demo.net',
        },
      ],
      edges: [
        { sourceKey: 'd_seed', targetKey: 'ip_cdn', edge_type: 'RESOLVES_TO', label: '解析至' },
        { sourceKey: 'ip_cdn', targetKey: 'asn_cf', edge_type: 'BELONGS_TO_ASN', label: '所属ASN' },
        { sourceKey: 'ip_cdn', targetKey: 'svc_seed', edge_type: 'EXPOSES', label: ':443' },
        { sourceKey: 'svc_seed', targetKey: 'icon_sso', edge_type: 'HAS_ICON', label: 'Favicon' },
      ],
    },
    {
      stage: 2,
      title: '绕过 CDN：按 Favicon 哈希定位真实源站',
      running_msg: '[阶段 2/6 · 第 1 跳] 预估 [Icon] -1482930174 命中 4 条，正在展开真实源站…',
      done_msg: '[阶段 2/6 · 第 1 跳] 穿透 CDN 成功！定位新加坡真实源站 45.142.212.68:8443，捕获内部 TLS 证书与 FOFA FID',
      query: 'icon_hash="-1482930174" && is_honeypot=false',
      pre_logs: [
        { status: 'skipped', message: '跳过噪音节点 [IP] 104.21.48.192（共享 CDN/WAF 节点）' },
        { status: 'skipped', message: '跳过噪音节点 [ASN] AS13335（大型云/CDN 自治系统）' },
      ],
      nodes: [
        {
          key: 'ip_origin1',
          node_type: 'IP',
          value: '45.142.212.68',
          label: '45.142.212.68',
          properties: { country: 'Singapore', city: 'Singapore', asn: 'AS209854', org: 'Stark Industries Solutions Ltd' },
          tags: ['真实源站'],
          note: '未套 CDN 直接暴露在 8443 端口的真实源站服务器。',
          source_query: 'icon_hash="-1482930174" && is_honeypot=false',
        },
        {
          key: 'svc_origin1',
          node_type: 'Service',
          value: 'https://45.142.212.68:8443',
          label: 'https://45.142.212.68:8443 · Aurora SSO',
          properties: { ip: '45.142.212.68', port: '8443', protocol: 'https', title: 'Aurora SSO Login', server: 'openresty', status_code: '200', country: 'Singapore' },
          tags: ['源站入口'],
          source_query: 'icon_hash="-1482930174" && is_honeypot=false',
        },
        {
          key: 'cert_aurora',
          node_type: 'Cert',
          value: '891402385910283746192',
          label: '*.aurora-ops-internal.demo',
          properties: { subject_cn: '*.aurora-ops-internal.demo', subject_org: 'Aurora FinOps Group', issuer_org: 'ZeroSSL', serial_number: '891402385910283746192' },
          tags: ['同源证书'],
          note: '源站 8443 端口返回内部泛域名证书，暴露组织名 Aurora FinOps Group。',
          source_query: 'icon_hash="-1482930174" && is_honeypot=false',
        },
        {
          key: 'fid_panel',
          node_type: 'FID',
          value: 'qP7sL9xK2vR4mN8w',
          label: 'FID qP7sL9xK2vR4…',
          properties: { fid: 'qP7sL9xK2vR4mN8w' },
          tags: ['聚合指纹'],
          source_query: 'icon_hash="-1482930174" && is_honeypot=false',
        },
        {
          key: 'asn_infra',
          node_type: 'ASN',
          value: 'AS209854',
          label: 'AS209854 Stark Industries',
          properties: { asn: 'AS209854', org: 'Stark Industries Solutions Ltd' },
          tags: ['核心机房ASN'],
          source_query: 'icon_hash="-1482930174" && is_honeypot=false',
        },
      ],
      edges: [
        { sourceKey: 'ip_origin1', targetKey: 'svc_origin1', edge_type: 'EXPOSES', label: ':8443' },
        { sourceKey: 'svc_origin1', targetKey: 'icon_sso', edge_type: 'HAS_ICON', label: '相同图标' },
        { sourceKey: 'svc_origin1', targetKey: 'cert_aurora', edge_type: 'USES_CERT', label: '使用证书' },
        { sourceKey: 'svc_origin1', targetKey: 'fid_panel', edge_type: 'MATCHES_FID', label: '匹配FID' },
        { sourceKey: 'ip_origin1', targetKey: 'asn_infra', edge_type: 'BELONGS_TO_ASN', label: '所属ASN' },
      ],
    },
    {
      stage: 3,
      title: '源站主机画像 (/v1/host) 发现隐藏后台',
      running_msg: '[阶段 3/6 · 第 2 跳] 调用 /v1/host/45.142.212.68 拉取源站全量开放端口与组件栈…',
      done_msg: '[阶段 3/6 · 第 2 跳] 源站开放 6 个端口，发现 9090 运营管理控制台及定制 Go JARM 指纹（孤立端口已自动折叠）',
      query: 'host:45.142.212.68',
      pre_logs: [],
      nodes: [
        {
          key: 'svc_admin1',
          node_type: 'Service',
          value: 'https://45.142.212.68:9090',
          label: 'https://45.142.212.68:9090 · Ops Console v2',
          properties: { ip: '45.142.212.68', port: '9090', protocol: 'https', title: 'Ops Console v2', server: 'Go-http-server', status_code: '200' },
          tags: ['高危后台'],
          note: '源站 9090 端口暴露的运营管理控制台。',
          source_query: 'host:45.142.212.68',
        },
        {
          key: 'icon_admin',
          node_type: 'Icon',
          value: '629481023',
          label: 'Icon 629481023',
          properties: { icon_hash: '629481023', icon_data_url: iconAdmin },
          source_query: 'host:45.142.212.68',
        },
        {
          key: 'jarm_ops',
          node_type: 'JARM',
          value: '2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261',
          label: 'JARM 2ad2ad0002ad…',
          properties: { jarm: '2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261' },
          tags: ['定制TLS栈'],
          note: '9090 后台使用的定制 Go TLS 指纹，适合跨地域关联同款控制端。',
          source_query: 'host:45.142.212.68',
        },
        { key: 'svc_o1_ssh', node_type: 'Service', value: 'ssh://45.142.212.68:22', label: 'ssh://45.142.212.68:22', properties: { ip: '45.142.212.68', port: '22', protocol: 'ssh', products: ['OpenSSH'] }, source_query: 'host:45.142.212.68' },
        { key: 'svc_o1_redis', node_type: 'Service', value: 'redis://45.142.212.68:6379', label: 'redis://45.142.212.68:6379', properties: { ip: '45.142.212.68', port: '6379', protocol: 'redis', products: ['Redis'] }, source_query: 'host:45.142.212.68' },
        { key: 'svc_o1_prom', node_type: 'Service', value: 'http://45.142.212.68:9100', label: 'http://45.142.212.68:9100', properties: { ip: '45.142.212.68', port: '9100', protocol: 'http', title: 'Node Exporter' }, source_query: 'host:45.142.212.68' },
        { key: 'svc_o1_grpc', node_type: 'Service', value: 'tcp://45.142.212.68:50051', label: 'tcp://45.142.212.68:50051', properties: { ip: '45.142.212.68', port: '50051', protocol: 'grpc' }, source_query: 'host:45.142.212.68' },
      ],
      edges: [
        { sourceKey: 'ip_origin1', targetKey: 'svc_admin1', edge_type: 'EXPOSES', label: ':9090' },
        { sourceKey: 'svc_admin1', targetKey: 'icon_admin', edge_type: 'HAS_ICON', label: '后台图标' },
        { sourceKey: 'svc_admin1', targetKey: 'jarm_ops', edge_type: 'HAS_JARM', label: 'TLS指纹' },
        { sourceKey: 'ip_origin1', targetKey: 'svc_o1_ssh', edge_type: 'EXPOSES', label: ':22' },
        { sourceKey: 'ip_origin1', targetKey: 'svc_o1_redis', edge_type: 'EXPOSES', label: ':6379' },
        { sourceKey: 'ip_origin1', targetKey: 'svc_o1_prom', edge_type: 'EXPOSES', label: ':9100' },
        { sourceKey: 'ip_origin1', targetKey: 'svc_o1_grpc', edge_type: 'EXPOSES', label: ':50051' },
      ],
    },
    {
      stage: 4,
      title: '按证书组织与备案维度横向拓线',
      running_msg: '[阶段 4/6 · 第 2 跳] 预估 cert.subject.org="Aurora FinOps Group" 命中 14 条，正在展开同源集群…',
      done_msg: '[阶段 4/6 · 第 2 跳] 挖出同 C 段 API 网关 45.142.212.91、两个同批次仿冒域名及关联备案资产',
      query: 'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
      pre_logs: [
        { status: 'skipped', message: '超出上限跳过：[ASN] AS209854 命中 48,920 条，超过设定上限 500，已自动跳过' },
      ],
      nodes: [
        {
          key: 'ip_origin2',
          node_type: 'IP',
          value: '45.142.212.91',
          label: '45.142.212.91',
          properties: { country: 'Singapore', city: 'Singapore', asn: 'AS209854', org: 'Stark Industries Solutions Ltd' },
          tags: ['同C段集群'],
          note: '与主源站位于同一 /24 网段的后端 API 网关。',
          source_query: 'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
        },
        {
          key: 'svc_origin2',
          node_type: 'Service',
          value: 'https://45.142.212.91:443',
          label: 'https://45.142.212.91:443 · Aurora API Gateway',
          properties: { ip: '45.142.212.91', port: '443', protocol: 'https', title: 'Aurora API Gateway', server: 'openresty', status_code: '200' },
          source_query: 'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
        },
        {
          key: 'd_sister1',
          node_type: 'Domain',
          value: 'pay-verify.aurora-client-demo.org',
          label: 'pay-verify.aurora-client-demo.org',
          tags: ['同批仿冒域'],
          note: '与初始钓鱼站共享同一套后端证书与 FID 指纹的关联域名。',
          source_query: 'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
        },
        {
          key: 'd_sister2',
          node_type: 'Domain',
          value: 'auth-gw.aurora-client-demo.org',
          label: 'auth-gw.aurora-client-demo.org',
          properties: { icp: '沪ICP备2026000001号-2' },
          tags: ['影子接口域'],
          source_query: 'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
        },
        {
          key: 'icp_demo',
          node_type: 'ICP',
          value: '沪ICP备2026000001号-2',
          label: '沪ICP备2026000001号-2',
          properties: { icp: '沪ICP备2026000001号-2' },
          tags: ['疑似套牌备案'],
          source_query: 'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
        },
        { key: 'svc_o2_80', node_type: 'Service', value: 'http://45.142.212.91:80', label: 'http://45.142.212.91:80', properties: { ip: '45.142.212.91', port: '80', protocol: 'http' }, source_query: 'cert.subject.org="Aurora FinOps Group"' },
        { key: 'svc_o2_8080', node_type: 'Service', value: 'http://45.142.212.91:8080', label: 'http://45.142.212.91:8080', properties: { ip: '45.142.212.91', port: '8080', protocol: 'http', title: 'Swagger UI' }, source_query: 'cert.subject.org="Aurora FinOps Group"' },
        { key: 'svc_o2_22', node_type: 'Service', value: 'ssh://45.142.212.91:22', label: 'ssh://45.142.212.91:22', properties: { ip: '45.142.212.91', port: '22', protocol: 'ssh' }, source_query: 'cert.subject.org="Aurora FinOps Group"' },
      ],
      edges: [
        { sourceKey: 'ip_origin2', targetKey: 'svc_origin2', edge_type: 'EXPOSES', label: ':443' },
        { sourceKey: 'svc_origin2', targetKey: 'cert_aurora', edge_type: 'USES_CERT', label: '相同证书' },
        { sourceKey: 'svc_origin2', targetKey: 'fid_panel', edge_type: 'MATCHES_FID', label: '匹配FID' },
        { sourceKey: 'ip_origin2', targetKey: 'asn_infra', edge_type: 'BELONGS_TO_ASN', label: '所属ASN' },
        { sourceKey: 'ip_origin1', targetKey: 'ip_origin2', edge_type: 'SAME_SUBNET', label: '同C段' },
        { sourceKey: 'd_sister1', targetKey: 'ip_origin2', edge_type: 'RESOLVES_TO', label: '解析至' },
        { sourceKey: 'd_sister2', targetKey: 'ip_origin2', edge_type: 'RESOLVES_TO', label: '解析至' },
        { sourceKey: 'd_sister2', targetKey: 'icp_demo', edge_type: 'REGISTERED_BY', label: '备案归属' },
        { sourceKey: 'ip_origin2', targetKey: 'svc_o2_80', edge_type: 'EXPOSES', label: ':80' },
        { sourceKey: 'ip_origin2', targetKey: 'svc_o2_8080', edge_type: 'EXPOSES', label: ':8080' },
        { sourceKey: 'ip_origin2', targetKey: 'svc_o2_22', edge_type: 'EXPOSES', label: ':22' },
      ],
    },
    {
      stage: 5,
      title: '跨洲际追踪：按 JARM 定位备用控制端',
      running_msg: '[阶段 5/6 · 第 3 跳] 预估 [JARM] 2ad2ad0002ad… 命中 9 条，正在跨地域追踪同源控制节点…',
      done_msg: '[阶段 5/6 · 第 3 跳] 发现德国法兰克福备用控制节点 185.220.101.44 与香港中转节点 103.149.248.19，全部收敛于 AS209854！',
      query: 'jarm="2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"',
      pre_logs: [],
      nodes: [
        {
          key: 'ip_origin3',
          node_type: 'IP',
          value: '185.220.101.44',
          label: '185.220.101.44',
          properties: { country: 'Germany', city: 'Frankfurt', asn: 'AS209854', org: 'Stark Industries Solutions Ltd' },
          tags: ['欧洲备用控制端'],
          note: '虽然物理位于法兰克福，但共享同一套定制 JARM、后台图标及 ASN。',
          source_query: 'jarm="2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"',
        },
        {
          key: 'svc_admin2',
          node_type: 'Service',
          value: 'https://185.220.101.44:9090',
          label: 'https://185.220.101.44:9090 · Ops Console Backup',
          properties: { ip: '185.220.101.44', port: '9090', protocol: 'https', title: 'Ops Console Backup', server: 'Go-http-server', status_code: '200', country: 'Germany' },
          tags: ['备用控制台'],
          source_query: 'jarm="2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"',
        },
        {
          key: 'ip_relay_hk',
          node_type: 'IP',
          value: '103.149.248.19',
          label: '103.149.248.19',
          properties: { country: 'Hong Kong', city: 'Hong Kong', asn: 'AS209854', org: 'Stark Industries Solutions Ltd' },
          tags: ['香港中转'],
          note: '亚太回源中转节点，同时命中后台 JARM 指纹与核心 ASN。',
          source_query: 'jarm="2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"',
        },
        {
          key: 'svc_relay_hk',
          node_type: 'Service',
          value: 'https://103.149.248.19:8443',
          label: 'https://103.149.248.19:8443 · Edge Relay',
          properties: { ip: '103.149.248.19', port: '8443', protocol: 'https', title: 'Edge Relay', server: 'Go-http-server', status_code: '200', country: 'Hong Kong' },
          source_query: 'jarm="2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"',
        },
      ],
      edges: [
        { sourceKey: 'ip_origin3', targetKey: 'svc_admin2', edge_type: 'EXPOSES', label: ':9090' },
        { sourceKey: 'svc_admin2', targetKey: 'jarm_ops', edge_type: 'HAS_JARM', label: '相同JARM' },
        { sourceKey: 'svc_admin2', targetKey: 'icon_admin', edge_type: 'HAS_ICON', label: '相同图标' },
        { sourceKey: 'ip_origin3', targetKey: 'asn_infra', edge_type: 'BELONGS_TO_ASN', label: '所属ASN' },
        { sourceKey: 'ip_relay_hk', targetKey: 'svc_relay_hk', edge_type: 'EXPOSES', label: ':8443' },
        { sourceKey: 'svc_relay_hk', targetKey: 'jarm_ops', edge_type: 'HAS_JARM', label: '相同JARM' },
        { sourceKey: 'ip_relay_hk', targetKey: 'asn_infra', edge_type: 'BELONGS_TO_ASN', label: '所属ASN' },
      ],
    },
    {
      stage: 6,
      title: '证据链收敛与最短路径归因',
      running_msg: '[阶段 6/6 · 证据归因] 正在计算从初始钓鱼入口到欧洲备用控制端的完整最短关联路径…',
      done_msg: '[阶段 6/6 · 溯源完毕] 共关联 29 个实体、34 条关系，自动高亮「绕过 CDN → 源站 → 欧洲控制端」证据链！',
      query: '',
      pre_logs: [],
      nodes: [],
      edges: [],
    },
  ];
}

// ---------- In-Memory Static Demo Database ----------
interface StaticWorkspaceData {
  workspace: Workspace;
  nodes: GraphNode[];
  edges: GraphEdge[];
  keyToId: Record<string, string>;
}

const workspacesMap = new Map<string, StaticWorkspaceData>();
let seq = 1;
const nowIso = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

const staticAuditLogs: AuditLog[] = [
  {
    id: 1,
    workspace_id: 'ws_demo',
    endpoint: '/api/v1/search/stats',
    query_text: 'icon_hash="-1482930174" && is_honeypot=false',
    result_count: 4,
    cached: false,
    duration_ms: 218,
    error_msg: '',
    created_at: nowIso(),
  },
  {
    id: 2,
    workspace_id: 'ws_demo',
    endpoint: '/api/v1/host/45.142.212.68',
    query_text: 'host:45.142.212.68',
    result_count: 6,
    cached: true,
    duration_ms: 0,
    error_msg: '',
    created_at: nowIso(),
  },
  {
    id: 3,
    workspace_id: 'ws_demo',
    endpoint: '/api/v1/search/all',
    query_text: 'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
    result_count: 14,
    cached: false,
    duration_ms: 342,
    error_msg: '',
    created_at: nowIso(),
  },
];

function computeStats(nodes: GraphNode[], edges: GraphEdge[]): GraphStats {
  const typeCounts: Record<string, number> = {};
  const deg = new Map<string, number>();
  const adj = new Map<string, Set<string>>();

  nodes.forEach((n) => {
    typeCounts[n.node_type] = (typeCounts[n.node_type] || 0) + 1;
  });
  edges.forEach((e) => {
    deg.set(e.source_id, (deg.get(e.source_id) || 0) + 1);
    deg.set(e.target_id, (deg.get(e.target_id) || 0) + 1);
    if (!adj.has(e.source_id)) adj.set(e.source_id, new Set());
    if (!adj.has(e.target_id)) adj.set(e.target_id, new Set());
    adj.get(e.source_id)!.add(e.target_id);
    adj.get(e.target_id)!.add(e.source_id);
  });

  const visited = new Set<string>();
  let components = 0;
  for (const n of nodes) {
    if (!visited.has(n.id)) {
      components += 1;
      const q = [n.id];
      visited.add(n.id);
      while (q.length > 0) {
        const cur = q.shift()!;
        adj.get(cur)?.forEach((nxt) => {
          if (!visited.has(nxt)) {
            visited.add(nxt);
            q.push(nxt);
          }
        });
      }
    }
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const top_hubs = Array.from(deg.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([id, degree]) => {
      const n = nodeMap.get(id)!;
      return { id: n.id, label: n.label, node_type: n.node_type, degree, is_noise: n.is_noise };
    })
    .filter(Boolean);

  return {
    total_nodes: nodes.length,
    total_edges: edges.length,
    noise_nodes: nodes.filter((n) => n.is_noise).length,
    connected_components: components,
    type_counts: typeCounts,
    top_hubs,
  };
}

export function ingestStaticStage(wsId: string, stage: StaticDemoStage): { addedNodes: number; addedEdges: number } {
  const entry = workspacesMap.get(wsId);
  if (!entry) return { addedNodes: 0, addedEdges: 0 };
  const ts = nowIso();
  let addedNodes = 0;
  let addedEdges = 0;

  for (const ns of stage.nodes) {
    const existing = entry.nodes.find((n) => n.node_type === ns.node_type && n.value === ns.value);
    if (existing) {
      entry.keyToId[ns.key] = existing.id;
      continue;
    }
    const id = `n_demo_${seq++}`;
    entry.nodes.push({
      id,
      workspace_id: wsId,
      node_type: ns.node_type,
      value: ns.value,
      label: ns.label,
      properties: ns.properties || {},
      tags: ns.tags || [],
      note: ns.note || '',
      color: null,
      is_noise: Boolean(ns.is_noise),
      noise_reason: ns.noise_reason || '',
      collapsed: false,
      x: null,
      y: null,
      source_query: ns.source_query || '',
      created_at: ts,
      updated_at: ts,
    });
    entry.keyToId[ns.key] = id;
    addedNodes += 1;
  }

  for (const es of stage.edges) {
    const sId = entry.keyToId[es.sourceKey];
    const tId = entry.keyToId[es.targetKey];
    if (!sId || !tId || sId === tId) continue;
    const dup = entry.edges.find((e) => e.source_id === sId && e.target_id === tId && e.edge_type === es.edge_type);
    if (dup) continue;
    entry.edges.push({
      id: `e_demo_${seq++}`,
      workspace_id: wsId,
      source_id: sId,
      target_id: tId,
      edge_type: es.edge_type,
      label: es.label,
      properties: {},
      created_at: ts,
    });
    addedEdges += 1;
  }

  entry.workspace.node_count = entry.nodes.length;
  entry.workspace.edge_count = entry.edges.length;
  entry.workspace.updated_at = ts;
  return { addedNodes, addedEdges };
}

export function createStaticWorkspace(name: string, description = ''): Workspace {
  const id = `ws_demo_${seq++}`;
  const ts = nowIso();
  const ws: Workspace = {
    id,
    name,
    description,
    node_count: 0,
    edge_count: 0,
    created_at: ts,
    updated_at: ts,
  };
  workspacesMap.set(id, { workspace: ws, nodes: [], edges: [], keyToId: {} });
  return { ...ws };
}

export function createFullStaticDemoWorkspace(): Workspace {
  const ws = createStaticWorkspace(
    '演示案例：跨境仿冒基础设施同源溯源',
    'GitHub Pages 在线只读沙箱：从 1 个套用 CDN 的可疑域名出发，3 跳还原跨洲际同源基础设施。'
  );
  for (const st of buildStaticDemoStages()) {
    ingestStaticStage(ws.id, st);
  }
  return { ...workspacesMap.get(ws.id)!.workspace };
}

export function getStaticKeyIdMap(wsId: string): Record<string, string> {
  return workspacesMap.get(wsId)?.keyToId || {};
}

export function listStaticWorkspaces(): Workspace[] {
  if (workspacesMap.size === 0) {
    createFullStaticDemoWorkspace();
  }
  return Array.from(workspacesMap.values())
    .map((v) => ({ ...v.workspace }))
    .reverse();
}

export function deleteStaticWorkspace(id: string): void {
  workspacesMap.delete(id);
}

export function getStaticGraph(wsId: string): GraphStateResponse {
  const entry = workspacesMap.get(wsId);
  if (!entry) throw new Error('工作空间不存在');
  return {
    workspace: { ...entry.workspace },
    nodes: entry.nodes.map((n) => ({ ...n })),
    edges: entry.edges.map((e) => ({ ...e })),
    stats: computeStats(entry.nodes, entry.edges),
  };
}

export function updateStaticNode(wsId: string, nodeId: string, patch: Record<string, any>): GraphNode {
  const entry = workspacesMap.get(wsId);
  const node = entry?.nodes.find((n) => n.id === nodeId);
  if (!node) throw new Error('节点不存在');
  Object.assign(node, patch, { updated_at: nowIso() });
  return { ...node };
}

export function deleteStaticNode(wsId: string, nodeId: string): void {
  const entry = workspacesMap.get(wsId);
  if (!entry) return;
  entry.nodes = entry.nodes.filter((n) => n.id !== nodeId);
  entry.edges = entry.edges.filter((e) => e.source_id !== nodeId && e.target_id !== nodeId);
  entry.workspace.node_count = entry.nodes.length;
  entry.workspace.edge_count = entry.edges.length;
}

export function getStaticNodePivots(wsId: string, nodeId: string): PivotOption[] {
  const node = workspacesMap.get(wsId)?.nodes.find((n) => n.id === nodeId);
  if (!node) return [];
  const v = node.value;
  if (node.node_type === 'IP') {
    return [
      { action: 'host_detail', title: '主机全量画像 (/v1/host)', description: '拉取该 IP 开放端口与组件栈', query: `ip="${v}"`, endpoint: 'host' },
      { action: 'ip_assets', title: '展开该 IP 全部服务与绑定域名', description: '检索该 IP 关联的所有 Web/端口记录', query: `ip="${v}"`, endpoint: 'search' },
    ];
  }
  if (node.node_type === 'Domain') {
    return [
      { action: 'domain_subdomains', title: '展开子域名与关联服务', description: '检索该域名及子域名资产', query: `domain="${v}"`, endpoint: 'search' },
      { action: 'domain_cert', title: '按证书反查同域关联资产', description: '通过 TLS 证书发现隐藏源站', query: `cert="${v}"`, endpoint: 'search' },
    ];
  }
  if (node.node_type === 'Cert') {
    const org = node.properties?.subject_org || v;
    return [
      { action: 'cert_by_org', title: `按证书组织 (${org}) 拓线`, description: '发现同组织证书基础设施', query: `cert.subject.org="${org}"`, endpoint: 'search' },
    ];
  }
  if (node.node_type === 'Icon') {
    return [{ action: 'icon_hash', title: '按 Favicon 哈希全网反查', description: '挖掘使用相同图标的同源站点', query: `icon_hash="${v}"`, endpoint: 'search' }];
  }
  if (node.node_type === 'JARM') {
    return [{ action: 'jarm_hash', title: '按 JARM 指纹拓线', description: '检索相同 TLS 协议栈特征的服务端', query: `jarm="${v}"`, endpoint: 'search' }];
  }
  if (node.node_type === 'ICP') {
    return [{ action: 'icp_assets', title: '按 ICP 备案号展开企业资产', description: '检索同备案主体关联域名', query: `icp="${v}"`, endpoint: 'search' }];
  }
  return [{ action: 'generic', title: 'FOFA 关联检索', description: '在本地部署版中连接 FOFA API 展开', query: `"${v}"`, endpoint: 'search' }];
}

export function previewStaticPivot(wsId: string, nodeId: string, action: string): PivotPreviewResponse {
  const opts = getStaticNodePivots(wsId, nodeId);
  const opt = opts.find((o) => o.action === action) || opts[0];
  return {
    node_id: nodeId,
    action,
    query: opt?.query || '',
    endpoint: opt?.endpoint || 'search',
    estimated_total: 12,
    risk_level: 'safe',
    risk_message: '当前为 GitHub Pages 在线沙箱演示模式。本地部署并配置你的 FOFA API Key 后，即可实时调用 FOFA 全网数据展开。',
    noise_warning: '',
    top_countries: [
      { name: 'Singapore', count: 6 },
      { name: 'Germany', count: 4 },
      { name: 'Hong Kong', count: 2 },
    ],
    top_ports: [
      { name: '443', count: 7 },
      { name: '8443', count: 3 },
      { name: '9090', count: 2 },
    ],
    top_titles: [],
    top_servers: [],
    cached: true,
  };
}

export function executeStaticPivot(wsId: string, nodeId: string, action: string): PivotExecuteResponse {
  const opts = getStaticNodePivots(wsId, nodeId);
  const opt = opts.find((o) => o.action === action) || opts[0];
  return {
    query: opt?.query || '',
    endpoint: opt?.endpoint || 'search',
    fetched_records: 0,
    total_available: 0,
    added_nodes: [],
    added_edges: [],
    cached: true,
    warnings: ['当前为纯前端在线演示站点（无后端 API Key）。如需实时查询真实 FOFA 数据，请按 README 本地或 Docker 一键启动。'],
  };
}

export function findStaticPath(
  wsId: string,
  sourceId: string,
  targetId: string,
  ignoreNoise = false
): PathFindResponse {
  const entry = workspacesMap.get(wsId);
  if (!entry) return { found: false, node_ids: [], edge_ids: [], hop_count: 0, summary: '工作空间不存在' };
  const nodeMap = new Map(entry.nodes.map((n) => [n.id, n]));
  if (!nodeMap.has(sourceId) || !nodeMap.has(targetId)) {
    return { found: false, node_ids: [], edge_ids: [], hop_count: 0, summary: '起点或终点节点不存在' };
  }
  if (sourceId === targetId) {
    return { found: true, node_ids: [sourceId], edge_ids: [], hop_count: 0, summary: `同一节点：${nodeMap.get(sourceId)!.label}` };
  }

  const adj = new Map<string, Array<{ next: string; edgeId: string }>>();
  for (const e of entry.edges) {
    const s = nodeMap.get(e.source_id);
    const t = nodeMap.get(e.target_id);
    if (!s || !t) continue;
    if (ignoreNoise) {
      if ((s.is_noise && s.id !== sourceId && s.id !== targetId) || (t.is_noise && t.id !== sourceId && t.id !== targetId)) {
        continue;
      }
    }
    if (!adj.has(e.source_id)) adj.set(e.source_id, []);
    if (!adj.has(e.target_id)) adj.set(e.target_id, []);
    adj.get(e.source_id)!.push({ next: e.target_id, edgeId: e.id });
    adj.get(e.target_id)!.push({ next: e.source_id, edgeId: e.id });
  }

  const queue: string[] = [sourceId];
  const visited = new Set<string>([sourceId]);
  const parent = new Map<string, { prev: string; edgeId: string }>();

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === targetId) break;
    for (const step of adj.get(cur) || []) {
      if (!visited.has(step.next)) {
        visited.add(step.next);
        parent.set(step.next, { prev: cur, edgeId: step.edgeId });
        queue.push(step.next);
      }
    }
  }

  if (!parent.has(targetId)) {
    return { found: false, node_ids: [], edge_ids: [], hop_count: 0, summary: '未发现连通路径' };
  }

  const nodeIds: string[] = [];
  const edgeIds: string[] = [];
  let cur = targetId;
  while (cur !== sourceId) {
    nodeIds.push(cur);
    const p = parent.get(cur)!;
    edgeIds.push(p.edgeId);
    cur = p.prev;
  }
  nodeIds.push(sourceId);
  nodeIds.reverse();
  edgeIds.reverse();

  const chain = nodeIds.map((id) => `[${nodeMap.get(id)!.node_type}] ${nodeMap.get(id)!.label}`).join(' ➔ ');
  return {
    found: true,
    node_ids: nodeIds,
    edge_ids: edgeIds,
    hop_count: edgeIds.length,
    summary: `发现 ${edgeIds.length} 跳关联路径：${chain}`,
  };
}

export function exportStaticText(wsId: string, fmt: 'json' | 'graphml' | 'md'): string {
  const g = getStaticGraph(wsId);
  if (fmt === 'json') {
    return JSON.stringify({ tool: 'FofaGraph (Online Demo)', exported_at: nowIso(), ...g }, null, 2);
  }
  if (fmt === 'graphml') {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const nodesXml = g.nodes
      .map(
        (n) =>
          `    <node id="${esc(n.id)}"><data key="d_type">${esc(n.node_type)}</data><data key="d_label">${esc(n.label)}</data></node>`
      )
      .join('\n');
    const edgesXml = g.edges
      .map((e) => `    <edge id="${esc(e.id)}" source="${esc(e.source_id)}" target="${esc(e.target_id)}"><data key="e_label">${esc(e.label)}</data></edge>`)
      .join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<graphml xmlns="http://graphml.graphdrawing.org/xmlns">\n  <key id="d_type" for="node" attr.name="node_type" attr.type="string"/>\n  <key id="d_label" for="node" attr.name="label" attr.type="string"/>\n  <key id="e_label" for="edge" attr.name="label" attr.type="string"/>\n  <graph id="${esc(g.workspace.id)}" edgedefault="directed">\n${nodesXml}\n${edgesXml}\n  </graph>\n</graphml>`;
  }

  const lines = [
    `# FofaGraph 基础设施关联溯源报告 — ${g.workspace.name}`,
    '',
    `> 生成时间：${nowIso()}`,
    '> 模式：Online Interactive Demo (GitHub Pages)',
    '',
    '## 1. 关联图谱概览',
    '',
    '| 指标 | 数值 |',
    '| :--- | ---: |',
    `| 发现实体总数 | ${g.stats.total_nodes} |`,
    `| 关联关系边数 | ${g.stats.total_edges} |`,
    `| 连通集群数 | ${g.stats.connected_components} |`,
    `| 已识别 CDN/噪音节点 | ${g.stats.noise_nodes} |`,
    '',
    '## 2. 核心关联枢纽 Top',
    '',
    '| 实体类型 | 节点标识 | 关联度数 |',
    '| :--- | :--- | ---: |',
    ...g.stats.top_hubs.map((h) => `| \`${h.node_type}\` | \`${h.label}\` | ${h.degree} |`),
    '',
    '## 3. 关键实体清单',
    '',
    '| 类型 | 标识值 | 标签 | 笔记 |',
    '| :--- | :--- | :--- | :--- |',
    ...g.nodes.map((n) => `| \`${n.node_type}\` | \`${n.value}\` | ${n.tags.join(', ') || '-'} | ${n.note || '-'} |`),
  ];
  return lines.join('\n');
}

export const staticSettings: AppSettings = {
  fofa_api_base: 'https://fofa.info',
  fofa_api_key_configured: false,
  fofa_api_key_masked: '',
  cache_ttl_hours: 24,
  default_fetch_size: 50,
};

export const staticDemoAccount: FofaAccountInfo = {
  username: 'Online Demo',
  vip_level: 0,
};

export function getStaticAuditLogs(): AuditLog[] {
  return [...staticAuditLogs];
}
