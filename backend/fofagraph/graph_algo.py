from __future__ import annotations

from collections import Counter, defaultdict, deque
from typing import Any, Dict, List, Set, Tuple

from .models import GraphEdgeOut, GraphNodeOut, PathFindResponse


def compute_graph_stats(nodes: List[GraphNodeOut], edges: List[GraphEdgeOut]) -> Dict[str, Any]:
    """Compute structural metrics, entity distribution, hubs, and connected components."""
    type_counts = Counter(n.node_type.value for n in nodes)
    noise_count = sum(1 for n in nodes if n.is_noise)
    degree: Dict[str, int] = defaultdict(int)
    adj: Dict[str, Set[str]] = defaultdict(set)

    for e in edges:
        degree[e.source_id] += 1
        degree[e.target_id] += 1
        adj[e.source_id].add(e.target_id)
        adj[e.target_id].add(e.source_id)

    # Connected components
    visited: Set[str] = set()
    components = 0
    for n in nodes:
        if n.id not in visited:
            components += 1
            q = deque([n.id])
            visited.add(n.id)
            while q:
                cur = q.popleft()
                for nxt in adj.get(cur, ()):
                    if nxt not in visited:
                        visited.add(nxt)
                        q.append(nxt)

    node_map = {n.id: n for n in nodes}
    top_hubs = []
    for nid, deg in sorted(degree.items(), key=lambda item: item[1], reverse=True)[:8]:
        node = node_map.get(nid)
        if node and deg > 0:
            top_hubs.append(
                {
                    "id": node.id,
                    "label": node.label,
                    "node_type": node.node_type.value,
                    "degree": deg,
                    "is_noise": node.is_noise,
                }
            )

    return {
        "total_nodes": len(nodes),
        "total_edges": len(edges),
        "noise_nodes": noise_count,
        "connected_components": components,
        "type_counts": dict(type_counts),
        "top_hubs": top_hubs,
    }


def find_shortest_path(
    nodes: List[GraphNodeOut],
    edges: List[GraphEdgeOut],
    source_id: str,
    target_id: str,
    ignore_noise: bool = False,
) -> PathFindResponse:
    """Find shortest undirected correlation path between two entities via BFS."""
    node_map = {n.id: n for n in nodes}
    if source_id not in node_map or target_id not in node_map:
        return PathFindResponse(found=False, summary="起点或终点节点不存在。")

    if source_id == target_id:
        return PathFindResponse(
            found=True,
            node_ids=[source_id],
            edge_ids=[],
            hop_count=0,
            summary=f"同一节点：{node_map[source_id].label}",
        )

    adj: Dict[str, List[Tuple[str, str]]] = defaultdict(list)
    for e in edges:
        s_node = node_map.get(e.source_id)
        t_node = node_map.get(e.target_id)
        if not s_node or not t_node:
            continue
        if ignore_noise:
            if (s_node.is_noise and s_node.id not in (source_id, target_id)) or (
                t_node.is_noise and t_node.id not in (source_id, target_id)
            ):
                continue
        adj[e.source_id].append((e.target_id, e.id))
        adj[e.target_id].append((e.source_id, e.id))

    queue = deque([source_id])
    parent: Dict[str, Tuple[str, str]] = {}
    visited = {source_id}

    while queue:
        curr = queue.popleft()
        if curr == target_id:
            break
        for nxt, eid in adj.get(curr, ()):
            if nxt not in visited:
                visited.add(nxt)
                parent[nxt] = (curr, eid)
                queue.append(nxt)

    if target_id not in parent:
        msg = "未发现连通路径" + ("（已忽略噪音/CDN节点）" if ignore_noise else "。")
        return PathFindResponse(found=False, summary=msg)

    path_nodes: List[str] = []
    path_edges: List[str] = []
    cur = target_id
    while cur != source_id:
        path_nodes.append(cur)
        prev, eid = parent[cur]
        path_edges.append(eid)
        cur = prev
    path_nodes.append(source_id)
    path_nodes.reverse()
    path_edges.reverse()

    chain = " ➔ ".join(f"[{node_map[nid].node_type.value}] {node_map[nid].label}" for nid in path_nodes)
    return PathFindResponse(
        found=True,
        node_ids=path_nodes,
        edge_ids=path_edges,
        hop_count=len(path_edges),
        summary=f"发现 {len(path_edges)} 跳关联路径：{chain}",
    )
