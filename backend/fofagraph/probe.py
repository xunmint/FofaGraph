from __future__ import annotations

import asyncio
import base64
import ipaddress
import re
import socket
import ssl
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urljoin, urlparse

import httpx
import mmh3
from cryptography import x509
from cryptography.x509.oid import NameOID

from .database import db
from .models import EdgeType, GraphEdgeOut, GraphNodeOut, NodeType
from .noise_filter import detect_cert_noise, detect_ip_noise

TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)
ICON_LINK_RE = re.compile(
    r'<link[^>]+rel=["\'][^"\']*icon[^"\']*["\'][^>]*href=["\']([^"\']+)["\']',
    re.IGNORECASE,
)
ICON_LINK_ALT_RE = re.compile(
    r'<link[^>]+href=["\']([^"\']+)["\'][^>]*rel=["\'][^"\']*icon[^"\']*["\']',
    re.IGNORECASE,
)


def compute_fofa_icon_hash(raw_bytes: bytes) -> str:
    """Compute FOFA-compatible MurmurHash3 icon_hash (using RFC2045 base64 with newlines)."""
    b64 = base64.encodebytes(raw_bytes)
    return str(mmh3.hash(b64))


def _fetch_tls_cert_sync(hostname: str, port: int, timeout: float) -> Optional[Dict[str, Any]]:
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    try:
        with socket.create_connection((hostname, port), timeout=timeout) as sock:
            with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                der = ssock.getpeercert(binary_form=True)
                if not der:
                    return None
                cert = x509.load_der_x509_certificate(der)
                subject_cn = _get_name_attr(cert.subject, NameOID.COMMON_NAME)
                subject_org = _get_name_attr(cert.subject, NameOID.ORGANIZATION_NAME)
                issuer_org = _get_name_attr(cert.issuer, NameOID.ORGANIZATION_NAME)
                issuer_cn = _get_name_attr(cert.issuer, NameOID.COMMON_NAME)
                sans: List[str] = []
                try:
                    ext = cert.extensions.get_extension_for_class(x509.SubjectAlternativeName)
                    sans = list(ext.value.get_values_for_type(x509.DNSName))
                except x509.ExtensionNotFound:
                    pass
                return {
                    "subject_cn": subject_cn,
                    "subject_org": subject_org,
                    "issuer_org": issuer_org or issuer_cn,
                    "serial_number": str(cert.serial_number),
                    "not_before": cert.not_valid_before_utc.isoformat(),
                    "not_after": cert.not_valid_after_utc.isoformat(),
                    "sans": sans[:20],
                }
    except Exception:
        return None


def _get_name_attr(name: x509.Name, oid: x509.ObjectIdentifier) -> str:
    attrs = name.get_attributes_for_oid(oid)
    return str(attrs[0].value) if attrs else ""


def _resolve_ip_sync(hostname: str) -> str:
    try:
        ipaddress.ip_address(hostname)
        return hostname
    except ValueError:
        pass
    try:
        return socket.gethostbyname(hostname)
    except Exception:
        return ""


async def probe_target_url(
    workspace_id: str,
    raw_url: str,
    timeout: float = 10.0,
) -> Dict[str, Any]:
    """
    Actively probe a target URL to extract its resolved IP, HTTP Title/Server,
    Favicon (FOFA icon_hash + inline base64 preview), and TLS Certificate metadata,
    then ingest them as a rich starting seed cluster on the canvas.
    """
    url = raw_url.strip()
    if not url.startswith(("http://", "https://")):
        url = f"https://{url}"

    parsed = urlparse(url)
    hostname = parsed.hostname or ""
    if not hostname:
        raise ValueError("无法解析目标 URL 中的主机名")
    port = parsed.port or (443 if parsed.scheme == "https" else 80)

    resolved_ip = await asyncio.to_thread(_resolve_ip_sync, hostname)
    cert_info = None
    if parsed.scheme == "https" or port == 443:
        cert_info = await asyncio.to_thread(_fetch_tls_cert_sync, hostname, port, timeout)

    title = ""
    server_header = ""
    status_code = ""
    icon_hash = ""
    icon_data_url = ""
    warnings: List[str] = []

    headers = {
        "User-Agent": "Mozilla/5.0 (compatible; FofaGraph-Probe/0.4; +https://github.com/fofagraph)"
    }
    try:
        async with httpx.AsyncClient(timeout=timeout, verify=False, follow_redirects=True, headers=headers) as client:
            resp = await client.get(url)
            status_code = str(resp.status_code)
            server_header = resp.headers.get("server", "")
            html = resp.text[:200000]
            m_title = TITLE_RE.search(html)
            if m_title:
                title = re.sub(r"\s+", " ", m_title.group(1)).strip()[:120]

            # Locate favicon URL
            icon_href = ""
            m_icon = ICON_LINK_RE.search(html) or ICON_LINK_ALT_RE.search(html)
            if m_icon:
                icon_href = m_icon.group(1).strip()
            favicon_url = urljoin(str(resp.url), icon_href or "/favicon.ico")

            try:
                ico_resp = await client.get(favicon_url)
                if ico_resp.status_code == 200 and ico_resp.content:
                    icon_hash = compute_fofa_icon_hash(ico_resp.content)
                    if len(ico_resp.content) <= 65536:
                        mime = ico_resp.headers.get("content-type", "image/x-icon").split(";")[0].strip()
                        if not mime.startswith("image/"):
                            mime = "image/x-icon"
                        icon_b64 = base64.b64encode(ico_resp.content).decode("ascii")
                        icon_data_url = f"data:{mime};base64,{icon_b64}"
            except Exception:
                warnings.append("未能获取到站点 Favicon 图标。")
    except Exception as exc:
        warnings.append(f"HTTP 请求未成功 ({exc})，已保留已解析的 DNS/TLS 特征。")

    # Ingest seed cluster into graph
    added_nodes: List[GraphNodeOut] = []
    added_edges: List[GraphEdgeOut] = []
    source_tag = f"probe:{url}"

    ip_node: Optional[GraphNodeOut] = None
    domain_node: Optional[GraphNodeOut] = None

    if resolved_ip:
        is_noise, noise_reason = detect_ip_noise(resolved_ip)
        ip_node, _ = db.upsert_node(
            workspace_id=workspace_id,
            node_type=NodeType.IP,
            value=resolved_ip,
            label=resolved_ip,
            properties={"resolved_from": hostname},
            is_noise=is_noise,
            noise_reason=noise_reason,
            source_query=source_tag,
        )
        added_nodes.append(ip_node)

    is_hostname_ip = False
    try:
        ipaddress.ip_address(hostname)
        is_hostname_ip = True
    except ValueError:
        pass

    if not is_hostname_ip:
        domain_node, _ = db.upsert_node(
            workspace_id=workspace_id,
            node_type=NodeType.DOMAIN,
            value=hostname.lower(),
            label=hostname.lower(),
            source_query=source_tag,
        )
        added_nodes.append(domain_node)
        if ip_node:
            e, _ = db.upsert_edge(workspace_id, domain_node.id, ip_node.id, EdgeType.RESOLVES_TO, "DNS解析")
            if e:
                added_edges.append(e)

    svc_label = f"{url}" + (f" · {title[:22]}" if title else "")
    svc_node, _ = db.upsert_node(
        workspace_id=workspace_id,
        node_type=NodeType.SERVICE,
        value=url,
        label=svc_label,
        properties={
            "host": hostname,
            "ip": resolved_ip,
            "port": str(port),
            "protocol": parsed.scheme,
            "title": title,
            "server": server_header,
            "status_code": status_code,
        },
        tags=["主动探针起点"],
        source_query=source_tag,
    )
    added_nodes.append(svc_node)
    if ip_node:
        e, _ = db.upsert_edge(workspace_id, ip_node.id, svc_node.id, EdgeType.EXPOSES, f":{port}")
        if e:
            added_edges.append(e)
    elif domain_node:
        e, _ = db.upsert_edge(workspace_id, domain_node.id, svc_node.id, EdgeType.EXPOSES, "Web服务")
        if e:
            added_edges.append(e)

    if icon_hash:
        icon_node, _ = db.upsert_node(
            workspace_id=workspace_id,
            node_type=NodeType.ICON,
            value=icon_hash,
            label=f"Icon {icon_hash}",
            properties={"icon_hash": icon_hash, "icon_data_url": icon_data_url},
            source_query=source_tag,
        )
        added_nodes.append(icon_node)
        e, _ = db.upsert_edge(workspace_id, svc_node.id, icon_node.id, EdgeType.HAS_ICON, "Favicon指纹")
        if e:
            added_edges.append(e)

    if cert_info:
        cn = cert_info.get("subject_cn") or ""
        org = cert_info.get("subject_org") or ""
        sn = cert_info.get("serial_number") or ""
        c_noise, c_reason = detect_cert_noise(cn, org)
        cert_val = sn or cn or org
        if cert_val:
            cert_node, _ = db.upsert_node(
                workspace_id=workspace_id,
                node_type=NodeType.CERT,
                value=cert_val,
                label=cn or org or f"Cert:{sn[:12]}",
                properties=cert_info,
                is_noise=c_noise,
                noise_reason=c_reason,
                source_query=source_tag,
            )
            added_nodes.append(cert_node)
            e, _ = db.upsert_edge(workspace_id, svc_node.id, cert_node.id, EdgeType.USES_CERT, "TLS证书")
            if e:
                added_edges.append(e)

    return {
        "url": url,
        "resolved_ip": resolved_ip,
        "title": title,
        "server": server_header,
        "status_code": status_code,
        "icon_hash": icon_hash,
        "cert": cert_info,
        "added_nodes": added_nodes,
        "added_edges": added_edges,
        "warnings": warnings,
    }
