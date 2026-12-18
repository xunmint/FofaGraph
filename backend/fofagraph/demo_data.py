from __future__ import annotations

import base64
from typing import Dict

from .database import db
from .models import EdgeType, NodeType, WorkspaceOut


def _svg_data_url(bg: str, fg: str, letter: str) -> str:
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">'
        f'<rect width="64" height="64" rx="14" fill="{bg}"/>'
        f'<text x="32" y="42" font-family="Arial,sans-serif" font-size="30" font-weight="700" '
        f'text-anchor="middle" fill="{fg}">{letter}</text></svg>'
    )
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode("utf-8")).decode("ascii")


def create_demo_workspace() -> WorkspaceOut:
    """
    Create a realistic, fully sanitized offline threat-hunting & ASM correlation graph
    so users can explore FofaGraph immediately without configuring a FOFA API key.
    """
    ws = db.create_workspace(
        name="演示案例：跨境仿冒基础设施同源溯源",
        description="离线仿真案例：从 1 个可疑登录域名出发，绕过 CDN 噪音节点，通过 Favicon 哈希、TLS 证书组织名与 JARM 指纹还原背后隐藏的同源源站与管理集群。",
    )

    icon_svg = _svg_data_url("#0ea5e9", "#ffffff", "A")
    admin_icon_svg = _svg_data_url("#ef4444", "#ffffff", "M")

    nodes_spec = [
        # Core seed domain & CDN noise
        (
            "d_seed",
            NodeType.DOMAIN,
            "sso-portal.aurora-pay-demo.net",
            "sso-portal.aurora-pay-demo.net",
            {"note_hint": "初始可疑线索域名"},
            ["初始线索", "可疑登录页"],
            "从邮件告警中提取的可疑仿冒 SSO 登录入口，前端套用了 Cloudflare CDN。",
            False,
            "",
            'domain="aurora-pay-demo.net"',
        ),
        (
            "ip_cdn",
            NodeType.IP,
            "104.21.48.192",
            "104.21.48.192",
            {"country": "United States", "asn": "AS13335", "org": "Cloudflare, Inc.", "open_ports_count": 4},
            ["CDN代理"],
            "Cloudflare 共享边缘 IP，不可直接按 IP 反查（否则会爆出大量无关站点）。",
            True,
            "共享 CDN/WAF 节点 (Cloudflare CDN/WAF)",
            'domain="aurora-pay-demo.net"',
        ),
        (
            "asn_cf",
            NodeType.ASN,
            "AS13335",
            "AS13335 Cloudflare, Inc.",
            {"asn": "AS13335", "org": "Cloudflare, Inc."},
            [],
            "",
            True,
            "大型云/CDN 自治系统 (Cloudflare CDN/WAF)",
            'domain="aurora-pay-demo.net"',
        ),
        (
            "svc_seed",
            NodeType.SERVICE,
            "https://sso-portal.aurora-pay-demo.net",
            "https://sso-portal.aurora-pay-demo.net · Aurora SSO Login",
            {"ip": "104.21.48.192", "port": "443", "protocol": "https", "title": "Aurora SSO Login", "server": "cloudflare", "status_code": "200", "product": "Cloudflare"},
            ["钓鱼前端"],
            "通过主动探针提取到独特的自定义 Favicon 哈希 -1482930174。",
            False,
            "",
            "probe:https://sso-portal.aurora-pay-demo.net",
        ),
        # Pivot 1: Favicon hash reveals real origin server!
        (
            "icon_sso",
            NodeType.ICON,
            "-1482930174",
            "Icon -1482930174",
            {"icon_hash": "-1482930174", "icon_data_url": icon_svg},
            ["关键枢轴"],
            "独有登录页图标，FOFA 全网仅命中 4 条记录，直接穿透 CDN 定位真实源站！",
            False,
            "",
            "probe:https://sso-portal.aurora-pay-demo.net",
        ),
        (
            "svc_origin1",
            NodeType.SERVICE,
            "https://45.142.212.68:8443",
            "https://45.142.212.68:8443 · Aurora SSO Login",
            {"ip": "45.142.212.68", "port": "8443", "protocol": "https", "title": "Aurora SSO Login", "server": "openresty", "status_code": "200", "country": "Singapore"},
            ["真实源站"],
            "未套 CDN 直接暴露在 8443 端口的真实源站服务。",
            False,
            "",
            'icon_hash="-1482930174" && is_honeypot=false',
        ),
        (
            "ip_origin1",
            NodeType.IP,
            "45.142.212.68",
            "45.142.212.68",
            {"country": "Singapore", "city": "Singapore", "asn": "AS209854", "org": "Stark Industries Solutions Ltd", "open_ports_count": 5, "products": ["OpenResty", "OpenSSH", "Redis"], "host_detail_loaded": True},
            ["核心源站", "已做Host画像"],
            "通过 /v1/host 画像发现同机还开放了 9090 端口管理控制台和 22 端口。",
            False,
            "",
            'icon_hash="-1482930174" && is_honeypot=false',
        ),
        # Pivot 2: Custom TLS certificate reveals sister domain & second origin
        (
            "cert_aurora",
            NodeType.CERT,
            "891402385910283746192",
            "*.aurora-ops-internal.demo",
            {"subject_cn": "*.aurora-ops-internal.demo", "subject_org": "Aurora FinOps Group", "issuer_org": "ZeroSSL", "serial_number": "891402385910283746192"},
            ["同源证书"],
            "8443 源站返回了内部泛域名证书，暴露出组织名 Aurora FinOps Group。",
            False,
            "",
            'icon_hash="-1482930174" && is_honeypot=false',
        ),
        (
            "svc_origin2",
            NodeType.SERVICE,
            "https://45.142.212.91:443",
            "https://45.142.212.91:443 · Aurora API Gateway",
            {"ip": "45.142.212.91", "port": "443", "protocol": "https", "title": "Aurora API Gateway", "server": "openresty", "status_code": "200", "country": "Singapore"},
            ["关联API节点"],
            "通过证书组织名反查出的同 C 段后端 API 网关。",
            False,
            "",
            'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
        ),
        (
            "ip_origin2",
            NodeType.IP,
            "45.142.212.91",
            "45.142.212.91",
            {"country": "Singapore", "city": "Singapore", "asn": "AS209854", "org": "Stark Industries Solutions Ltd", "open_ports_count": 3},
            ["同C段集群"],
            "",
            False,
            "",
            'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
        ),
        (
            "d_sister",
            NodeType.DOMAIN,
            "pay-verify.aurora-client-demo.org",
            "pay-verify.aurora-client-demo.org",
            {},
            ["同批次仿冒域"],
            "同一团伙注册的第二个仿冒支付域名，指向 45.142.212.91。",
            False,
            "",
            'cert.subject.org="Aurora FinOps Group" && is_honeypot=false',
        ),
        # Pivot 3: Host detail on Origin 1 exposes admin panel + JARM -> leads to backup C2/admin server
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
            {"icon_hash": "629481023", "icon_data_url": admin_icon_svg},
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
            ["定制框架指纹"],
            "该管理控制台使用定制 Go TLS 指纹，通过 JARM 反查出位于法兰克福的备用控制节点。",
            False,
            "",
            "host:45.142.212.68",
        ),
        (
            "svc_admin2",
            NodeType.SERVICE,
            "https://185.220.101.44:9090",
            "https://185.220.101.44:9090 · Ops Console Backup",
            {"ip": "185.220.101.44", "port": "9090", "protocol": "https", "title": "Ops Console Backup", "server": "Go-http-server", "status_code": "200", "country": "Germany"},
            ["欧洲备用控制节点"],
            "跨洲际关联发现的备用运营面板，同时命中相同 JARM 和后台 Icon。",
            False,
            "",
            'jarm="2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"',
        ),
        (
            "ip_origin3",
            NodeType.IP,
            "185.220.101.44",
            "185.220.101.44",
            {"country": "Germany", "city": "Frankfurt", "asn": "AS209854", "org": "Stark Industries Solutions Ltd", "open_ports_count": 2},
            ["备用节点"],
            "虽然物理位置在德国，但与新加坡源站同属一个防弹主机商 ASN。",
            False,
            "",
            'jarm="2ad2ad0002ad2ad22c42d42d000000faabb8fd156aa8b4d8a37853e1063261"',
        ),
        (
            "asn_infra",
            NodeType.ASN,
            "AS209854",
            "AS209854 Stark Industries",
            {"asn": "AS209854", "org": "Stark Industries Solutions Ltd"},
            ["共性基础设施ASN"],
            "3 台核心源站/控制节点全部集中托管在该 ASN 下，构成强同源证据链。",
            False,
            "",
            'cert.subject.org="Aurora FinOps Group"',
        ),
        (
            "fid_panel",
            NodeType.FID,
            "qP7sL9xK2vR4mN8w",
            "FID qP7sL9xK2vR4…",
            {"fid": "qP7sL9xK2vR4mN8w"},
            ["FOFA聚合指纹"],
            "",
            False,
            "",
            'icon_hash="-1482930174" && is_honeypot=false',
        ),
    ]

    id_map: Dict[str, str] = {}
    for key, ntype, val, label, props, tags, note, is_noise, reason, src_q in nodes_spec:
        node, _ = db.upsert_node(
            workspace_id=ws.id,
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
            db.update_node(ws.id, node.id, {"note": note})
        id_map[key] = node.id

    edges_spec = [
        ("d_seed", "ip_cdn", EdgeType.RESOLVES_TO, "解析至"),
        ("ip_cdn", "asn_cf", EdgeType.BELONGS_TO_ASN, "所属ASN"),
        ("ip_cdn", "svc_seed", EdgeType.EXPOSES, ":443"),
        ("svc_seed", "icon_sso", EdgeType.HAS_ICON, "网站图标"),
        ("svc_origin1", "icon_sso", EdgeType.HAS_ICON, "相同图标"),
        ("ip_origin1", "svc_origin1", EdgeType.EXPOSES, ":8443"),
        ("ip_origin1", "svc_admin1", EdgeType.EXPOSES, ":9090"),
        ("ip_origin1", "asn_infra", EdgeType.BELONGS_TO_ASN, "所属ASN"),
        ("svc_origin1", "cert_aurora", EdgeType.USES_CERT, "使用证书"),
        ("svc_origin1", "fid_panel", EdgeType.MATCHES_FID, "指纹聚合"),
        ("svc_origin2", "cert_aurora", EdgeType.USES_CERT, "相同证书"),
        ("svc_origin2", "fid_panel", EdgeType.MATCHES_FID, "指纹聚合"),
        ("ip_origin2", "svc_origin2", EdgeType.EXPOSES, ":443"),
        ("ip_origin2", "asn_infra", EdgeType.BELONGS_TO_ASN, "所属ASN"),
        ("ip_origin1", "ip_origin2", EdgeType.SAME_SUBNET, "同C段"),
        ("d_sister", "ip_origin2", EdgeType.RESOLVES_TO, "解析至"),
        ("svc_admin1", "jarm_ops", EdgeType.HAS_JARM, "TLS指纹"),
        ("svc_admin1", "icon_admin", EdgeType.HAS_ICON, "后台图标"),
        ("svc_admin2", "jarm_ops", EdgeType.HAS_JARM, "相同JARM"),
        ("svc_admin2", "icon_admin", EdgeType.HAS_ICON, "相同图标"),
        ("ip_origin3", "svc_admin2", EdgeType.EXPOSES, ":9090"),
        ("ip_origin3", "asn_infra", EdgeType.BELONGS_TO_ASN, "所属ASN"),
    ]

    for s_key, t_key, etype, elabel in edges_spec:
        db.upsert_edge(ws.id, id_map[s_key], id_map[t_key], etype, elabel)

    return db.get_workspace(ws.id) or ws
