from __future__ import annotations

import asyncio
import base64
import json
from typing import Any, AsyncIterator, Dict, List, Tuple

from .database import db
from .models import EdgeType, NodeType, WorkspaceOut


def _svg_data_url(bg: str, fg: str, letter: str) -> str:
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">'
        f'<rect width="64" height="64" rx="14" fill="{bg}"/>'
        f'<text x="32" y="42" font-family="Inter,Arial,sans-serif" font-size="30" font-weight="700" '
        f'text-anchor="middle" fill="{fg}">{letter}</text></svg>'
    )
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode("utf-8")).decode("ascii")


def _build_demo_stages() -> List[Dict[str, Any]]:
    """
    6-stage realistic threat-hunting & ASM correlation script covering all 9 entity types,
    CDN noise skipping, pre-check explosion guardrail, /v1/host port expansion (demonstrating
    leaf port folding), certificate/ICP/JARM/FID cross-region pivoting, and final path highlight.
    """
    icon_sso = _svg_data_url("#0284c7", "#ffffff", "A")
    icon_admin = _svg_data_url("#e11d48", "#ffffff", "M")

    return [
        {
            "stage": 1,
            "depth": 0,
            "title": "URL 主动指纹探针起手",
            "running_msg": "[阶段 1/6 · 主动探针] 正在访问 sso-portal.aurora-pay-demo.net，提取 DNS、Favicon 哈希与前端特征…",
            "done_msg": "[阶段 1/6 · 探针完成] 解析到 Cloudflare 边缘 IP (104.21.48.192)，成功提取独有 Favicon 哈希 -1482930174",
            "query": "probe:https://sso-portal.aurora-pay-demo.net",
            "pre_logs": [],
            "nodes": [
                (
                    "d_seed",
                    NodeType.DOMAIN,
                    "sso-portal.aurora-pay-demo.net",
                    "sso-portal.aurora-pay-demo.net",
                    {"category": "Suspected Phishing SSO"},
                    ["初始线索"],
                    "从告警中提取的可疑仿冒登录域名，前端套用 Cloudflare 隐藏源站。",
                    False,
                    "",
                    "probe:https://sso-portal.aurora-pay-demo.net",
                ),
                (
                    "ip_cdn",
                    NodeType.IP,
                    "104.21.48.192",
                    "104.21.48.192",
                    {"country": "United States", "asn": "AS13335", "org": "Cloudflare, Inc."},
                    ["CDN边缘"],
                    "Cloudflare 共享代理节点，已自动标记为噪音防止误展开。",
                    True,
                    "共享 CDN/WAF 节点 (Cloudflare CDN/WAF)",
                    "probe:https://sso-portal.aurora-pay-demo.net",
                ),
                (
                    "asn_cf",
                    NodeType.ASN,
                    "AS13335",
                    "AS13335 Cloudflare",
                    {"asn": "AS13335", "org": "Cloudflare, Inc."},
                    [],
                    "",
                    True,
                    "大型云/CDN 自治系统 (Cloudflare CDN/WAF)",
                    "probe:https://sso-portal.aurora-pay-demo.net",
                ),
                (
                    "svc_seed",
                    NodeType.SERVICE,
                    "https://sso-portal.aurora-pay-demo.net",
                    "https://sso-portal.aurora-pay-demo.net · Aurora SSO",
                    {"ip": "104.21.48.192", "port": "443", "protocol": "https", "title": "Aurora SSO Login", "server": "cloudflare", "status_code": "200"},
                    ["仿冒入口"],
                    "",
                    False,
                    "",
                    "probe:https://sso-portal.aurora-pay-demo.net",
                ),
                (
                    "icon_sso",
                    NodeType.ICON,
                    "-1482930174",
                    "Icon -1482930174",
                    {"icon_hash": "-1482930174", "icon_data_url": icon_sso},
                    ["穿透枢轴"],
                    "定制化登录页 Favicon 哈希，可绕过 CDN 直接全网反查真实源站。",
                    False,
                    "",
                    "probe:https://sso-portal.aurora-pay-demo.net",
                ),
            ],
            "edges": [
                ("d_seed", "ip_cdn", EdgeType.RESOLVES_TO, "解析至"),
                ("ip_cdn", "asn_cf", EdgeType.BELONGS_TO_ASN, "所属ASN"),
                ("ip_cdn", "svc_seed", EdgeType.EXPOSES, ":443"),
                ("svc_seed", "icon_sso", EdgeType.HAS_ICON, "Favicon"),
            ],
        },
        {
            "stage": 2,
            "depth": 1,
            "title": "绕过 CDN：按 Favicon 哈希定位真实源站",
            "running_msg": "[阶段 2/6 · 第 1 跳] 预检 [Icon] -1482930174 → 命中 4 条（安全），正在展开真实源站…",
            "done_msg": "[阶段 2/6 · 第 1 跳] 穿透 CDN 成功！定位新加坡真实源站 45.142.212.68:8443，捕获内部 TLS 证书与 FOFA FID",
            "query": 'icon_hash="-1482930174" && is_honeypot=false',
            "pre_logs": [
                ("skipped", "跳过噪音节点 [IP] 104.21.48.192（共享 CDN/WAF 节点，避免展开爆图）"),
                ("skipped", "跳过噪音节点 [ASN] AS13335（大型云/CDN 自治系统）"),
            ],
            "nodes": [
                (
                    "ip_origin1",
                    NodeType.IP,
                    "45.142.212.68",
                    "45.142.212.68",
                    {"country": "Singapore", "city": "Singapore", "asn": "AS209854", "org": "Stark Industries Solutions Ltd"},
                    ["真实源站"],
                    "未套 CDN 直接暴露在 8443 端口的真实源站服务器。",
                    False,
                    "",
                    'icon_hash="-1482930174" && is_honeypot=false',
                ),
                (
                    "svc_origin1",
                    NodeType.SERVICE,
                    "https://45.142.212.68:8443",
                    "https://45.142.212.68:8443 · Aurora SSO",
                    {"ip": "45.142.212.68", "port": "8443", "protocol": "https", "title": "Aurora SSO Login", "server": "openresty", "status_code": "200", "country": "Singapore"},
                    ["源站入口"],
                    "",
                    False,
                    "",
                    'icon_hash="-1482930174" && is_honeypot=false',
                ),
                (
                    "cert_aurora",
                    NodeType.CERT,
                    "891402385910283746192",
                    "*.aurora-ops-internal.demo",
                    {"subject_cn": "*.aurora-ops-internal.demo", "subject_org": "Aurora FinOps Group", "issuer_org": "ZeroSSL", "serial_number": "891402385910283746192"},
                    ["同源证书"],
                    "源站 8443 端口返回了内部泛域名证书，泄露了组织名称 Aurora FinOps Group。",
                    False,
                    "",
                    'icon_hash="-1482930174" && is_honeypot=false',
                ),
                (
                    "fid_panel",
                    NodeType.FID,
                    "qP7sL9xK2vR4mN8w",
                    "FID qP7sL9xK2vR4…",
                    {"fid": "qP7sL9xK2vR4mN8w"},
                    ["聚合指纹"],
                    "",
                    False,
                    "",
                    'icon_hash="-1482930174" && is_honeypot=false',
                ),
                (
                    "asn_infra",
                    NodeType.ASN,
                    "AS209854",
                    "AS209854 Stark Industries",
                    {"asn": "AS209854", "org": "Stark Industries Solutions Ltd"},
                    ["核心机房ASN"],
                    "",
                    False,
                    "",
                    'icon_hash="-1482930174" && is_honeypot=false',
                ),
            ],
            "edges": [
                ("ip_origin1", "svc_origin1", EdgeType.EXPOSES, ":8443"),
                ("svc_origin1", "icon_sso", EdgeType.HAS_ICON, "相同图标"),
                ("svc_origin1", "cert_aurora", EdgeType.USES_CERT, "使用证书"),
                ("svc_origin1", "fid_panel", EdgeType.MATCHES_FID, "匹配FID"),
                ("ip_origin1", "asn_infra", EdgeType.BELONGS_TO_ASN, "所属ASN"),
            ],
        },
        {
            "stage": 3,
            "depth": 2,
            "title": "源站全量主机画像（/v1/host）发现隐藏后台",
            "running_msg": "[阶段 3/6 · 第 2 跳] 正在调用 /v1/host/45.142.212.68 拉取源站全量开放端口与组件栈…",
            "done_msg": "[阶段 3/6 · 第 2 跳] 源站开放 6 个端口，发现高危 9090 运营管理控制台及定制 Go JARM 指纹（孤立端口已自动折叠）",
            "query": "host:45.142.212.68",
            "pre_logs": [],
            "nodes": [
                (
                    "svc_admin1",
                    NodeType.SERVICE,
                    "https://45.142.212.68:9090",
                    "https://45.142.212.68:9090 · Ops Console v2",
                    {"ip": "45.142.212.68", "port": "9090", "protocol": "https", "title": "Ops Console v2", "server": "Go-http-server", "status_code": "200"},
                    ["高危后台"],
                    "源站 9090 端口暴露的运营管理控制台。",
                    False,
                    "",
                    "host:45.142.212.68",
                ),
                (
                    "icon_admin",
                    NodeType.ICON,
                    "629481023",
                    "Icon 629481023",
                    {"icon_hash": "629481023", "icon_data_url": icon_admin},
                    [],
                    "",
                    False,
                    "",
                    "host:45.142.212.68",
                ),
                (
                    "jarm_ops",
                    NodeType.JARM,
                    "2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261",
                    "JARM 2ad2ad0002ad…",
                    {"jarm": "2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"},
                    ["定制TLS栈"],
                    "9090 后台使用的定制 Go TLS 指纹，极适合跨地域关联同款控制端。",
                    False,
                    "",
                    "host:45.142.212.68",
                ),
                # 4 isolated leaf ports on ip_origin1 to showcase smart leaf port folding!
                ("svc_o1_ssh", NodeType.SERVICE, "ssh://45.142.212.68:22", "ssh://45.142.212.68:22", {"ip": "45.142.212.68", "port": "22", "protocol": "ssh", "products": ["OpenSSH"]}, [], "", False, "", "host:45.142.212.68"),
                ("svc_o1_redis", NodeType.SERVICE, "redis://45.142.212.68:6379", "redis://45.142.212.68:6379", {"ip": "45.142.212.68", "port": "6379", "protocol": "redis", "products": ["Redis"]}, [], "", False, "", "host:45.142.212.68"),
                ("svc_o1_prom", NodeType.SERVICE, "http://45.142.212.68:9100", "http://45.142.212.68:9100", {"ip": "45.142.212.68", "port": "9100", "protocol": "http", "title": "Node Exporter"}, [], "", False, "", "host:45.142.212.68"),
                ("svc_o1_grpc", NodeType.SERVICE, "tcp://45.142.212.68:50051", "tcp://45.142.212.68:50051", {"ip": "45.142.212.68", "port": "50051", "protocol": "grpc"}, [], "", False, "", "host:45.142.212.68"),
            ],
            "edges": [
                ("ip_origin1", "svc_admin1", EdgeType.EXPOSES, ":9090"),
                ("svc_admin1", "icon_admin", EdgeType.HAS_ICON, "后台图标"),
                ("svc_admin1", "jarm_ops", EdgeType.HAS_JARM, "TLS指纹"),
                ("ip_origin1", "svc_o1_ssh", EdgeType.EXPOSES, ":22"),
                ("ip_origin1", "svc_o1_redis", EdgeType.EXPOSES, ":6379"),
                ("ip_origin1", "svc_o1_prom", EdgeType.EXPOSES, ":9100"),
                ("ip_origin1", "svc_o1_grpc", EdgeType.EXPOSES, ":50051"),
            ],
        },
        {
            "stage": 4,
            "depth": 2,
            "title": "按证书组织与备案维度横向拓线",
            "running_msg": '[阶段 4/6 · 第 2 跳] 预检 [Cert] cert.subject.org="Aurora FinOps Group" → 命中 14 条（安全），正在展开同源集群…',
            "done_msg": "[阶段 4/6 · 第 2 跳] 挖出同 C 段 API 网关 45.142.212.91、两个同批次仿冒域名及关联测试备案资产",
            "query": 'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
            "pre_logs": [
                ("skipped", '防爆拦截：[ASN] AS209854 命中 48,920 条，超过防爆阈值 500，已自动跳过'),
            ],
            "nodes": [
                (
                    "ip_origin2",
                    NodeType.IP,
                    "45.142.212.91",
                    "45.142.212.91",
                    {"country": "Singapore", "city": "Singapore", "asn": "AS209854", "org": "Stark Industries Solutions Ltd"},
                    ["同C段集群"],
                    "与主源站位于同一 /24 网段的后端 API 网关。",
                    False,
                    "",
                    'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
                ),
                (
                    "svc_origin2",
                    NodeType.SERVICE,
                    "https://45.142.212.91:443",
                    "https://45.142.212.91:443 · Aurora API Gateway",
                    {"ip": "45.142.212.91", "port": "443", "protocol": "https", "title": "Aurora API Gateway", "server": "openresty", "status_code": "200"},
                    [],
                    "",
                    False,
                    "",
                    'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
                ),
                (
                    "d_sister1",
                    NodeType.DOMAIN,
                    "pay-verify.aurora-client-demo.org",
                    "pay-verify.aurora-client-demo.org",
                    {},
                    ["同批仿冒域"],
                    "与初始钓鱼站共享同一套后端证书与 FID 指纹的关联域名。",
                    False,
                    "",
                    'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
                ),
                (
                    "d_sister2",
                    NodeType.DOMAIN,
                    "auth-gw.aurora-client-demo.org",
                    "auth-gw.aurora-client-demo.org",
                    {"icp": "沪ICP备2026000001号-2"},
                    ["影子接口域"],
                    "",
                    False,
                    "",
                    'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
                ),
                (
                    "icp_demo",
                    NodeType.ICP,
                    "沪ICP备2026000001号-2",
                    "沪ICP备2026000001号-2",
                    {"icp": "沪ICP备2026000001号-2"},
                    ["疑似套牌备案"],
                    "",
                    False,
                    "",
                    'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
                ),
                # 3 leaf ports on ip_origin2
                ("svc_o2_80", NodeType.SERVICE, "http://45.142.212.91:80", "http://45.142.212.91:80", {"ip": "45.142.212.91", "port": "80", "protocol": "http"}, [], "", False, "", 'cert.subject.org="Aurora FinOps Group"'),
                ("svc_o2_8080", NodeType.SERVICE, "http://45.142.212.91:8080", "http://45.142.212.91:8080", {"ip": "45.142.212.91", "port": "8080", "protocol": "http", "title": "Swagger UI"}, [], "", False, "", 'cert.subject.org="Aurora FinOps Group"'),
                ("svc_o2_22", NodeType.SERVICE, "ssh://45.142.212.91:22", "ssh://45.142.212.91:22", {"ip": "45.142.212.91", "port": "22", "protocol": "ssh"}, [], "", False, "", 'cert.subject.org="Aurora FinOps Group"'),
            ],
            "edges": [
                ("ip_origin2", "svc_origin2", EdgeType.EXPOSES, ":443"),
                ("svc_origin2", "cert_aurora", EdgeType.USES_CERT, "相同证书"),
                ("svc_origin2", "fid_panel", EdgeType.MATCHES_FID, "匹配FID"),
                ("ip_origin2", "asn_infra", EdgeType.BELONGS_TO_ASN, "所属ASN"),
                ("ip_origin1", "ip_origin2", EdgeType.SAME_SUBNET, "同C段"),
                ("d_sister1", "ip_origin2", EdgeType.RESOLVES_TO, "解析至"),
                ("d_sister2", "ip_origin2", EdgeType.RESOLVES_TO, "解析至"),
                ("d_sister2", "icp_demo", EdgeType.REGISTERED_BY, "备案归属"),
                ("ip_origin2", "svc_o2_80", EdgeType.EXPOSES, ":80"),
                ("ip_origin2", "svc_o2_8080", EdgeType.EXPOSES, ":8080"),
                ("ip_origin2", "svc_o2_22", EdgeType.EXPOSES, ":22"),
            ],
        },
        {
            "stage": 5,
            "depth": 3,
            "title": "跨洲际追踪：按 JARM 与后台图标定位备用控制端",
            "running_msg": "[阶段 5/6 · 第 3 跳] 预检 [JARM] 2ad2ad0002ad… → 命中 9 条（安全），正在跨地域追踪同源控制节点…",
            "done_msg": "[阶段 5/6 · 第 3 跳] 发现德国法兰克福备用控制节点 185.220.101.44 与香港中转节点 103.149.248.19，全部收敛于 AS209854！",
            "query": 'jarm="2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"',
            "pre_logs": [],
            "nodes": [
                (
                    "ip_origin3",
                    NodeType.IP,
                    "185.220.101.44",
                    "185.220.101.44",
                    {"country": "Germany", "city": "Frankfurt", "asn": "AS209854", "org": "Stark Industries Solutions Ltd"},
                    ["欧洲备用控制端"],
                    "虽然物理位于法兰克福，但共享同一套定制 JARM、后台图标及 ASN，构成强同源证据链。",
                    False,
                    "",
                    'jarm="2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"',
                ),
                (
                    "svc_admin2",
                    NodeType.SERVICE,
                    "https://185.220.101.44:9090",
                    "https://185.220.101.44:9090 · Ops Console Backup",
                    {"ip": "185.220.101.44", "port": "9090", "protocol": "https", "title": "Ops Console Backup", "server": "Go-http-server", "status_code": "200", "country": "Germany"},
                    ["备用控制台"],
                    "",
                    False,
                    "",
                    'jarm="2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"',
                ),
                (
                    "ip_relay_hk",
                    NodeType.IP,
                    "103.149.248.19",
                    "103.149.248.19",
                    {"country": "Hong Kong", "city": "Hong Kong", "asn": "AS209854", "org": "Stark Industries Solutions Ltd"},
                    ["香港中转"],
                    "亚太回源中转节点，同时命中后台 JARM 指纹与核心 ASN。",
                    False,
                    "",
                    'jarm="2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"',
                ),
                (
                    "svc_relay_hk",
                    NodeType.SERVICE,
                    "https://103.149.248.19:8443",
                    "https://103.149.248.19:8443 · Edge Relay",
                    {"ip": "103.149.248.19", "port": "8443", "protocol": "https", "title": "Edge Relay", "server": "Go-http-server", "status_code": "200", "country": "Hong Kong"},
                    [],
                    "",
                    False,
                    "",
                    'jarm="2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"',
                ),
            ],
            "edges": [
                ("ip_origin3", "svc_admin2", EdgeType.EXPOSES, ":9090"),
                ("svc_admin2", "jarm_ops", EdgeType.HAS_JARM, "相同JARM"),
                ("svc_admin2", "icon_admin", EdgeType.HAS_ICON, "相同图标"),
                ("ip_origin3", "asn_infra", EdgeType.BELONGS_TO_ASN, "所属ASN"),
                ("ip_relay_hk", "svc_relay_hk", EdgeType.EXPOSES, ":8443"),
                ("svc_relay_hk", "jarm_ops", EdgeType.HAS_JARM, "相同JARM"),
                ("ip_relay_hk", "asn_infra", EdgeType.BELONGS_TO_ASN, "所属ASN"),
            ],
        },
        {
            "stage": 6,
            "depth": 3,
            "title": "证据链收敛与最短路径归因",
            "running_msg": "[阶段 6/6 · 证据归因] 正在计算从初始钓鱼入口到欧洲备用控制端的完整最短关联证据链…",
            "done_msg": "[阶段 6/6 · 溯源完毕] 全网共关联 27 个实体、31 条关系，自动高亮「绕过 CDN → 源站 → 欧洲控制端」核心证据链！",
            "query": "",
            "pre_logs": [],
            "nodes": [],
            "edges": [],
        },
    ]


def _ingest_stage(
    workspace_id: str,
    stage: Dict[str, Any],
    id_map: Dict[str, str],
) -> Tuple[int, int]:
    added_n = 0
    added_e = 0
    for key, ntype, val, label, props, tags, note, is_noise, reason, src_q in stage["nodes"]:
        node, created = db.upsert_node(
            workspace_id=workspace_id,
            node_type=ntype,
            value=val,
            label=label,
            properties=props,
            tags=tags,
            is_noise=is_noise,
            noise_reason=reason,
            source_query=src_q,
        )
        if note:
            db.update_node(workspace_id, node.id, {"note": note})
        id_map[key] = node.id
        if created:
            added_n += 1

    for s_key, t_key, etype, elabel in stage["edges"]:
        if s_key in id_map and t_key in id_map:
            _, created = db.upsert_edge(workspace_id, id_map[s_key], id_map[t_key], etype, elabel)
            if created:
                added_e += 1
    return added_n, added_e


def create_demo_workspace() -> WorkspaceOut:
    """Create the complete offline simulation workspace instantly."""
    ws = db.create_workspace(
        name="演示案例：跨境仿冒基础设施同源溯源",
        description="离线仿真案例：从 1 个套用 CDN 的可疑域名出发，经由 Favicon、/v1/host、TLS 证书与 JARM 跨洲际还原整套关联基础设施。",
    )
    id_map: Dict[str, str] = {}
    for stage in _build_demo_stages():
        _ingest_stage(ws.id, stage, id_map)
    return db.get_workspace(ws.id) or ws


def _sse(event: str, payload: Dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


async def run_demo_playback_stream(speed: str = "normal") -> AsyncIterator[str]:
    """
    Stream the full 6-stage autonomous pivoting walkthrough step-by-step via SSE,
    allowing users & reviewers to watch the graph grow live without needing a FOFA key.
    """
    delay_pre = 0.35 if speed == "fast" else (0.0 if speed == "instant" else 0.85)
    delay_step = 0.65 if speed == "fast" else (0.0 if speed == "instant" else 1.65)

    ws = db.create_workspace(
        name="自动溯源演示：跨境仿冒基础设施",
        description="实时回放：从 1 个可疑登录域名出发，自动绕过 CDN 噪音与防爆拦截，3 跳还原跨洲际同源基础设施网络。",
    )
    stages = _build_demo_stages()
    id_map: Dict[str, str] = {}

    yield _sse(
        "workspace_created",
        {
            "workspace": ws.model_dump(),
            "total_stages": len(stages),
            "message": "已创建演示工作空间，正在启动 6 阶段全自动多跳溯源演示…",
        },
    )

    for stage in stages:
        s_num = stage["stage"]
        for pre_status, pre_msg in stage.get("pre_logs", []):
            if delay_pre > 0:
                await asyncio.sleep(delay_pre * 0.6)
            yield _sse("log", {"stage": s_num, "status": pre_status, "message": pre_msg})

        yield _sse(
            "log",
            {
                "stage": s_num,
                "status": "running",
                "title": stage["title"],
                "message": stage["running_msg"],
            },
        )

        if delay_pre > 0:
            await asyncio.sleep(delay_pre)

        added_n, added_e = _ingest_stage(ws.id, stage, id_map)

        yield _sse(
            "step_done",
            {
                "stage": s_num,
                "total_stages": len(stages),
                "title": stage["title"],
                "status": "success",
                "message": stage["done_msg"],
                "query": stage.get("query", ""),
                "added_nodes": added_n,
                "added_edges": added_e,
                "refresh_graph": added_n > 0 or added_e > 0,
            },
        )

        if delay_step > 0 and s_num < len(stages):
            await asyncio.sleep(delay_step)

    yield _sse(
        "complete",
        {
            "workspace_id": ws.id,
            "highlight_source_id": id_map.get("d_seed"),
            "highlight_target_id": id_map.get("ip_origin3"),
            "message": "演示完成！已自动高亮从初始仿冒域名穿透 CDN 至欧洲备用控制端的完整关联证据链。",
        },
    )
