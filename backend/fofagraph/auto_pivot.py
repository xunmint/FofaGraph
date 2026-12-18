from __future__ import annotations

import json
from collections import deque
from typing import Any, AsyncIterator, Dict, List, Optional, Set, Tuple

from .database import db
from .fofa_client import FofaAPIError
from .models import (
    AutoPivotRequest,
    GraphNodeOut,
    NodeType,
    PivotExecuteRequest,
    PivotOption,
    PivotPreviewRequest,
)
from .pivot_engine import execute_pivot, get_pivot_options, infer_node_type, preview_pivot
from .probe import probe_target_url

# Higher priority pivots (higher signal-to-noise ratio) are expanded first
TYPE_PRIORITY: Dict[NodeType, int] = {
    NodeType.ICON: 1,
    NodeType.CERT: 2,
    NodeType.JARM: 3,
    NodeType.ICP: 4,
    NodeType.FID: 5,
    NodeType.DOMAIN: 6,
    NodeType.IP: 7,
    NodeType.SERVICE: 8,
    NodeType.ASN: 9,
}

# Preferred pivot action order per entity type during automated expansion
PREFERRED_ACTIONS: Dict[NodeType, List[str]] = {
    NodeType.DOMAIN: ["domain_subdomains", "domain_cert"],
    NodeType.IP: ["ip_assets", "host_detail"],
    NodeType.ICON: ["icon_hash"],
    NodeType.CERT: ["cert_by_sn", "cert_by_org", "cert_by_cn"],
    NodeType.JARM: ["jarm_hash"],
    NodeType.ICP: ["icp_assets"],
    NodeType.FID: ["fid_assets"],
    NodeType.SERVICE: ["service_domain", "service_same_title"],
    NodeType.ASN: ["asn_assets"],
}


def _sse_event(event: str, data: Dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _pick_best_pivot(node: GraphNodeOut) -> Optional[PivotOption]:
    options = get_pivot_options(node)
    if not options:
        return None
    opt_map = {o.action: o for o in options}
    for act in PREFERRED_ACTIONS.get(node.node_type, []):
        if act in opt_map:
            return opt_map[act]
    return options[0]


async def run_auto_pivot_stream(
    workspace_id: str,
    req: AutoPivotRequest,
) -> AsyncIterator[str]:
    """
    Autonomous multi-hop FOFA pivoting engine with safety guardrails.
    Yields Server-Sent Events (SSE) so the frontend can display live progress
    and refresh the graph incrementally as new infrastructure is discovered.
    """
    allowed_set: Set[NodeType] = set(req.allowed_types)
    expanded_node_ids: Set[str] = set()
    queued_ids: Set[str] = set()
    # Queue stores tuples of (depth, priority, node_id)
    frontier: List[Tuple[int, int, str]] = []

    def _enqueue(node: GraphNodeOut, depth: int) -> None:
        if depth > req.max_depth:
            return
        if node.id in expanded_node_ids or node.id in queued_ids:
            return
        if node.node_type not in allowed_set:
            return
        queued_ids.add(node.id)
        frontier.append((depth, TYPE_PRIORITY.get(node.node_type, 99), node.id))

    yield _sse_event(
        "start",
        {
            "message": f"启动自动溯源引擎（最大 {req.max_depth} 跳 · 最多 {req.max_steps} 步 · 防爆阈值 {req.max_pivot_hits:,} 条）",
            "max_depth": req.max_depth,
            "max_steps": req.max_steps,
        },
    )

    # Phase 0: Initialize starting nodes
    if req.seed_input and req.seed_input.strip():
        raw_seed = req.seed_input.strip()
        inferred_type, clean_val = infer_node_type(raw_seed)

        # If seed looks like a URL or domain and active probing is enabled, probe first to extract Favicon & TLS Cert!
        if req.enable_url_probe and inferred_type in (NodeType.SERVICE, NodeType.DOMAIN):
            yield _sse_event(
                "log",
                {
                    "status": "running",
                    "step": 0,
                    "message": f"主动指纹探针：正在提取 {clean_val} 的 DNS、Favicon 哈希与 TLS 证书…",
                },
            )
            try:
                probe_res = await probe_target_url(workspace_id, clean_val, timeout=10.0)
                probe_nodes: List[GraphNodeOut] = probe_res["added_nodes"]
                for n in probe_nodes:
                    _enqueue(n, depth=1)
                yield _sse_event(
                    "step_done",
                    {
                        "step": 0,
                        "status": "success",
                        "message": f"主动探针完成：提取 {len(probe_nodes)} 个初始特征实体"
                        + (f"（icon_hash={probe_res['icon_hash']}）" if probe_res.get("icon_hash") else ""),
                        "added_nodes_count": len(probe_nodes),
                        "refresh_graph": True,
                    },
                )
            except Exception as exc:
                yield _sse_event(
                    "log",
                    {
                        "status": "warning",
                        "step": 0,
                        "message": f"主动探针跳过（{exc}），转为直接从实体起点展开。",
                    },
                )

        # Ensure the seed entity itself exists and is queued at depth 1
        seed_node, _ = db.upsert_node(
            workspace_id=workspace_id,
            node_type=inferred_type,
            value=clean_val,
            label=clean_val,
            tags=["自动溯源起点"],
            source_query=f"auto-seed:{clean_val}",
        )
        _enqueue(seed_node, depth=1)
        yield _sse_event(
            "step_done",
            {
                "step": 0,
                "status": "info",
                "message": f"已锁定起始实体：[{seed_node.node_type.value}] {seed_node.value}",
                "added_nodes_count": 1,
                "refresh_graph": True,
            },
        )

    elif req.start_node_id:
        start_node = db.get_node(workspace_id, req.start_node_id)
        if not start_node:
            yield _sse_event("error", {"message": "指定的起始节点不存在"})
            return
        # Always allow the user-selected start node even if its type wasn't ticked
        queued_ids.add(start_node.id)
        frontier.append((1, 0, start_node.id))
    else:
        # Continue expanding from all existing non-noise nodes on current canvas
        existing_nodes = db.list_nodes(workspace_id)
        if not existing_nodes:
            yield _sse_event("error", {"message": "当前画布为空，请先输入一个起始目标（域名 / IP / URL）"})
            return
        for n in existing_nodes:
            _enqueue(n, depth=1)

    steps_executed = 0
    total_added_nodes = 0
    total_skipped = 0
    seen_queries: Set[str] = set()

    # Phase 1..N: Priority-ordered BFS auto-expansion
    while frontier and steps_executed < req.max_steps:
        # Sort by (depth asc, priority asc) so closer & higher-signal pivots go first
        frontier.sort(key=lambda item: (item[0], item[1]))
        depth, _, node_id = frontier.pop(0)

        node = db.get_node(workspace_id, node_id)
        if not node or node.id in expanded_node_ids:
            continue
        expanded_node_ids.add(node.id)

        # Guardrail 1: Skip CDN / Honeypot / Noise nodes
        if req.skip_noise and node.is_noise:
            total_skipped += 1
            yield _sse_event(
                "log",
                {
                    "step": steps_executed,
                    "depth": depth,
                    "status": "skipped",
                    "node_id": node.id,
                    "message": f"跳过噪音节点 [{node.node_type.value}] {node.value}（{node.noise_reason or 'CDN/噪音'}）",
                },
            )
            continue

        opt = _pick_best_pivot(node)
        if not opt:
            continue
        if opt.query in seen_queries:
            continue
        seen_queries.add(opt.query)

        next_step = steps_executed + 1
        yield _sse_event(
            "log",
            {
                "step": next_step,
                "depth": depth,
                "status": "running",
                "node_id": node.id,
                "message": f"[第 {depth} 跳 · 步骤 {next_step}/{req.max_steps}] 预检 [{node.node_type.value}] {node.label} → {opt.title}",
            },
        )

        # Guardrail 2: Pre-check hit volume before pulling data
        try:
            preview = await preview_pivot(
                workspace_id,
                PivotPreviewRequest(
                    node_id=node.id,
                    action=opt.action,
                    exclude_honeypot=req.exclude_honeypot,
                ),
            )
        except FofaAPIError as exc:
            total_skipped += 1
            yield _sse_event(
                "log",
                {
                    "step": next_step,
                    "depth": depth,
                    "status": "warning",
                    "node_id": node.id,
                    "message": f"预检失败，跳过 [{node.node_type.value}] {node.value}：{exc.message}",
                },
            )
            continue

        if preview.endpoint != "host" and preview.estimated_total > req.max_pivot_hits:
            total_skipped += 1
            yield _sse_event(
                "log",
                {
                    "step": next_step,
                    "depth": depth,
                    "status": "skipped",
                    "node_id": node.id,
                    "message": f"防爆拦截：[{node.node_type.value}] {node.value} 命中 {preview.estimated_total:,} 条，超过阈值 {req.max_pivot_hits:,}，已自动跳过",
                },
            )
            continue

        if preview.endpoint != "host" and preview.estimated_total == 0:
            total_skipped += 1
            yield _sse_event(
                "log",
                {
                    "step": next_step,
                    "depth": depth,
                    "status": "skipped",
                    "node_id": node.id,
                    "message": f"零命中跳过：[{node.node_type.value}] {node.value} 在当前条件下无记录",
                },
            )
            continue

        # Execute Pivot
        try:
            exec_res = await execute_pivot(
                workspace_id,
                PivotExecuteRequest(
                    node_id=node.id,
                    action=opt.action,
                    size=req.per_step_size,
                    exclude_honeypot=req.exclude_honeypot,
                ),
            )
        except FofaAPIError as exc:
            yield _sse_event(
                "log",
                {
                    "step": next_step,
                    "depth": depth,
                    "status": "warning",
                    "node_id": node.id,
                    "message": f"展开异常 [{node.node_type.value}] {node.value}：{exc.message}",
                },
            )
            continue

        steps_executed += 1
        total_added_nodes += len(exec_res.added_nodes)

        # Queue newly discovered high-signal neighbors for next depth
        if depth < req.max_depth:
            for new_node in exec_res.added_nodes:
                _enqueue(new_node, depth=depth + 1)

        cache_note = " (缓存)" if exec_res.cached else ""
        yield _sse_event(
            "step_done",
            {
                "step": steps_executed,
                "depth": depth,
                "status": "success",
                "node_id": node.id,
                "query": exec_res.query,
                "fetched_records": exec_res.fetched_records,
                "added_nodes_count": len(exec_res.added_nodes),
                "message": f"[第 {depth} 跳 · 步骤 {steps_executed}/{req.max_steps}] 展开 [{node.node_type.value}] {node.value}：命中 {exec_res.total_available:,} 条，拉取 {exec_res.fetched_records} 条，发现 {len(exec_res.added_nodes)} 个实体{cache_note}",
                "refresh_graph": True,
            },
        )

    yield _sse_event(
        "complete",
        {
            "steps_executed": steps_executed,
            "total_added_nodes": total_added_nodes,
            "total_skipped": total_skipped,
            "message": f"自动溯源结束：共执行 {steps_executed} 轮 FOFA 拓线，防爆/噪音跳过 {total_skipped} 次，图谱已自动更新。",
        },
    )
