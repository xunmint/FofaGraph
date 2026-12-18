from __future__ import annotations

import ipaddress
import re
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

from .database import db
from .fofa_client import FofaAPIError, fofa_client
from .models import (
    EdgeType,
    GraphEdgeOut,
    GraphNodeOut,
    NodeType,
    PivotExecuteRequest,
    PivotExecuteResponse,
    PivotOption,
    PivotPreviewRequest,
    PivotPreviewResponse,
)
from .noise_filter import (
    detect_asn_noise,
    detect_cert_noise,
    detect_high_cardinality_warning,
    detect_ip_noise,
)

DOMAIN_RE = re.compile(r"^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$")
ICP_RE = re.compile(r"^[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼使领][A-Z]?ICP备\d+号(?:-\d+)?$")
JARM_RE = re.compile(r"^[0-9a-fA-F]{62}$")
ICON_HASH_RE = re.compile(r"^-?\d{6,12}$")
ASN_RE = re.compile(r"^(?:AS)?(\d{1,10})$", re.IGNORECASE)


def escape_fofa_val(val: str) -> str:
    return val.replace("\\", "\\\\").replace('"', '\\"').strip()


def infer_node_type(raw_value: str) -> Tuple[NodeType, str]:
    """Automatically infer entity type from user input."""
    val = raw_value.strip()
    if val.startswith(("http://", "https://")):
        parsed = urlparse(val)
        host = parsed.hostname or val
        try:
            ipaddress.ip_address(host)
            return NodeType.SERVICE, val
        except ValueError:
            return NodeType.SERVICE, val

    try:
        ipaddress.ip_address(val)
        return NodeType.IP, val
    except ValueError:
        pass

    if ICP_RE.match(val):
        return NodeType.ICP, val

    if JARM_RE.match(val):
        return NodeType.JARM, val.lower()

    if ICON_HASH_RE.match(val):
        return NodeType.ICON, val

    asn_match = ASN_RE.match(val)
    if asn_match and val.upper().startswith("AS"):
        return NodeType.ASN, f"AS{asn_match.group(1)}"

    if DOMAIN_RE.match(val):
        return NodeType.DOMAIN, val.lower()

    return NodeType.CERT, val


def get_pivot_options(node: GraphNodeOut) -> List[PivotOption]:
    """Return available right-click pivot actions for a given graph node."""
    v = escape_fofa_val(node.value)
    props = node.properties or {}
    options: List[PivotOption] = []

    if node.node_type == NodeType.IP:
        options.append(
            PivotOption(
                action="host_detail",
                title="主机全量画像 (/v1/host)",
                description="拉取该 IP 开放端口、协议、产品指纹与 ASN 聚合详情",
                query=f'ip="{v}"',
                endpoint="host",
            )
        )
        options.append(
            PivotOption(
                action="ip_assets",
                title="展开该 IP 全部服务与绑定域名",
                description="检索 FOFA 中与该 IP 关联的所有 Web/端口记录与证书",
                query=f'ip="{v}"',
                endpoint="search",
            )
        )
        try:
            net = ipaddress.ip_network(f"{node.value}/24", strict=False)
            if isinstance(net, ipaddress.IPv4Network):
                options.append(
                    PivotOption(
                        action="ip_subnet_c",
                        title=f"同 C 段资产测绘 ({net})",
                        description="探测同 /24 网段内暴露的其他邻近资产",
                        query=f'ip="{net}"',
                        endpoint="search",
                    )
                )
        except ValueError:
            pass

    elif node.node_type == NodeType.DOMAIN:
        options.append(
            PivotOption(
                action="domain_subdomains",
                title="展开子域名与关联服务",
                description="按 domain 字段检索主域及全部历史/现网子域名资产",
                query=f'domain="{v}"',
                endpoint="search",
            )
        )
        options.append(
            PivotOption(
                action="domain_cert",
                title="按证书反查同域关联资产",
                description="通过 TLS 证书中包含该域名的资产发现隐藏源站/测试 IP",
                query=f'cert="{v}"',
                endpoint="search",
            )
        )

    elif node.node_type == NodeType.SERVICE:
        title = str(props.get("title") or "").strip()
        if title and len(title) >= 3:
            options.append(
                PivotOption(
                    action="service_same_title",
                    title="按相同页面标题 (Title) 拓线",
                    description=f'检索标题包含 "{title[:32]}" 的同款站点',
                    query=f'title="{escape_fofa_val(title)}"',
                    endpoint="search",
                )
            )
        host_val = str(props.get("host") or node.value)
        parsed = urlparse(host_val if "://" in host_val else f"http://{host_val}")
        hostname = parsed.hostname or ""
        if hostname:
            try:
                ipaddress.ip_address(hostname)
                options.append(
                    PivotOption(
                        action="service_ip_host",
                        title=f"查看所属主机画像 ({hostname})",
                        description="调用 /v1/host 获取该服务所在 IP 的完整端口画像",
                        query=f'ip="{hostname}"',
                        endpoint="host",
                    )
                )
            except ValueError:
                options.append(
                    PivotOption(
                        action="service_domain",
                        title=f"展开所属域名 ({hostname})",
                        description="检索该主机名对应的关联记录",
                        query=f'host="{escape_fofa_val(hostname)}"',
                        endpoint="search",
                    )
                )

    elif node.node_type == NodeType.CERT:
        sn = str(props.get("serial_number") or "").strip()
        org = str(props.get("subject_org") or "").strip()
        cn = str(props.get("subject_cn") or node.value).strip()
        if sn:
            options.append(
                PivotOption(
                    action="cert_by_sn",
                    title="按证书序列号精准反查",
                    description="全网检索使用同一张 TLS 证书的所有服务器",
                    query=f'cert="{escape_fofa_val(sn)}"',
                    endpoint="search",
                )
            )
        if org:
            options.append(
                PivotOption(
                    action="cert_by_org",
                    title=f"按证书组织 ({org[:24]}) 拓线",
                    description="发现同一组织签发证书覆盖的其他业务基础设施",
                    query=f'cert.subject.org="{escape_fofa_val(org)}"',
                    endpoint="search",
                )
            )
        options.append(
            PivotOption(
                action="cert_by_cn",
                title=f"按证书 CN ({cn[:24]}) 拓线",
                description="检索证书主题匹配该 CN 的全部资产",
                query=f'cert.subject.cn="{escape_fofa_val(cn)}"',
                endpoint="search",
            )
        )

    elif node.node_type == NodeType.ICON:
        options.append(
            PivotOption(
                action="icon_hash",
                title="按 Favicon 哈希全网反查",
                description="挖掘全网使用相同网站图标的同源系统/仿冒站",
                query=f'icon_hash="{v}"',
                endpoint="search",
            )
        )

    elif node.node_type == NodeType.JARM:
        options.append(
            PivotOption(
                action="jarm_hash",
                title="按 JARM 指纹拓线",
                description="检索具有相同 TLS 协议栈特征的同源服务端框架/C2",
                query=f'jarm="{v}"',
                endpoint="search",
            )
        )

    elif node.node_type == NodeType.ICP:
        options.append(
            PivotOption(
                action="icp_assets",
                title="按 ICP 备案号展开企业资产",
                description="检索同一备案号下关联的全部域名与对外服务",
                query=f'icp="{v}"',
                endpoint="search",
            )
        )

    elif node.node_type == NodeType.ASN:
        asn_num = v.upper().replace("AS", "").strip()
        options.append(
            PivotOption(
                action="asn_assets",
                title=f"展开 ASN (AS{asn_num}) 资产",
                description="检索该自治系统下的暴露资产（高体量注意加过滤）",
                query=f'asn="{asn_num}"',
                endpoint="search",
            )
        )

    elif node.node_type == NodeType.FID:
        options.append(
            PivotOption(
                action="fid_assets",
                title="按 FOFA FID 特征指纹拓线",
                description="检索匹配相同 FOFA 聚合指纹特征的同源资产",
                query=f'fid="{v}"',
                endpoint="search",
            )
        )

    return options


def build_filtered_query(
    base_query: str,
    exclude_honeypot: bool = True,
    status_200_only: bool = False,
    country: Optional[str] = None,
    extra_filter: str = "",
) -> str:
    parts = [f"({base_query})" if ("||" in base_query or "&&" in base_query) else base_query]
    if exclude_honeypot and "is_honeypot" not in base_query:
        parts.append("is_honeypot=false")
    if status_200_only and "status_code" not in base_query:
        parts.append('status_code="200"')
    if country and country.strip():
        parts.append(f'country="{escape_fofa_val(country.strip().upper())}"')
    if extra_filter and extra_filter.strip():
        parts.append(f"({extra_filter.strip()})")
    return " && ".join(parts)


def resolve_pivot_action(node: GraphNodeOut, action: str) -> PivotOption:
    options = get_pivot_options(node)
    for opt in options:
        if opt.action == action:
            return opt
    if options:
        return options[0]
    raise ValueError(f"节点类型 {node.node_type.value} 不支持拓线动作 {action}")


async def preview_pivot(workspace_id: str, req: PivotPreviewRequest) -> PivotPreviewResponse:
    node = db.get_node(workspace_id, req.node_id)
    if not node:
        raise ValueError("目标节点不存在")

    opt = resolve_pivot_action(node, req.action)
    if opt.endpoint == "host":
        return PivotPreviewResponse(
            node_id=node.id,
            action=opt.action,
            query=opt.query,
            endpoint="host",
            estimated_total=1,
            risk_level="safe",
            risk_message="调用 /v1/host 主机聚合接口，精准获取单 IP 全量端口与产品栈画像，无爆图风险。",
            noise_warning=node.noise_reason if node.is_noise else "",
            cached=False,
        )

    final_query = build_filtered_query(
        opt.query,
        exclude_honeypot=req.exclude_honeypot,
        status_200_only=req.status_200_only,
        country=req.country,
        extra_filter=req.extra_filter,
    )

    stats_data, cached = await fofa_client.search_stats(
        query=final_query,
        fields="country,port,title,server",
        workspace_id=workspace_id,
    )

    estimated_total = int(stats_data.get("size", 0))
    risk_level, risk_message = detect_high_cardinality_warning(estimated_total, node.node_type.value)
    aggs = stats_data.get("aggs") or {}

    def _norm_agg(items: Any) -> List[Dict[str, Any]]:
        if not isinstance(items, list):
            return []
        result = []
        for item in items[:8]:
            if isinstance(item, dict):
                result.append({"name": str(item.get("name") or item.get("name_code") or "-"), "count": int(item.get("count", 0))})
        return result

    return PivotPreviewResponse(
        node_id=node.id,
        action=opt.action,
        query=final_query,
        endpoint="search",
        estimated_total=estimated_total,
        risk_level=risk_level,
        risk_message=risk_message,
        noise_warning=node.noise_reason if node.is_noise else "",
        top_countries=_norm_agg(aggs.get("countries") or aggs.get("country")),
        top_ports=_norm_agg(aggs.get("ports") or aggs.get("port")),
        top_titles=_norm_agg(aggs.get("titles") or aggs.get("title")),
        top_servers=_norm_agg(aggs.get("servers") or aggs.get("server")),
        cached=cached,
    )


def _extract_cert_meta(record: Dict[str, Any]) -> Tuple[str, str, str, str]:
    """Extract (subject_cn, subject_org, issuer_org, serial_number) from FOFA record."""
    cn = str(record.get("certs_subject_cn") or record.get("cert.subject.cn") or "").strip()
    org = str(record.get("certs_subject_org") or record.get("cert.subject.org") or "").strip()
    issuer = str(record.get("certs_issuer_org") or record.get("cert.issuer.org") or "").strip()
    raw_cert = str(record.get("cert") or "")
    sn = ""

    if raw_cert:
        if not cn:
            m_cn = re.search(r"Subject:.*?CN=([^,\n/]+)", raw_cert, re.IGNORECASE | re.DOTALL)
            if m_cn:
                cn = m_cn.group(1).strip()
        if not org:
            m_org = re.search(r"Subject:.*?O=([^,\n/]+)", raw_cert, re.IGNORECASE | re.DOTALL)
            if m_org:
                org = m_org.group(1).strip()
        if not issuer:
            m_iss = re.search(r"Issuer:.*?O=([^,\n/]+)", raw_cert, re.IGNORECASE | re.DOTALL)
            if m_iss:
                issuer = m_iss.group(1).strip()
        m_sn = re.search(r"Serial Number:\s*([0-9a-fA-F:]+)", raw_cert, re.IGNORECASE)
        if m_sn:
            sn = m_sn.group(1).strip()

    return cn, org, issuer, sn


def _normalize_service_url(record: Dict[str, Any]) -> str:
    host = str(record.get("host") or "").strip()
    ip = str(record.get("ip") or "").strip()
    port = str(record.get("port") or "").strip()
    protocol = str(record.get("protocol") or "").strip().lower()

    if host.startswith(("http://", "https://")):
        return host
    if host:
        if protocol in ("http", "https"):
            return f"{protocol}://{host}"
        if protocol:
            return f"{protocol}://{host}"
        return f"https://{host}" if port == "443" else f"http://{host}"
    if ip and port:
        proto = protocol or ("https" if port == "443" else "tcp")
        return f"{proto}://{ip}:{port}"
    return ip or host


def ingest_fofa_records(
    workspace_id: str,
    records: List[Dict[str, Any]],
    source_query: str,
    anchor_node: Optional[GraphNodeOut] = None,
) -> Tuple[List[GraphNodeOut], List[GraphEdgeOut]]:
    """Transform FOFA search result rows into deduplicated graph nodes & edges."""
    added_nodes_map: Dict[str, GraphNodeOut] = {}
    added_edges_map: Dict[str, GraphEdgeOut] = {}

    def _track_node(node: GraphNodeOut, created: bool) -> GraphNodeOut:
        if created or node.id not in added_nodes_map:
            added_nodes_map[node.id] = node
        return node

    def _track_edge(edge: Optional[GraphEdgeOut], created: bool) -> None:
        if edge and (created or edge.id not in added_edges_map):
            added_edges_map[edge.id] = edge

    for rec in records:
        ip = str(rec.get("ip") or "").strip()
        port = str(rec.get("port") or "").strip()
        protocol = str(rec.get("protocol") or "").strip()
        domain = str(rec.get("domain") or "").strip().lower()
        title = str(rec.get("title") or "").strip()
        server = str(rec.get("server") or "").strip()
        country = str(rec.get("country_name") or "").strip()
        city = str(rec.get("city") or "").strip()
        asn_raw = str(rec.get("as_number") or "").strip()
        asn_org = str(rec.get("as_organization") or "").strip()
        icp = str(rec.get("icp") or "").strip()
        jarm = str(rec.get("jarm") or "").strip()
        icon_hash = str(rec.get("icon_hash") or "").strip()
        fid = str(rec.get("fid") or "").strip()
        product = rec.get("product") or ""
        status_code = str(rec.get("status_code") or "").strip()
        service_url = _normalize_service_url(rec)

        ip_node: Optional[GraphNodeOut] = None
        domain_node: Optional[GraphNodeOut] = None
        service_node: Optional[GraphNodeOut] = None

        # 1. IP Node
        if ip:
            is_noise, noise_reason = detect_ip_noise(ip, asn=asn_raw, org=asn_org)
            ip_node, c = db.upsert_node(
                workspace_id=workspace_id,
                node_type=NodeType.IP,
                value=ip,
                label=ip,
                properties={
                    "country": country,
                    "city": city,
                    "asn": f"AS{asn_raw}" if asn_raw and not asn_raw.upper().startswith("AS") else asn_raw,
                    "org": asn_org,
                },
                is_noise=is_noise,
                noise_reason=noise_reason,
                source_query=source_query,
            )
            _track_node(ip_node, c)

        # 2. Domain Node
        if domain and domain != ip:
            domain_node, c = db.upsert_node(
                workspace_id=workspace_id,
                node_type=NodeType.DOMAIN,
                value=domain,
                label=domain,
                properties={"icp": icp},
                source_query=source_query,
            )
            _track_node(domain_node, c)
            if ip_node:
                e, ec = db.upsert_edge(workspace_id, domain_node.id, ip_node.id, EdgeType.RESOLVES_TO, "解析至")
                _track_edge(e, ec)

        # 3. Service Node
        if service_url:
            short_title = f" · {title[:22]}" if title else ""
            svc_label = f"{service_url}{short_title}"
            service_node, c = db.upsert_node(
                workspace_id=workspace_id,
                node_type=NodeType.SERVICE,
                value=service_url,
                label=svc_label,
                properties={
                    "host": rec.get("host") or service_url,
                    "ip": ip,
                    "port": port,
                    "protocol": protocol,
                    "title": title,
                    "server": server,
                    "status_code": status_code,
                    "product": product,
                    "country": country,
                },
                source_query=source_query,
            )
            _track_node(service_node, c)
            if ip_node:
                e, ec = db.upsert_edge(
                    workspace_id,
                    ip_node.id,
                    service_node.id,
                    EdgeType.EXPOSES,
                    f":{port}" if port else "暴露服务",
                )
                _track_edge(e, ec)
            elif domain_node:
                e, ec = db.upsert_edge(workspace_id, domain_node.id, service_node.id, EdgeType.EXPOSES, "托管服务")
                _track_edge(e, ec)

        pivot_owner = service_node or ip_node or domain_node

        # 4. Cert Node
        cn, cert_org, issuer_org, cert_sn = _extract_cert_meta(rec)
        if cn or cert_org or cert_sn:
            cert_val = cert_sn or cn or cert_org
            cert_label = cn or cert_org or f"Cert:{cert_sn[:12]}"
            c_noise, c_reason = detect_cert_noise(cn, cert_org)
            cert_node, c = db.upsert_node(
                workspace_id=workspace_id,
                node_type=NodeType.CERT,
                value=cert_val,
                label=cert_label,
                properties={
                    "subject_cn": cn,
                    "subject_org": cert_org,
                    "issuer_org": issuer_org,
                    "serial_number": cert_sn,
                },
                is_noise=c_noise,
                noise_reason=c_reason,
                source_query=source_query,
            )
            _track_node(cert_node, c)
            if pivot_owner:
                e, ec = db.upsert_edge(workspace_id, pivot_owner.id, cert_node.id, EdgeType.USES_CERT, "使用证书")
                _track_edge(e, ec)

        # 5. Icon Node
        if icon_hash and icon_hash not in ("0", "None"):
            icon_node, c = db.upsert_node(
                workspace_id=workspace_id,
                node_type=NodeType.ICON,
                value=icon_hash,
                label=f"Icon {icon_hash}",
                properties={"icon_hash": icon_hash},
                source_query=source_query,
            )
            _track_node(icon_node, c)
            if pivot_owner:
                e, ec = db.upsert_edge(workspace_id, pivot_owner.id, icon_node.id, EdgeType.HAS_ICON, "网站图标")
                _track_edge(e, ec)

        # 6. JARM Node
        if jarm and jarm != "00000000000000000000000000000000000000000000000000000000000000":
            jarm_node, c = db.upsert_node(
                workspace_id=workspace_id,
                node_type=NodeType.JARM,
                value=jarm,
                label=f"JARM {jarm[:12]}…",
                properties={"jarm": jarm},
                source_query=source_query,
            )
            _track_node(jarm_node, c)
            if pivot_owner:
                e, ec = db.upsert_edge(workspace_id, pivot_owner.id, jarm_node.id, EdgeType.HAS_JARM, "TLS指纹")
                _track_edge(e, ec)

        # 7. FID Node
        if fid:
            fid_node, c = db.upsert_node(
                workspace_id=workspace_id,
                node_type=NodeType.FID,
                value=fid,
                label=f"FID {fid[:12]}…",
                properties={"fid": fid},
                source_query=source_query,
            )
            _track_node(fid_node, c)
            if pivot_owner:
                e, ec = db.upsert_edge(workspace_id, pivot_owner.id, fid_node.id, EdgeType.MATCHES_FID, "指纹聚合")
                _track_edge(e, ec)

        # 8. ICP Node
        if icp:
            icp_node, c = db.upsert_node(
                workspace_id=workspace_id,
                node_type=NodeType.ICP,
                value=icp,
                label=icp,
                properties={"icp": icp},
                source_query=source_query,
            )
            _track_node(icp_node, c)
            target_for_icp = domain_node or service_node or ip_node
            if target_for_icp:
                e, ec = db.upsert_edge(workspace_id, target_for_icp.id, icp_node.id, EdgeType.REGISTERED_BY, "备案归属")
                _track_edge(e, ec)

        # 9. ASN Node
        if asn_raw:
            asn_val = f"AS{asn_raw}" if not asn_raw.upper().startswith("AS") else asn_raw.upper()
            a_noise, a_reason = detect_asn_noise(asn_val, asn_org)
            asn_node, c = db.upsert_node(
                workspace_id=workspace_id,
                node_type=NodeType.ASN,
                value=asn_val,
                label=f"{asn_val} {asn_org[:20]}".strip(),
                properties={"asn": asn_val, "org": asn_org},
                is_noise=a_noise,
                noise_reason=a_reason,
                source_query=source_query,
            )
            _track_node(asn_node, c)
            if ip_node:
                e, ec = db.upsert_edge(workspace_id, ip_node.id, asn_node.id, EdgeType.BELONGS_TO_ASN, "所属ASN")
                _track_edge(e, ec)

        # Anchor linkage fallback when pivoting from a C-subnet or custom seed
        if anchor_node and ip_node and anchor_node.id != ip_node.id:
            if anchor_node.node_type == NodeType.IP and anchor_node.value != ip_node.value:
                e, ec = db.upsert_edge(workspace_id, anchor_node.id, ip_node.id, EdgeType.SAME_SUBNET, "同C段")
                _track_edge(e, ec)

    return list(added_nodes_map.values()), list(added_edges_map.values())


def ingest_host_detail(
    workspace_id: str,
    host_data: Dict[str, Any],
    source_query: str,
) -> Tuple[List[GraphNodeOut], List[GraphEdgeOut]]:
    """Ingest /api/v1/host/{ip}?detail=true response into the graph."""
    added_nodes: Dict[str, GraphNodeOut] = {}
    added_edges: Dict[str, GraphEdgeOut] = {}

    ip = str(host_data.get("ip") or host_data.get("host") or "").strip()
    if not ip:
        return [], []

    ports_raw = host_data.get("ports") or []
    asn_raw = str(host_data.get("asn") or "").strip()
    org = str(host_data.get("org") or "").strip()
    country = str(host_data.get("country_name") or "").strip()
    products = host_data.get("product") or []
    categories = host_data.get("category") or []
    protocols = host_data.get("protocol") or []

    is_noise, noise_reason = detect_ip_noise(
        ip,
        asn=asn_raw,
        org=org,
        port_count=len(ports_raw) if isinstance(ports_raw, list) else 0,
    )

    ip_node, _ = db.upsert_node(
        workspace_id=workspace_id,
        node_type=NodeType.IP,
        value=ip,
        label=ip,
        properties={
            "country": country,
            "asn": f"AS{asn_raw}" if asn_raw and not asn_raw.upper().startswith("AS") else asn_raw,
            "org": org,
            "open_ports_count": len(ports_raw) if isinstance(ports_raw, list) else 0,
            "products": products,
            "categories": categories,
            "protocols": protocols,
            "update_time": host_data.get("update_time", ""),
            "host_detail_loaded": True,
        },
        is_noise=is_noise,
        noise_reason=noise_reason,
        source_query=source_query,
    )
    added_nodes[ip_node.id] = ip_node

    if asn_raw:
        asn_val = f"AS{asn_raw}" if not asn_raw.upper().startswith("AS") else asn_raw.upper()
        a_noise, a_reason = detect_asn_noise(asn_val, org)
        asn_node, _ = db.upsert_node(
            workspace_id=workspace_id,
            node_type=NodeType.ASN,
            value=asn_val,
            label=f"{asn_val} {org[:20]}".strip(),
            properties={"asn": asn_val, "org": org},
            is_noise=a_noise,
            noise_reason=a_reason,
            source_query=source_query,
        )
        added_nodes[asn_node.id] = asn_node
        e, _ = db.upsert_edge(workspace_id, ip_node.id, asn_node.id, EdgeType.BELONGS_TO_ASN, "所属ASN")
        if e:
            added_edges[e.id] = e

    # Cap individual port service expansion to 40 on canvas to protect readability
    for port_entry in (ports_raw[:40] if isinstance(ports_raw, list) else []):
        if isinstance(port_entry, dict):
            port_num = str(port_entry.get("port") or "")
            proto = str(port_entry.get("protocol") or "tcp").lower()
            p_products = port_entry.get("products") or []
            prod_names = [
                p.get("product", "") if isinstance(p, dict) else str(p)
                for p in p_products
            ]
            svc_val = f"{proto}://{ip}:{port_num}"
            svc_label = f"{proto}://{ip}:{port_num}" + (f" · {prod_names[0]}" if prod_names else "")
            svc_node, _ = db.upsert_node(
                workspace_id=workspace_id,
                node_type=NodeType.SERVICE,
                value=svc_val,
                label=svc_label,
                properties={
                    "ip": ip,
                    "port": port_num,
                    "protocol": proto,
                    "products": prod_names,
                    "update_time": port_entry.get("update_time", ""),
                },
                source_query=source_query,
            )
            added_nodes[svc_node.id] = svc_node
            e, _ = db.upsert_edge(workspace_id, ip_node.id, svc_node.id, EdgeType.EXPOSES, f":{port_num}")
            if e:
                added_edges[e.id] = e
        else:
            port_num = str(port_entry)
            svc_val = f"tcp://{ip}:{port_num}"
            svc_node, _ = db.upsert_node(
                workspace_id=workspace_id,
                node_type=NodeType.SERVICE,
                value=svc_val,
                label=svc_val,
                properties={"ip": ip, "port": port_num, "protocol": "tcp"},
                source_query=source_query,
            )
            added_nodes[svc_node.id] = svc_node
            e, _ = db.upsert_edge(workspace_id, ip_node.id, svc_node.id, EdgeType.EXPOSES, f":{port_num}")
            if e:
                added_edges[e.id] = e

    return list(added_nodes.values()), list(added_edges.values())


async def execute_pivot(workspace_id: str, req: PivotExecuteRequest) -> PivotExecuteResponse:
    node = db.get_node(workspace_id, req.node_id)
    if not node:
        raise ValueError("目标节点不存在")

    opt = resolve_pivot_action(node, req.action)

    if opt.endpoint == "host":
        target_ip = node.value
        if node.node_type == NodeType.SERVICE:
            host_str = str(node.properties.get("host") or node.value)
            parsed = urlparse(host_str if "://" in host_str else f"http://{host_str}")
            target_ip = parsed.hostname or node.value

        try:
            host_data, cached = await fofa_client.host_detail(
                host=target_ip,
                detail=True,
                workspace_id=workspace_id,
                force_refresh=req.force_refresh,
            )
            nodes, edges = ingest_host_detail(workspace_id, host_data, source_query=f"host:{target_ip}")
            ports_count = len(host_data.get("ports") or [])
            return PivotExecuteResponse(
                query=f"host:{target_ip}",
                endpoint="host",
                fetched_records=ports_count,
                total_available=ports_count,
                added_nodes=nodes,
                added_edges=edges,
                cached=cached,
                warnings=[],
            )
        except FofaAPIError:
            fallback_query = f'ip="{escape_fofa_val(target_ip)}"'
            records, total, cached, warnings = await fofa_client.search_assets(
                query=fallback_query,
                size=min(req.size, 100),
                full=req.full,
                use_next=False,
                workspace_id=workspace_id,
                force_refresh=req.force_refresh,
            )
            nodes, edges = ingest_fofa_records(
                workspace_id=workspace_id,
                records=records,
                source_query=fallback_query,
                anchor_node=node,
            )
            warnings.insert(0, "当前 API 端点暂不支持 /v1/host 聚合接口，已自动降级为 ip 查询完成端口画像。")
            return PivotExecuteResponse(
                query=fallback_query,
                endpoint="search/all (host fallback)",
                fetched_records=len(records),
                total_available=total,
                added_nodes=nodes,
                added_edges=edges,
                cached=cached,
                warnings=warnings,
            )

    final_query = build_filtered_query(
        opt.query,
        exclude_honeypot=req.exclude_honeypot,
        status_200_only=req.status_200_only,
        country=req.country,
        extra_filter=req.extra_filter,
    )

    records, total, cached, warnings = await fofa_client.search_assets(
        query=final_query,
        size=req.size,
        full=req.full,
        use_next=req.use_next,
        workspace_id=workspace_id,
        force_refresh=req.force_refresh,
    )

    nodes, edges = ingest_fofa_records(
        workspace_id=workspace_id,
        records=records,
        source_query=final_query,
        anchor_node=node,
    )

    return PivotExecuteResponse(
        query=final_query,
        endpoint="search/next" if req.use_next else "search/all",
        fetched_records=len(records),
        total_available=total,
        added_nodes=nodes,
        added_edges=edges,
        cached=cached,
        warnings=warnings,
    )
