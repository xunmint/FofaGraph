from __future__ import annotations

import json
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import datetime, timezone
from typing import Dict, List

from .graph_algo import compute_graph_stats
from .models import GraphEdgeOut, GraphNodeOut, WorkspaceOut


def export_json_bundle(workspace: WorkspaceOut, nodes: List[GraphNodeOut], edges: List[GraphEdgeOut]) -> str:
    payload = {
        "tool": "FofaGraph",
        "exported_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "workspace": workspace.model_dump(),
        "stats": compute_graph_stats(nodes, edges),
        "nodes": [n.model_dump() for n in nodes],
        "edges": [e.model_dump() for e in edges],
    }
    return json.dumps(payload, ensure_ascii=False, indent=2)


def export_graphml(workspace: WorkspaceOut, nodes: List[GraphNodeOut], edges: List[GraphEdgeOut]) -> str:
    """Export graph into standard GraphML XML format compatible with Gephi / Maltego / yEd."""
    root = ET.Element(
        "graphml",
        {
            "xmlns": "http://graphml.graphdrawing.org/xmlns",
            "xmlns:xsi": "http://www.w3.org/2001/XMLSchema-instance",
            "xsi:schemaLocation": "http://graphml.graphdrawing.org/xmlns http://graphml.graphdrawing.org/xmlns/1.0/graphml.xsd",
        },
    )

    key_defs = [
        ("d_type", "node", "node_type", "string"),
        ("d_value", "node", "value", "string"),
        ("d_label", "node", "label", "string"),
        ("d_noise", "node", "is_noise", "boolean"),
        ("d_tags", "node", "tags", "string"),
        ("d_note", "node", "note", "string"),
        ("e_type", "edge", "edge_type", "string"),
        ("e_label", "edge", "label", "string"),
    ]
    for kid, for_who, attr_name, attr_type in key_defs:
        ET.SubElement(
            root,
            "key",
            {"id": kid, "for": for_who, "attr.name": attr_name, "attr.type": attr_type},
        )

    graph_el = ET.SubElement(root, "graph", {"id": workspace.id, "edgedefault": "directed"})

    for n in nodes:
        n_el = ET.SubElement(graph_el, "node", {"id": n.id})
        for kid, val in [
            ("d_type", n.node_type.value),
            ("d_value", n.value),
            ("d_label", n.label),
            ("d_noise", "true" if n.is_noise else "false"),
            ("d_tags", ",".join(n.tags)),
            ("d_note", n.note),
        ]:
            d = ET.SubElement(n_el, "data", {"key": kid})
            d.text = val

    for e in edges:
        e_el = ET.SubElement(
            graph_el,
            "edge",
            {"id": e.id, "source": e.source_id, "target": e.target_id},
        )
        for kid, val in [("e_type", e.edge_type.value), ("e_label", e.label)]:
            d = ET.SubElement(e_el, "data", {"key": kid})
            d.text = val

    ET.indent(root, space="  ")
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(root, encoding="unicode")


def export_markdown_report(workspace: WorkspaceOut, nodes: List[GraphNodeOut], edges: List[GraphEdgeOut]) -> str:
    """Generate a structured intelligence & asset correlation report in Markdown."""
    stats = compute_graph_stats(nodes, edges)
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    lines: List[str] = [
        f"# FofaGraph 基础设施关联溯源报告 — {workspace.name}",
        "",
        f"> 生成时间：{now_str}  ",
        f"> 项目描述：{workspace.description or '无'}  ",
        "> 数据来源：FOFA Cyberspace Mapping Engine & FofaGraph",
        "",
        "## 1. 关联图谱概览",
        "",
        "| 指标 | 数值 |",
        "| :--- | ---: |",
        f"| 发现实体总数 | {stats['total_nodes']} |",
        f"| 关联关系边数 | {stats['total_edges']} |",
        f"| 连通子图（集群）数 | {stats['connected_components']} |",
        f"| 已识别噪音/CDN/蜜罐节点 | {stats['noise_nodes']} |",
        "",
        "### 实体类型分布",
        "",
    ]

    for ntype, cnt in sorted(stats["type_counts"].items(), key=lambda x: x[1], reverse=True):
        lines.append(f"- **{ntype}**：{cnt} 个")

    if stats["top_hubs"]:
        lines.extend(
            [
                "",
                "## 2. 核心关联枢纽（高连接度节点 Top）",
                "",
                "| 实体类型 | 节点标识 | 关联度数 | 噪音标记 |",
                "| :--- | :--- | ---: | :--- |",
            ]
        )
        for hub in stats["top_hubs"]:
            flag = "⚠️ CDN/噪音" if hub["is_noise"] else "正常"
            lines.append(f"| `{hub['node_type']}` | `{hub['label']}` | {hub['degree']} | {flag} |")

    noise_nodes = [n for n in nodes if n.is_noise]
    if noise_nodes:
        lines.extend(["", "## 3. 噪音 / CDN / 蜜罐风险节点", ""])
        for n in noise_nodes:
            lines.append(f"- `[{n.node_type.value}] {n.value}` — {n.noise_reason or '人工标记为噪音'}")

    annotated = [n for n in nodes if n.note.strip() or n.tags]
    if annotated:
        lines.extend(["", "## 4. 分析师标注与研判笔记", ""])
        for n in annotated:
            tags_str = " ".join(f"`#{t}`" for t in n.tags)
            lines.append(f"### [{n.node_type.value}] {n.label}")
            if tags_str:
                lines.append(f"- 标签：{tags_str}")
            if n.note.strip():
                lines.append(f"- 笔记：{n.note.strip()}")
            lines.append("")

    grouped: Dict[str, List[GraphNodeOut]] = defaultdict(list)
    for n in nodes:
        grouped[n.node_type.value].append(n)

    lines.extend(["", "## 5. 实体资产清单", ""])
    for ntype in ("Domain", "IP", "Service", "Cert", "Icon", "JARM", "ICP", "ASN", "FID"):
        items = grouped.get(ntype)
        if not items:
            continue
        lines.append(f"### {ntype} ({len(items)})")
        lines.append("")
        lines.append("| 标识值 | 展示标签 | 关键属性 | 来源查询 |")
        lines.append("| :--- | :--- | :--- | :--- |")
        for item in items:
            prop_preview = ", ".join(
                f"{k}={v}"
                for k, v in list(item.properties.items())[:3]
                if v not in (None, "", [], {}) and k != "icon_data_url"
            )
            src = item.source_query.replace("|", "\\|") if item.source_query else "-"
            val = item.value.replace("|", "\\|")
            lbl = item.label.replace("|", "\\|")
            lines.append(f"| `{val}` | {lbl} | {prop_preview[:80] or '-'} | `{src[:60]}` |")
        lines.append("")

    unique_queries = list(dict.fromkeys(n.source_query for n in nodes if n.source_query))
    if unique_queries:
        lines.extend(["## 6. 本次溯源使用的 FOFA 查询语句", ""])
        for q in unique_queries:
            lines.append(f"- `{q}`")

    lines.extend(
        [
            "",
            "---",
            "*免责声明：本报告仅用于合法授权的安全研究、外部攻击面梳理与自身基础设施防御分析。*",
        ]
    )
    return "\n".join(lines)
