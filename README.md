# FofaGraph

**开源、本地优先的 FOFA 关联图谱与自动化基础设施溯源工作台**  
*Interactive FOFA Asset Correlation Graph & Autonomous Multi-Hop Pivoting Workbench*

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-10b981.svg)](https://xunmint.github.io/FofaGraph/)
[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](LICENSE)
[![Python](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](pyproject.toml)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688.svg)](backend/fofagraph/app.py)
[![AntV G6](https://img.shields.io/badge/Graph-AntV%20G6%20v5-7c3aed.svg)](frontend/package.json)
[![i18n](https://img.shields.io/badge/i18n-中文%20%2F%20English-zinc.svg)](README_EN.md)

**[🚀 在线演示站点 (Live Demo)](https://xunmint.github.io/FofaGraph/)** · [English Documentation](README_EN.md)

<p align="center">
  <img src="docs/assets/demo-auto-pivot.gif" alt="FofaGraph 一键自动多跳溯源与路径归因演示" width="100%" />
</p>

---

## 为什么做 FofaGraph？

在做外部攻击面梳理（ASM）、企业影子资产排查或威胁情报溯源时，安全分析人员经常需要从 **1 个初始线索**（IP、域名、URL、证书或 Favicon）出发，通过多轮交叉查询“滚雪球”还原背后的完整基础设施网络。

传统的表格类测绘工具在面对多跳关联时非常低效，而大型商业图谱平台又过于笨重。**FofaGraph** 基于 **Python (FastAPI) + React + AntV G6 v5** 构建，将 FOFA 全套测绘 API 转化为一张**所见即所得的交互式关系画布**：

* **一键自动多跳溯源（Auto-Pivot）**：输入 1 个起点（或基于画布任意节点），引擎按信号纯度（`Icon > Cert > JARM > ICP > FID > Domain > IP`）自动编排多轮 FOFA 拓线，支持跳数、步数与命中数量上限控制，启动后自动收起至右下角实时流式驱动画布平滑生长。
* **右键多维拓线与查询规模预估**：选中任意 `IP` / `Domain` / `Service` / `Cert` / `Icon` / `JARM` / `ICP` / `ASN` / `FID` 节点，展开前通过 FOFA 统计接口预估命中规模与 Top 分布，按需过滤并节省 F 点消耗。
* **最短关联路径查找（Path Finder）**：按住 `Shift` 依次点击画布上任意两个实体（或在详情抽屉点击寻路），自动计算并高亮它们之间的最短关联路径，快速定位隐藏关联链条。
* **视觉清晰度与噪音过滤**：内置常见 CDN/WAF（Cloudflare、Akamai、Fastly、阿里云/腾讯云边缘等）网段与 ASN 识别、蜜罐过滤、**孤立叶子端口智能折叠聚合簇**（点击可按需展开）及 **悬停 1 跳邻域聚光灯**。
* **URL 主动指纹探针起手**：输入任意目标网址，本地自动提取 DNS 解析 IP、抓取 Favicon 计算 FOFA 同款 MurmurHash3 `icon_hash`（画布直接渲染缩略图）及 TLS X.509 证书元数据。
* **本地账户登录与 SQLite 持久化**：内置 `scrypt` 密码哈希鉴权、首次启动管理员初始化引导与全接口会话保护；所有 API 响应自动本地缓存（默认 24 小时），重复拓线 **0 F 点消耗**。
* **零 Key 实时 6 阶段演示回放**：内置完整脱敏仿真溯源剧本，无需配置 FOFA API Key 即可一键体验全自动多跳溯源全过程。
* **多格式交付与中英双语界面**：内置中英文界面切换，支持导出 **高清 PNG 拓扑图**、**GraphML**（兼容 Gephi / Maltego）、**JSON 全量包** 及 **结构化 Markdown 溯源分析报告**。

---

## 核心功能演示

### 1. 一键 6 阶段自动多跳溯源
> 自动从单点起手 → 主动探针提取 Favicon → 跳过 Cloudflare CDN 噪音 → 穿透定位真实源站 → 证书与 JARM 跨洲际追踪 → 自动高亮完整关联路径。

![一键自动多跳溯源演示](docs/assets/demo-auto-pivot.gif)

### 2. 多布局切换、孤立端口折叠与节点详情抽屉
> 支持力导向 / 层级 / 辐射 / 同心圆 4 种布局一键切换；自动将同一 IP 下的孤立端口折叠为聚合簇；点击核心枢纽查看主机属性、FOFA 快捷拓线与研判笔记。

![交互探索与多布局演示](docs/assets/demo-explore.gif)

### 3. `Shift` 双节点最短关联路径查找
> 按住 `Shift` 依次点击任意两个节点（或在右侧详情抽屉点击「最短路径寻路」），瞬间高亮两者之间的最短关联证据链，按 `Esc` 或点击画布空白处一键恢复全图。

![双节点最短关联路径查找演示](docs/assets/demo-path-finder.gif)

### 4. 多格式报告导出与本地账户登录保护
> 实时预览并一键导出 PNG、Markdown 报告、GraphML 与 JSON；内置本地账户密码登录鉴权，公网或内网部署均安全可控。

![报告导出与账户登录演示](docs/assets/demo-export-auth.gif)

---

## 深度集成的 FOFA API 能力

| FOFA API 端点 | 在 FofaGraph 中的应用场景 | 限流与降级保护 |
| :--- | :--- | :--- |
| `/api/v1/info/my` | 顶部状态栏实时展示会员等级、F 点余额与连通性测试 | 动态适配不同会员等级 |
| `/api/v1/search/stats` | 展开前查询预估（命中总量 + Top 国家/端口分布） | 遵守 1次/5秒 限流 + 自动计数降级兜底 |
| `/api/v1/host/{ip}` | 双击/右键 IP 节点一键拉取主机开放端口、协议与产品栈画像 | 遵守 1次/秒 限流 + 降级兜底 + SQLite 缓存 |
| `/api/v1/search/all` | 常规多维拓线与实体关系抽取 | 字段权限不足时自动平滑降级（完整→指纹→标准→基础） |
| `/api/v1/search/next` | 大体量资产拓线的连续游标分页拉取 | 断点翻页 + 缓存复用 |

---

## 架构概览

```text
FofaGraph
├── backend/fofagraph/
│   ├── app.py            # FastAPI 主服务、鉴权路由与生产态前端静态托管
│   ├── auth.py           # scrypt 密码哈希、会话管理与全接口鉴权守卫
│   ├── fofa_client.py    # 异步 FOFA 全接口客户端（分桶限流、缓存、字段自动降级）
│   ├── pivot_engine.py   # 9 类实体拓线矩阵、命中预估、实体抽取与去重入库
│   ├── auto_pivot.py     # 智能优先级多跳自动溯源引擎（SSE 实时流式推送）
│   ├── probe.py          # URL 主动指纹探针（Favicon MurmurHash3 + TLS X.509 解析）
│   ├── noise_filter.py   # CDN / WAF / 蜜罐识别与高基数提示引擎
│   ├── graph_algo.py     # 最短关联路径 BFS、连通分量与核心枢纽度分析
│   ├── exporter.py       # GraphML / JSON / Markdown 溯源报告生成器
│   ├── database.py       # SQLite 持久化层（用户、会话、工作空间、图谱、缓存、审计）
│   └── demo_data.py      # 6 阶段离线脱敏仿真溯源剧本与 SSE 回放引擎
└── frontend/             # React 18 + TypeScript + Tailwind CSS + AntV G6 v5 + i18n
```

---

## 快速开始

### 方式一：本地开发 / 源码运行

1. **安装后端依赖并启动 API 服务**（Python 3.10+）：
   ```bash
   pip install -r requirements.txt
   PYTHONPATH=backend python -m fofagraph --host 127.0.0.1 --port 8765
   ```

2. **安装前端依赖并启动开发界面**（Node.js 18+）：
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   浏览器访问 `http://localhost:5173`（执行 `npm run build` 后，后端 `http://127.0.0.1:8765` 也会自动托管完整单端口 Web 应用）。

3. **首次初始化与配置 FOFA API Key**：
   * 首次打开页面请按引导创建管理员账号密码（亦可通过 `.env` 预置 `FOFAGRAPH_ADMIN_USER` / `FOFAGRAPH_ADMIN_PASSWORD`）；
   * 登录后点击右上角「设置」，填入你的 FOFA API Key 并点击保存即可；或者直接点击「演示案例」零 Key 体验完整自动溯源回放。

### 方式二：Docker Compose 一键部署

```bash
cp .env.example .env
# 可选：在 .env 中预置 FOFAGRAPH_ADMIN_PASSWORD 与 FOFA_API_KEY
docker compose up -d --build
```
访问 `http://127.0.0.1:8765` 即可使用。

---

## 常用交互快捷键

* **左键点击节点**：在右侧抽屉查看主机详情、证书、属性、标签与笔记。
* **右键点击节点**：唤出 FOFA 多维拓线菜单或以该节点为起点一键自动扩散。
* **点击虚线聚合簇 / 连线文字**：按需展开对应 IP 下折叠的孤立端口服务。
* **双击 IP 节点**：快速触发 `/v1/host` 主机全量端口画像。
* **`Shift` + 依次点击两个节点**：高亮显示两实体之间的最短关联路径（点击空白或按 `Esc` 恢复）。

---

## 合规与免责声明

本项目完全开源且免费（MIT License），不提供任何商业付费版本或有偿服务。  
**FofaGraph 仅限用于合法授权的网络安全研究、企业外部攻击面梳理（ASM）、自身资产暴露面自查及防御性威胁分析。** 使用者须严格遵守所在国家与地区的法律法规，切勿将本工具用于任何未经授权的渗透或恶意活动。

---

## 致谢 (Acknowledgments)

* 特别感谢 **[FOFA 网络空间测绘引擎](https://fofa.info/)** 提供强大、稳定且丰富的网络空间测绘 API 生态支持。
* 感谢 **AntV G6** 与 **FastAPI** 开源社区提供的优秀基础组件。
