import { create } from 'zustand';
import type { NodeType } from '../types/graph';

export type Locale = 'zh' | 'en';

const LOCALE_STORAGE_KEY = 'fofagraph_locale';

function getInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    // ignore storage access issues
  }
  return 'zh';
}

export const ENTITY_LABELS: Record<Locale, Record<NodeType, string>> = {
  zh: {
    IP: 'IP 主机',
    Domain: '域名',
    Service: 'Web/端口服务',
    Cert: 'TLS 证书',
    Icon: 'Favicon 图标',
    JARM: 'JARM 指纹',
    ICP: 'ICP 备案',
    ASN: 'ASN 组织',
    FID: 'FOFA FID',
  },
  en: {
    IP: 'IP Host',
    Domain: 'Domain',
    Service: 'Service / Port',
    Cert: 'TLS Cert',
    Icon: 'Favicon',
    JARM: 'JARM',
    ICP: 'ICP Filing',
    ASN: 'ASN / Org',
    FID: 'FOFA FID',
  },
};

export const MESSAGES = {
  zh: {
    // Common
    cancel: '取消',
    close: '关闭',
    save: '保存',
    create: '创建',
    delete: '删除',
    reset: '重置',
    stop: '停止',
    config: '配置',
    loading: '加载中…',
    checkingSession: '正在验证会话…',

    // Auth / Login
    loginTitle: '登录 FofaGraph',
    setupTitle: '初始化管理员账户',
    loginSubtitle: 'FOFA 资产关联图谱与基础设施溯源工作台',
    setupSubtitle: '首次启动请设置管理员账号密码以保护你的资产与 API 密钥',
    username: '用户名',
    password: '密码',
    confirmPassword: '确认密码',
    passwordPlaceholderLogin: '输入账户密码',
    passwordPlaceholderSetup: '至少 6 位字符',
    confirmPasswordPlaceholder: '再次输入密码',
    loginSubmit: '登录工作台',
    setupSubmit: '创建管理员并进入',
    loginFooter: '本地 SQLite 加密存储 · 仅限合法授权安全研究与资产测绘',
    errUserShort: '用户名长度至少 2 个字符',
    errPassShort: '密码长度至少 6 个字符',
    errPassMismatch: '两次输入的密码不一致',
    errLoginFailed: '登录失败，请检查用户名与密码',
    errSetupFailed: '初始化账户失败',

    // Change Password
    changePassTitle: '修改登录密码',
    currentPass: '当前密码',
    newPass: '新密码（至少 6 位）',
    confirmNewPass: '确认新密码',
    updatePass: '更新密码',
    passUpdatedToast: '账户密码已更新，其余设备会话已自动失效',
    errNewPassShort: '新密码长度至少 6 位字符',
    errNewPassMismatch: '两次输入的新密码不一致',

    // TopBar
    selectProject: '选择项目',
    projectsCount: '项目空间 ({count})',
    newProject: '新建',
    projectNamePlaceholder: '输入项目名称…',
    entitiesEdges: '{nodes} 实体 · {edges} 关联',
    deleteProject: '删除项目',
    autoPivotBtn: '自动溯源',
    autoPivotTip: '输入一个目标或基于当前画布，自动多跳扩线与数量上限控制',
    addSeedBtn: '新增种子',
    demoBtn: '演示案例',
    demoTip: '实时回放 6 阶段全自动多跳溯源过程（无需 FOFA API Key）',
    apiConfigured: 'API 已配置',
    apiDisconnected: '未连接 API',
    auditTip: 'API 审计日志与缓存',
    exportBtn: '导出',
    exportTip: '导出 PNG / GraphML / Markdown 报告',
    settingsTip: '设置',
    adminAccount: '管理员账户',
    changePassword: '修改密码',
    logout: '退出登录',

    // LeftSidebar
    searchPlaceholder: '搜索 IP、域名或标签…',
    metricEntities: '实体',
    metricEdges: '关联',
    metricClusters: '集群',
    metricNoise: '噪音',
    layoutSection: '布局',
    layoutForce: '力导向',
    layoutDagre: '层级',
    layoutRadial: '辐射',
    layoutConcentric: '同心',
    displaySection: '显示选项',
    optCollapsePorts: '折叠叶子端口',
    optCollapsePortsTip: '将同一 IP 下无跨节点关联的孤立端口折叠为聚合簇',
    optHoverFocus: '悬停邻域聚焦',
    optHoverFocusTip: '鼠标悬停节点时突出显示直接关联邻域',
    optEdgeLabels: '显示连线标签',
    optEdgeLabelsTip: '常显连线上的关系文字',
    optHideNoise: '隐藏 CDN 噪音',
    optHideNoiseTip: '隐藏识别出的 CDN / WAF / 蜜罐节点',
    layersSection: '实体图层',
    selectAll: '全选',
    clearAll: '清空',
    hubsSection: '核心枢纽',

    // GraphCanvas
    emptyTitle: '画布暂无可见实体',
    emptyDesc: '输入目标发起自动多跳溯源，或直接播放内置的 6 阶段实时演示案例，直观体验完整拓线过程。',
    emptyAutoPivot: '开始自动溯源',
    emptyPlayDemo: '启用演示案例',
    emptyAddSeed: '手动添加种子',
    foldedBanner: '已折叠 {count} 个孤立端口为 {clusters} 个聚合簇（点击虚线节点或连线可展开）',
    collapseAll: '全部收起',
    pathPickTarget: '已选定寻路起点，请按住 Shift 点击另一个节点查找最短关联路径…',
    clearPathTip: '清除路径高亮 (Esc)',
    zoomIn: '放大画布',
    zoomOut: '缩小画布',
    fitView: '自适应全图',
    relayout: '重新布局',
    canvasShortcut: '右键拓线 · Shift 寻路',
    canvasHelpToast: '悬停节点聚光灯聚焦 1 跳邻域；右键节点拓线；Shift+点击双节点寻路；点击空白或按 Esc 恢复。',
    portsClusterLabel: '{count} 个端口 ({preview})',
    portsClusterSimple: '{count} 个端口服务',
    expandPortsEdge: '展开 {count} 个端口',
    expandedPortsToast: '已展开 {owner} 下的 {count} 个端口服务',

    // ContextMenu
    fofaPivot: 'FOFA 拓线',
    loadingPivots: '正在加载可用拓线维度…',
    noPivots: '该实体暂无预设拓线维度',
    autoExpandFromNode: '从此节点一键自动扩散…',
    setPathEndpoint: '设为最短路径寻路端点',
    unmarkNoise: '取消噪音标记',
    markNoise: '标记为噪音 / CDN 节点',
    deleteNode: '从画布删除此节点',
    noiseMarkedDefault: '已标记为噪音/CDN 节点',

    // InspectorDrawer
    cdnNoiseBadge: 'CDN/噪音',
    copyValue: '复制标识值',
    siteFavicon: '站点 Favicon',
    autoExpand: '自动扩散',
    copyFofaQuery: '复制 FOFA 语法',
    attributesSection: '资产属性',
    tagsSection: '标签',
    addTagPlaceholder: '添加研判标签…',
    nodeColorSection: '节点标记色',
    notesSection: '研判笔记',
    notesPlaceholder: '记录研判线索或处置建议（会同步写入导出报告）…',
    sourcePrefix: '来源',
    shortestPathBtn: '最短路径寻路',
    deleteNodeTip: '删除节点',

    // AutoPivotModal
    autoPivotTitle: '自动多跳溯源',
    autoPivotDesc: '按信号纯度自动编排 FOFA 拓线，支持噪音跳过与命中数量上限控制',
    modeSeed: '输入新起点',
    modeCanvas: '从当前画布 ({count})',
    modeNode: '从指定节点',
    modeNodeSelected: '节点: {val}',
    seedInputPlaceholder: '输入域名、URL、IP、证书或 Favicon 哈希…',
    autoNewWs: '自动新建独立项目空间（避免与当前画布 {count} 个实体混叠）',
    enableProbe: '若起点为 URL/域名，先执行主动探针提取 Favicon 与 TLS 证书',
    maxDepth: '最大跳数',
    hopUnit: '{n}跳',
    maxSteps: '最多步数',
    stepUnit: '步',
    perStepSize: '单步拉取',
    itemUnit: '条',
    maxPivotHits: '命中上限',
    expandDims: '自动展开维度',
    skipNoise: '跳过 CDN/噪音',
    excludeHoneypot: '排除蜜罐',
    autoCollapseHint: '启动后自动收起至右下角，便于实时观看画布生长',
    startAutoPivot: '开始自动溯源',
    dockAutoRunning: '自动溯源 · 执行中 {cur}/{max}',
    dockAutoDone: '自动溯源 · 已完成 ({cur} 步)',
    dockPreparing: '准备中…',
    dockAlreadyRunningToast: '自动溯源正在运行中，如需新任务请先点击右下角「停止」',

    // DemoPlayerDock
    demoDockTitle: '自动溯源演示 · {stage}/{total}',
    demoPreparing: '准备启动演示…',
    demoInitWs: '初始化演示空间…',
    demoDoneTitle: '溯源回放完成',
    demoDoneToast: '自动溯源演示完成，已自动高亮完整跨洲际关联证据链',

    // PivotGuardModal
    pivotGuardTitle: '查询预估与拓线执行',
    pivotTarget: '目标',
    previewSection: '预估命中规模与风险评估',
    recheck: '重新预检',
    previewLoading: '正在调用 FOFA 聚合统计接口评估结果规模…',
    estimatedHits: '预估命中：{count} 条',
    cachedTag: '(缓存)',
    nodeWarningPrefix: '节点警告：',
    topCountries: 'Top 国家/地区',
    topPorts: 'Top 开放端口',
    maxFetchCount: '最大拉取条数',
    saveFpoint: '10 (省F点)',
    countryOptional: '限定国家代码（可选）',
    countryPlaceholder: '如 CN / US / SG',
    extraFilterLabel: '追加 FOFA 过滤语法（可选）',
    extraFilterPlaceholder: '例如: after="2025-01-01" && port!="80"',
    onlyHttp200: '仅 HTTP 200',
    searchFullHistory: '搜索全量历史 (full=true)',
    useNextCursor: '使用 /search/next 游标分页',
    forceRefresh: '强制实时查询（跳过本地 SQLite 缓存）',
    executingPivot: '正在拉取并构建关联…',
    confirmPivot: '确认展开到画布',

    // SeedModal
    seedModalTitle: '新增溯源起点（Seed）',
    tabEntity: '智能实体',
    tabProbe: 'URL 主动探针',
    tabQuery: 'FOFA 语法',
    entityLabel: '输入 IP、域名、备案号、Icon Hash、JARM 或 ASN',
    entityPlaceholder: '例如：1.1.1.1 / example.com / 京ICP备... / -1482930174 / AS13335',
    entityTypeLabel: '实体类型（默认自动识别）',
    autoInferType: '自动推断类型',
    initialExpandSize: '初始展开条数',
    autoExpandFirstHop: '加入画布后立即向 FOFA 展开第一层',
    probeDesc: '直接访问目标站点，自动提取 DNS 解析 IP、Favicon 图标并计算 FOFA icon_hash 及 TLS 证书字段，在画布构建特征起点簇。',
    targetUrl: '目标 URL',
    fofaQueryLabel: '标准 FOFA 查询语法',
    fofaQueryPlaceholder: '例如: cert.subject.org="Example Corp" && status_code="200"',
    nextCursorFetch: '/search/next 游标拉取',
    countLabel: '条数:',
    newWsOption: '新建独立项目空间（不与当前画布已有 {count} 个实体混合）',
    processing: '正在处理…',
    addToCanvas: '添加到画布',

    // SettingsModal
    settingsTitle: 'FOFA API 与缓存设置',
    apiBaseHint: '默认官方地址为',
    apiKeyPlaceholderKeep: '留空表示保持当前 Key 不变',
    apiKeyPlaceholderNew: '填入你的 FOFA API Key',
    apiKeyLocalHint: '密钥仅保存在本地 SQLite 数据库中，绝不上传至任何第三方服务器。',
    cacheTtlLabel: '本地缓存有效期 (小时)',
    defaultSizeLabel: '默认单次拓线拉取条数',
    accountConnected: 'FOFA 账号连通正常',
    accountUser: '用户',
    accountVip: '会员等级',
    accountFpoint: 'F 点余额',
    accountRemainQuery: '剩余查询次数',
    testConnection: '测试连接 (/info/my)',
    saveConfig: '保存配置',
    demoSettingsTitle: '在线演示只读模式',
    demoSettingsDesc: '当前为纯前端演示站点，已禁用 FOFA API Key 填写与提交，不收集任何密钥。如需连接真实 FOFA API，请在本地或 Docker 私有部署。',
    demoSettingsKeyDisabled: '演示站已禁用密钥填写',
    demoSelfHostLink: '查看本地部署指南',

    // ExportModal
    exportTitle: '导出关联图谱与溯源分析报告',
    exportPng: '高清图谱 PNG',
    exportPngDesc: '导出全图视图图像',
    exportMd: 'Markdown 报告',
    exportMdDesc: '含资产表、枢纽与笔记',
    exportGraphml: 'GraphML XML',
    exportGraphmlDesc: '兼容 Gephi / Maltego',
    exportJson: '完整 JSON 包',
    exportJsonDesc: '节点/边/统计全量数据',
    mdPreviewTitle: 'Markdown 溯源报告实时预览',
    copyAll: '复制全文',
    generatingReport: '正在生成报告…',

    // AuditModal
    auditTitle: 'FOFA API 审计日志与本地缓存管理',
    validCachePrefix: '有效本地缓存：',
    validCacheSuffix: '条（命中缓存的拓线查询将消耗 0 F 点）',
    clearCache: '清空缓存',
    loadingAudit: '正在加载审计记录…',
    noAuditLogs: '暂无 API 调用记录',
    colTime: '时间',
    colEndpoint: '端点',
    colQuery: '查询语句',
    colCount: '返回量',
    colSource: '来源',
    colDuration: '耗时',
    statusFailed: '失败',
    statusCached: '缓存',
    statusLive: '实时',
  },
  en: {
    // Common
    cancel: 'Cancel',
    close: 'Close',
    save: 'Save',
    create: 'Create',
    delete: 'Delete',
    reset: 'Reset',
    stop: 'Stop',
    config: 'Configure',
    loading: 'Loading…',
    checkingSession: 'Verifying session…',

    // Auth / Login
    loginTitle: 'Sign in to FofaGraph',
    setupTitle: 'Initialize Admin Account',
    loginSubtitle: 'FOFA Asset Correlation Graph & Infrastructure Pivoting Workbench',
    setupSubtitle: 'Create an administrator account on first launch to protect your assets and API keys',
    username: 'Username',
    password: 'Password',
    confirmPassword: 'Confirm Password',
    passwordPlaceholderLogin: 'Enter your password',
    passwordPlaceholderSetup: 'At least 6 characters',
    confirmPasswordPlaceholder: 'Re-enter password',
    loginSubmit: 'Sign In',
    setupSubmit: 'Create Admin & Continue',
    loginFooter: 'Local SQLite encrypted storage · Authorized security research & ASM only',
    errUserShort: 'Username must be at least 2 characters',
    errPassShort: 'Password must be at least 6 characters',
    errPassMismatch: 'Passwords do not match',
    errLoginFailed: 'Invalid username or password',
    errSetupFailed: 'Failed to initialize admin account',

    // Change Password
    changePassTitle: 'Change Password',
    currentPass: 'Current Password',
    newPass: 'New Password (min 6 chars)',
    confirmNewPass: 'Confirm New Password',
    updatePass: 'Update Password',
    passUpdatedToast: 'Password updated. Other device sessions have been revoked.',
    errNewPassShort: 'New password must be at least 6 characters',
    errNewPassMismatch: 'New passwords do not match',

    // TopBar
    selectProject: 'Select Project',
    projectsCount: 'Workspaces ({count})',
    newProject: 'New',
    projectNamePlaceholder: 'Workspace name…',
    entitiesEdges: '{nodes} nodes · {edges} edges',
    deleteProject: 'Delete workspace',
    autoPivotBtn: 'Auto-Pivot',
    autoPivotTip: 'Autonomous multi-hop FOFA pivoting with hit-volume limits',
    addSeedBtn: 'Add Seed',
    demoBtn: 'Live Demo',
    demoTip: 'Replay a 6-stage autonomous pivoting walkthrough (no API key needed)',
    apiConfigured: 'API Key Set',
    apiDisconnected: 'API Offline',
    auditTip: 'API Audit Logs & Cache',
    exportBtn: 'Export',
    exportTip: 'Export PNG / GraphML / Markdown Report',
    settingsTip: 'Settings',
    adminAccount: 'Administrator',
    changePassword: 'Change Password',
    logout: 'Sign Out',

    // LeftSidebar
    searchPlaceholder: 'Search IP, domain, or tag…',
    metricEntities: 'Nodes',
    metricEdges: 'Edges',
    metricClusters: 'Clusters',
    metricNoise: 'Noise',
    layoutSection: 'Layout',
    layoutForce: 'Force',
    layoutDagre: 'Tree',
    layoutRadial: 'Radial',
    layoutConcentric: 'Ring',
    displaySection: 'Display',
    optCollapsePorts: 'Fold Leaf Ports',
    optCollapsePortsTip: 'Fold isolated single-parent service ports into compact cluster nodes',
    optHoverFocus: 'Hover Spotlight',
    optHoverFocusTip: 'Highlight 1-hop neighborhood on node hover',
    optEdgeLabels: 'Show Edge Labels',
    optEdgeLabelsTip: 'Always display relationship labels on edges',
    optHideNoise: 'Hide CDN / Noise',
    optHideNoiseTip: 'Hide detected CDN, WAF, and honeypot nodes',
    layersSection: 'Entity Layers',
    selectAll: 'All',
    clearAll: 'None',
    hubsSection: 'Top Hubs',

    // GraphCanvas
    emptyTitle: 'No visible entities on canvas',
    emptyDesc: 'Start an autonomous multi-hop pivot from any target, or play the built-in 6-stage interactive demo.',
    emptyAutoPivot: 'Start Auto-Pivot',
    emptyPlayDemo: 'Play Live Demo',
    emptyAddSeed: 'Add Seed Manually',
    foldedBanner: 'Folded {count} leaf ports into {clusters} clusters (click dashed node or edge to expand)',
    collapseAll: 'Collapse All',
    pathPickTarget: 'Path origin selected. Shift+Click another node to find the shortest correlation chain…',
    clearPathTip: 'Clear path highlight (Esc)',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    fitView: 'Fit View',
    relayout: 'Re-layout',
    canvasShortcut: 'Right-click Pivot · Shift Path',
    canvasHelpToast: 'Hover to spotlight 1-hop neighbors · Right-click to pivot · Shift+Click two nodes to find shortest path · Esc to reset.',
    portsClusterLabel: '{count} ports ({preview})',
    portsClusterSimple: '{count} services',
    expandPortsEdge: 'Expand {count} ports',
    expandedPortsToast: 'Expanded {count} services under {owner}',

    // ContextMenu
    fofaPivot: 'FOFA Pivot',
    loadingPivots: 'Loading pivot actions…',
    noPivots: 'No preset pivots for this entity',
    autoExpandFromNode: 'Auto-expand from this node…',
    setPathEndpoint: 'Set as shortest-path endpoint',
    unmarkNoise: 'Unmark as noise',
    markNoise: 'Mark as CDN / Noise',
    deleteNode: 'Remove from canvas',
    noiseMarkedDefault: 'Marked as CDN / Noise node',

    // InspectorDrawer
    cdnNoiseBadge: 'CDN/Noise',
    copyValue: 'Copy value',
    siteFavicon: 'Site Favicon',
    autoExpand: 'Auto-Expand',
    copyFofaQuery: 'Copy FOFA query',
    attributesSection: 'Attributes',
    tagsSection: 'Tags',
    addTagPlaceholder: 'Add analyst tag…',
    nodeColorSection: 'Marker Color',
    notesSection: 'Analyst Notes',
    notesPlaceholder: 'Record findings or recommendations (included in exported reports)…',
    sourcePrefix: 'Source',
    shortestPathBtn: 'Find Shortest Path',
    deleteNodeTip: 'Delete node',

    // AutoPivotModal
    autoPivotTitle: 'Autonomous Multi-Hop Pivot',
    autoPivotDesc: 'Signal-prioritized FOFA pivoting with noise skipping and hit-volume limits',
    modeSeed: 'New Seed',
    modeCanvas: 'Current Canvas ({count})',
    modeNode: 'Selected Node',
    modeNodeSelected: 'Node: {val}',
    seedInputPlaceholder: 'Enter domain, URL, IP, cert, or icon hash…',
    autoNewWs: 'Auto-create isolated workspace (avoid mixing with {count} existing nodes)',
    enableProbe: 'Run active URL probe first (extract Favicon icon_hash & TLS cert)',
    maxDepth: 'Max Depth (Hops)',
    hopUnit: '{n}',
    maxSteps: 'Max Steps',
    stepUnit: '',
    perStepSize: 'Per Step',
    itemUnit: '',
    maxPivotHits: 'Max Hits',
    expandDims: 'Pivot Dimensions',
    skipNoise: 'Skip CDN / Noise',
    excludeHoneypot: 'Exclude Honeypots',
    autoCollapseHint: 'Auto-collapses to bottom-right dock on start so you can watch the graph grow',
    startAutoPivot: 'Start Auto-Pivot',
    dockAutoRunning: 'Auto-Pivot · Step {cur}/{max}',
    dockAutoDone: 'Auto-Pivot · Done ({cur} steps)',
    dockPreparing: 'Preparing…',
    dockAlreadyRunningToast: 'Auto-Pivot is already running. Stop it first to start a new job.',

    // DemoPlayerDock
    demoDockTitle: 'Live Demo · Stage {stage}/{total}',
    demoPreparing: 'Preparing demo…',
    demoInitWs: 'Initializing demo workspace…',
    demoDoneTitle: 'Playback complete',
    demoDoneToast: 'Demo playback finished with full cross-region correlation path highlighted',

    // PivotGuardModal
    pivotGuardTitle: 'Query Preview & Pivot',
    pivotTarget: 'Target',
    previewSection: 'Estimated Volume & Risk Assessment',
    recheck: 'Recheck',
    previewLoading: 'Querying FOFA stats API to estimate hit volume…',
    estimatedHits: 'Estimated hits: {count}',
    cachedTag: '(cached)',
    nodeWarningPrefix: 'Node warning: ',
    topCountries: 'Top Countries',
    topPorts: 'Top Ports',
    maxFetchCount: 'Max fetch size',
    saveFpoint: '10 (save quota)',
    countryOptional: 'Country Filter (optional)',
    countryPlaceholder: 'e.g. US / SG / CN',
    extraFilterLabel: 'Extra FOFA Filter (optional)',
    extraFilterPlaceholder: 'e.g. after="2025-01-01" && port!="80"',
    onlyHttp200: 'HTTP 200 only',
    searchFullHistory: 'Full history (full=true)',
    useNextCursor: 'Use /search/next cursor',
    forceRefresh: 'Force live query (bypass SQLite cache)',
    executingPivot: 'Fetching & correlating…',
    confirmPivot: 'Expand to Canvas',

    // SeedModal
    seedModalTitle: 'Add Investigation Seed',
    tabEntity: 'Smart Entity',
    tabProbe: 'URL Probe',
    tabQuery: 'FOFA Query',
    entityLabel: 'Enter IP, domain, ICP, Icon Hash, JARM, or ASN',
    entityPlaceholder: 'e.g. 1.1.1.1 / example.com / -1482930174 / AS13335',
    entityTypeLabel: 'Entity Type (auto-detected by default)',
    autoInferType: 'Auto-detect type',
    initialExpandSize: 'Initial fetch size',
    autoExpandFirstHop: 'Immediately expand 1st hop via FOFA',
    probeDesc: 'Actively probe target URL to resolve IP, compute FOFA MurmurHash3 icon_hash, and parse TLS X.509 certificate metadata.',
    targetUrl: 'Target URL',
    fofaQueryLabel: 'FOFA Query Syntax',
    fofaQueryPlaceholder: 'e.g. cert.subject.org="Example Corp" && status_code="200"',
    nextCursorFetch: 'Use /search/next cursor',
    countLabel: 'Limit:',
    newWsOption: 'Create isolated workspace (keep separate from {count} existing nodes)',
    processing: 'Processing…',
    addToCanvas: 'Add to Canvas',

    // SettingsModal
    settingsTitle: 'FOFA API & Cache Settings',
    apiBaseHint: 'Default official endpoint:',
    apiKeyPlaceholderKeep: 'Leave blank to keep existing key',
    apiKeyPlaceholderNew: 'Enter your FOFA API Key',
    apiKeyLocalHint: 'Your API key is stored locally in SQLite and never sent to third-party servers.',
    cacheTtlLabel: 'Local Cache TTL (hours)',
    defaultSizeLabel: 'Default Pivot Fetch Size',
    accountConnected: 'FOFA API Connected',
    accountUser: 'User',
    accountVip: 'Tier',
    accountFpoint: 'F-Points',
    accountRemainQuery: 'Remaining Queries',
    testConnection: 'Test Connection (/info/my)',
    saveConfig: 'Save Settings',
    demoSettingsTitle: 'Online Demo (Read-Only)',
    demoSettingsDesc: 'This is a pure-frontend static demo. FOFA API Key input is disabled and no credentials are collected. Self-host locally or via Docker to use your own FOFA API Key.',
    demoSettingsKeyDisabled: 'Disabled in online demo',
    demoSelfHostLink: 'Self-Hosting Guide',

    // ExportModal
    exportTitle: 'Export Graph & Intelligence Report',
    exportPng: 'High-Res PNG',
    exportPngDesc: 'Full graph image snapshot',
    exportMd: 'Markdown Report',
    exportMdDesc: 'Assets, hubs & analyst notes',
    exportGraphml: 'GraphML XML',
    exportGraphmlDesc: 'Gephi / Maltego compatible',
    exportJson: 'JSON Bundle',
    exportJsonDesc: 'Full nodes, edges & metrics',
    mdPreviewTitle: 'Markdown Report Live Preview',
    copyAll: 'Copy All',
    generatingReport: 'Generating report…',

    // AuditModal
    auditTitle: 'FOFA API Audit Logs & Local Cache',
    validCachePrefix: 'Valid cache entries: ',
    validCacheSuffix: ' (cached pivots consume 0 F-Points)',
    clearCache: 'Clear Cache',
    loadingAudit: 'Loading audit logs…',
    noAuditLogs: 'No API audit logs yet',
    colTime: 'Time',
    colEndpoint: 'Endpoint',
    colQuery: 'Query',
    colCount: 'Rows',
    colSource: 'Source',
    colDuration: 'Latency',
    statusFailed: 'Error',
    statusCached: 'Cache',
    statusLive: 'Live',
  },
} as const;

export type MessageKey = keyof typeof MESSAGES.zh;

interface I18nStore {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
}

export const useI18nStore = create<I18nStore>((set) => ({
  locale: getInitialLocale(),
  setLocale: (locale) => {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // ignore
    }
    set({ locale });
  },
  toggleLocale: () =>
    set((s) => {
      const next: Locale = s.locale === 'zh' ? 'en' : 'zh';
      try {
        localStorage.setItem(LOCALE_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return { locale: next };
    }),
}));

export function useT() {
  const { locale, setLocale, toggleLocale } = useI18nStore();

  const t = (key: MessageKey, vars?: Record<string, string | number>): string => {
    let text: string = MESSAGES[locale][key] ?? MESSAGES.zh[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }
    return text;
  };

  const entityLabel = (type: NodeType): string => ENTITY_LABELS[locale][type] || type;

  return { locale, setLocale, toggleLocale, t, entityLabel };
}
