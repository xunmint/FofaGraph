# FofaGraph

**开源、本地优先的 FOFA 关联图谱与基础设施溯源工作台**  
*Interactive FOFA Asset Correlation Graph & Infrastructure Pivoting Workbench*

[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](LICENSE)
[![Python](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](pyproject.toml)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688.svg)](backend/fofagraph/app.py)
[![AntV G6](https://img.shields.io/badge/Graph-AntV%20G6%20v5-7c3aed.svg)](frontend/package.json)

[English Documentation](README_EN.md)

---

## 为什么做 FofaGraph？

在做外部攻击面梳理（ASM）、企业影子资产排查或威胁情报溯源时，安全分析人员经常需要从 **1 个初始线索**（IP、域名、URL、证书或 Favicon）出发，通过多轮交叉查询“滚雪球”还原背后的完整基础设施网络。

传统的表格类测绘工具在面对多跳关联时非常低效，而大型商业图谱平台又过于笨重。**FofaGraph** 基于 **Python (FastAPI) + React + AntV G6 v5** 构建，将 FOFA 全套测绘 API 转化为一张**所见即所得的交互式关系画布**：

* **一键智能自动多跳溯源（Auto-Pivot）**：输入 1 个起点（或基于画布任意节点），引擎按信号纯度（`Icon > Cert > JARM > ICP > Domain > IP`）自动编排多轮 FOFA 拓线，内置最大跳数、步数预算、CDN 跳过与单维度防爆拦截护栏，并通过 SSE 实时流式驱动画布动态生长。
* **右键多维拓线（One-Click Pivot）**：选中任意 `IP` / `Domain` / `Service` / `Cert` / `Icon` / `JARM` / `ICP` / `ASN` / `FID` 节点，右键一键向 FOFA 展开关联实体，自动去重合并。
* **展开前防爆预检与 F 点管家（Quota Guard）**：拓线前自动调用 `/v1/search/stats` 预估命中规模与 Top 分布，提前拦截公共模板或泛解析导致的高爆风险，并支持按需限定条数与叠加过滤语法。
* **CDN / 蜜罐噪音自动治理**：内置常见 CDN/WAF（Cloudflare、Akamai、Fastly、阿里云/腾讯云边缘等）网段与 ASN 规则库及蜜罐识别，自动标记并支持一键隐藏噪音节点。
* **URL 主动指纹探针起手**：输入任意目标网址，本地自动提取 DNS 解析 IP、抓取 Favicon 计算 FOFA 同款 MurmurHash3 `icon_hash`（并在画布直接渲染真实缩略图）及 TLS X.509 证书元数据，一键开启全网反查。
* **最短关联路径高亮（Path Finder）**：按住 `Shift` 依次点击画布上任意两个看似无关的实体，自动计算并高亮它们之间的最短关联链路。
* **本地 SQLite 持久化与智能缓存**：多项目空间管理、分析师标签与 Markdown 笔记留存；所有 API 响应自动缓存（默认 24 小时），重复拓线 **0 F 点消耗**，附带完整 API 审计日志。
* **零 Key 离线演示模式**：首次启动自动内置一份脱敏仿真溯源案例，无需配置 FOFA API Key 即可体验完整图谱交互。
* **多格式专业交付**：支持导出 **高清 PNG 拓扑图**、**GraphML**（兼容 Gephi / Maltego）、**JSON 全量包** 以及 **结构化 Markdown 溯源分析报告**。

---

## 深度集成的 FOFA API 能力

| FOFA API 端点 | 在 FofaGraph 中的应用场景 | 限流与降级保护 |
| :--- | :--- | :--- |
| `/api/v1/info/my` | 顶部状态栏实时展示会员等级、F 点余额与连通性测试 | 动态适配不同会员等级 |
| `/api/v1/search/stats` | 展开前防爆预检（预估命中量 + Top 国家/端口分布） | 遵守 1次/5秒 限流 + 自动降级计数兜底 |
| `/api/v1/host/{ip}` | 双击/右键 IP 节点一键拉取主机开放端口、协议与产品栈画像 | 遵守 1次/秒 限流 + SQLite 缓存 |
| `/api/v1/search/all` | 常规多维拓线与实体关系抽取 | 字段权限不足时自动平滑降级（完整→标准→基础） |
| `/api/v1/search/next` | 大体量资产拓线的连续游标分页拉取 | 断点翻页 + 缓存复用 |

---

## 架构概览

```text
FofaGraph
├── backend/fofagraph/
│   ├── app.py            # FastAPI 主服务与生产态前端静态托管
│   ├── fofa_client.py    # 异步 FOFA 全接口客户端（分桶限流、缓存、字段自动降级）
│   ├── pivot_engine.py   # 9 类实体拓线矩阵、防爆预检、实体抽取与去重入库
│   ├── probe.py          # URL 主动指纹探针（Favicon MurmurHash3 + TLS X.509 解析）
│   ├── noise_filter.py   # CDN / WAF / 蜜罐识别与高基数风险评级引擎
│   ├── graph_algo.py     # 最短关联路径 BFS、连通分量与核心枢纽度分析
│   ├── exporter.py       # GraphML / JSON / Markdown 溯源报告生成器
│   ├── database.py       # SQLite 持久化层（工作空间、图谱、缓存、审计、配置）
│   └── demo_data.py      # 离线脱敏仿真溯源案例
└── frontend/             # React 18 + TypeScript + Tailwind CSS + AntV G6 v5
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
   浏览器访问 `http://localhost:5173`（若已执行 `npm run build`，后端 `http://127.0.0.1:8765` 也会自动托管完整单端口 Web 应用）。

3. **配置 FOFA API Key**：
   * 点击页面右上角「设置」，填入你的 FOFA API Key（亦支持自定义兼容接口的 API Base URL），点击保存即可；
   * 或直接复制 `.env.example` 为 `.env` 并填写 `FOFA_API_KEY`。

### 方式二：Docker Compose 一键部署

```bash
cp .env.example .env
# 可选：在 .env 中填入 FOFA_API_KEY，或在 Web 界面中动态配置
docker compose up -d --build
```
访问 `http://127.0.0.1:8765` 即可使用。

---

## 常用交互快捷键

* **左键点击节点**：在右侧抽屉查看主机详情、证书、属性、标签与笔记。
* **右键点击节点**：唤出 FOFA 多维拓线菜单（带展开前防爆预检）。
* **双击 IP 节点**：快速触发 `/v1/host` 主机全量端口画像。
* **`Shift` + 依次点击两个节点**：高亮显示两实体之间的最短关联路径。

---

## 合规与免责声明

本项目完全开源且免费（MIT License），不提供任何商业付费版本或有偿服务。  
**FofaGraph 仅限用于合法授权的网络安全研究、企业外部攻击面梳理（ASM）、自身资产暴露面自查及防御性威胁分析。** 使用者须严格遵守所在国家与地区的法律法规，切勿将本工具用于任何未经授权的渗透或恶意活动。

---

## 致谢 (Acknowledgments)

* 特别感谢 **[FOFA 网络空间测绘引擎](https://fofa.info/)** 提供强大、稳定且丰富的网络空间测绘 API 生态支持。
* 感谢 **AntV G6** 与 **FastAPI** 开源社区提供的优秀基础组件。
