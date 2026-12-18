from __future__ import annotations

import ipaddress
from typing import Iterable, Tuple

# Known CDN / WAF / shared edge ASNs (frequently cause graph explosion if pivoted blindly)
CDN_ASNS = {
    "13335": "Cloudflare CDN/WAF",
    "20940": "Akamai CDN",
    "16625": "Akamai Technologies",
    "54113": "Fastly CDN",
    "16509": "Amazon CloudFront / AWS Edge",
    "19551": "Imperva / Incapsula WAF",
    "30148": "Sucuri WAF",
    "15133": "Edgio / Edgecast CDN",
    "22822": "Limelight / Edgio CDN",
    "132203": "Tencent Cloud Edge",
    "45102": "Alibaba Cloud Edge",
    "37963": "Alibaba Cloud Hangzhou",
    "24429": "Alibaba Taobao CDN",
    "45090": "Tencent Cloud China",
    "136907": "Huawei Cloud",
    "133119": "Wangsu / ChinaNetCenter CDN",
    "55990": "Huawei Cloud CDN",
    "396982": "Google Cloud Edge",
}

CDN_ORG_KEYWORDS = (
    "cloudflare",
    "akamai",
    "fastly",
    "cloudfront",
    "incapsula",
    "imperva",
    "sucuri",
    "wangsu",
    "chinanetcenter",
    "cdnetworks",
    "stackpath",
    "bunnyway",
    "g-core",
    "edgecast",
    "qiniu",
    "upyun",
    "baishan",
    "yunjiasu",
)

CDN_CIDRS = [
    ipaddress.ip_network(cidr)
    for cidr in (
        "103.21.244.0/22",
        "103.22.200.0/22",
        "103.31.4.0/22",
        "104.16.0.0/13",
        "104.24.0.0/14",
        "108.162.192.0/18",
        "131.0.72.0/22",
        "141.101.64.0/18",
        "162.158.0.0/15",
        "172.64.0.0/13",
        "173.245.48.0/20",
        "188.114.96.0/20",
        "190.93.240.0/20",
        "197.234.240.0/22",
        "198.41.128.0/17",
        "151.101.0.0/16",  # Fastly
        "23.32.0.0/11",    # Akamai
    )
]

GENERIC_CERT_SUBJECTS = (
    "cloudflare",
    "sni.cloudflaressl.com",
    "cloudfront.net",
    "akamaized.net",
    "fastly.net",
    "default",
    "localhost",
    "example.com",
    "nginx",
    "kubernetes ingress",
    "traefik default cert",
    "plesk",
    "cpanel",
    "self-signed",
)


def detect_ip_noise(
    ip: str,
    asn: str = "",
    org: str = "",
    port_count: int = 0,
    is_honeypot: bool = False,
) -> Tuple[bool, str]:
    """Identify whether an IP belongs to CDN/WAF edge infrastructure or a likely honeypot."""
    if is_honeypot:
        return True, "FOFA 标记为蜜罐节点 (Honeypot)"

    if port_count >= 40:
        return True, f"异常开放 {port_count} 个端口，疑似蜜罐或全端口反射节点"

    asn_clean = str(asn or "").upper().replace("AS", "").strip()
    if asn_clean in CDN_ASNS and any(k in (org or "").lower() for k in ("cdn", "cloudflare", "akamai", "fastly", "incapsula", "sucuri", "wangsu")):
        return True, f"共享 CDN/WAF 节点 ({CDN_ASNS[asn_clean]})"
    if asn_clean in {"13335", "20940", "16625", "54113", "19551", "30148"}:
        return True, f"共享 CDN/WAF 节点 ({CDN_ASNS[asn_clean]})"

    org_lower = (org or "").lower()
    for kw in CDN_ORG_KEYWORDS:
        if kw in org_lower:
            return True, f"疑似 CDN/边缘代理组织 ({org})"

    try:
        addr = ipaddress.ip_address(ip)
        if isinstance(addr, ipaddress.IPv4Address):
            for net in CDN_CIDRS:
                if addr in net:
                    return True, f"命中常见 CDN 网段 ({net})"
    except ValueError:
        pass

    return False, ""


def detect_cert_noise(subject_cn: str = "", subject_org: str = "") -> Tuple[bool, str]:
    """Detect shared CDN or generic default certificates that would cause graph explosion."""
    combined = f"{subject_cn} {subject_org}".lower()
    for kw in GENERIC_CERT_SUBJECTS:
        if kw in combined:
            return True, f"通用/共享证书特征 ({kw})，展开可能产生大量无关资产"
    return False, ""


def detect_asn_noise(asn: str, org: str = "") -> Tuple[bool, str]:
    asn_clean = str(asn or "").upper().replace("AS", "").strip()
    if asn_clean in CDN_ASNS:
        return True, f"大型云/CDN 自治系统 ({CDN_ASNS[asn_clean]})"
    org_lower = (org or "").lower()
    for kw in CDN_ORG_KEYWORDS:
        if kw in org_lower:
            return True, f"大型 CDN/边缘网络 ({org})"
    return False, ""


def detect_high_cardinality_warning(estimated_total: int, node_type: str) -> Tuple[str, str]:
    """Classify pivot explosion risk based on estimated total result count."""
    if estimated_total >= 10000:
        return (
            "danger",
            f"高爆风险：命中约 {estimated_total:,} 条资产！该 {node_type} 极可能是公共模板、共享证书或 CDN 节点，建议添加过滤条件并严格限制拉取数量。",
        )
    if estimated_total >= 500:
        return (
            "warning",
            f"中等体量：命中约 {estimated_total:,} 条资产。建议限定拉取条数或叠加国家/状态码/时间过滤，以节省 F 点并保持画布清晰。",
        )
    if estimated_total == 0:
        return ("safe", "当前条件下未命中任何资产，可尝试放宽过滤条件或勾选“搜索全部历史数据”。")
    return ("safe", f"体量健康：命中 {estimated_total:,} 条资产，适合直接展开分析。")


def summarize_noise_nodes(nodes: Iterable[dict]) -> int:
    return sum(1 for n in nodes if n.get("is_noise"))
