from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Tuple

from .config import settings
from .models import EdgeType, GraphEdgeOut, GraphNodeOut, NodeType, WorkspaceOut


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class Database:
    """Thread-safe SQLite persistence layer for FofaGraph."""

    def __init__(self, db_path: Path | None = None) -> None:
        self.db_path = db_path or settings.db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._init_schema()

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        with self._lock:
            conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.execute("PRAGMA journal_mode = WAL;")
            try:
                yield conn
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def _init_schema(self) -> None:
        with self.connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS workspaces (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS nodes (
                    id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL,
                    node_type TEXT NOT NULL,
                    value TEXT NOT NULL,
                    label TEXT NOT NULL,
                    properties_json TEXT NOT NULL DEFAULT '{}',
                    tags_json TEXT NOT NULL DEFAULT '[]',
                    note TEXT NOT NULL DEFAULT '',
                    color TEXT,
                    is_noise INTEGER NOT NULL DEFAULT 0,
                    noise_reason TEXT NOT NULL DEFAULT '',
                    collapsed INTEGER NOT NULL DEFAULT 0,
                    x REAL,
                    y REAL,
                    source_query TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    UNIQUE(workspace_id, node_type, value),
                    FOREIGN KEY(workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_nodes_ws ON nodes(workspace_id);
                CREATE INDEX IF NOT EXISTS idx_nodes_type ON nodes(workspace_id, node_type);

                CREATE TABLE IF NOT EXISTS edges (
                    id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL,
                    source_id TEXT NOT NULL,
                    target_id TEXT NOT NULL,
                    edge_type TEXT NOT NULL,
                    label TEXT NOT NULL DEFAULT '',
                    properties_json TEXT NOT NULL DEFAULT '{}',
                    created_at TEXT NOT NULL,
                    UNIQUE(workspace_id, source_id, target_id, edge_type),
                    FOREIGN KEY(workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
                    FOREIGN KEY(source_id) REFERENCES nodes(id) ON DELETE CASCADE,
                    FOREIGN KEY(target_id) REFERENCES nodes(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_edges_ws ON edges(workspace_id);

                CREATE TABLE IF NOT EXISTS api_cache (
                    cache_key TEXT PRIMARY KEY,
                    endpoint TEXT NOT NULL,
                    query_text TEXT NOT NULL,
                    response_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    expires_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS audit_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    workspace_id TEXT NOT NULL DEFAULT '',
                    endpoint TEXT NOT NULL,
                    query_text TEXT NOT NULL,
                    result_count INTEGER NOT NULL DEFAULT 0,
                    cached INTEGER NOT NULL DEFAULT 0,
                    duration_ms INTEGER NOT NULL DEFAULT 0,
                    error_msg TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS app_settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    username TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'admin',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    expires_at TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
                """
            )

    # ---------- App Settings ----------
    def get_setting(self, key: str, default: str = "") -> str:
        with self.connect() as conn:
            row = conn.execute("SELECT value FROM app_settings WHERE key = ?", (key,)).fetchone()
            return row["value"] if row else default

    def set_setting(self, key: str, value: str) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO app_settings(key, value) VALUES(?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value
                """,
                (key, value),
            )

    def get_runtime_config(self) -> Dict[str, Any]:
        api_base = self.get_setting("fofa_api_base", settings.default_fofa_base).rstrip("/")
        api_key = self.get_setting("fofa_api_key", settings.default_fofa_key).strip()
        cache_ttl = int(self.get_setting("cache_ttl_hours", str(settings.default_cache_ttl_hours)))
        fetch_size = int(self.get_setting("default_fetch_size", "50"))
        return {
            "fofa_api_base": api_base or "https://fofa.info",
            "fofa_api_key": api_key,
            "cache_ttl_hours": cache_ttl,
            "default_fetch_size": fetch_size,
        }

    # ---------- Workspaces ----------
    def list_workspaces(self) -> List[WorkspaceOut]:
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT w.*,
                       (SELECT COUNT(*) FROM nodes n WHERE n.workspace_id = w.id) AS node_count,
                       (SELECT COUNT(*) FROM edges e WHERE e.workspace_id = w.id) AS edge_count
                FROM workspaces w
                ORDER BY w.updated_at DESC
                """
            ).fetchall()
            return [
                WorkspaceOut(
                    id=r["id"],
                    name=r["name"],
                    description=r["description"],
                    node_count=r["node_count"],
                    edge_count=r["edge_count"],
                    created_at=r["created_at"],
                    updated_at=r["updated_at"],
                )
                for r in rows
            ]

    def get_workspace(self, workspace_id: str) -> Optional[WorkspaceOut]:
        with self.connect() as conn:
            r = conn.execute(
                """
                SELECT w.*,
                       (SELECT COUNT(*) FROM nodes n WHERE n.workspace_id = w.id) AS node_count,
                       (SELECT COUNT(*) FROM edges e WHERE e.workspace_id = w.id) AS edge_count
                FROM workspaces w
                WHERE w.id = ?
                """,
                (workspace_id,),
            ).fetchone()
            if not r:
                return None
            return WorkspaceOut(
                id=r["id"],
                name=r["name"],
                description=r["description"],
                node_count=r["node_count"],
                edge_count=r["edge_count"],
                created_at=r["created_at"],
                updated_at=r["updated_at"],
            )

    def create_workspace(self, name: str, description: str = "", workspace_id: Optional[str] = None) -> WorkspaceOut:
        ws_id = workspace_id or f"ws_{uuid.uuid4().hex[:10]}"
        now = utc_now_iso()
        with self.connect() as conn:
            conn.execute(
                "INSERT INTO workspaces(id, name, description, created_at, updated_at) VALUES(?, ?, ?, ?, ?)",
                (ws_id, name, description, now, now),
            )
        return WorkspaceOut(
            id=ws_id,
            name=name,
            description=description,
            node_count=0,
            edge_count=0,
            created_at=now,
            updated_at=now,
        )

    def update_workspace(self, workspace_id: str, name: Optional[str], description: Optional[str]) -> Optional[WorkspaceOut]:
        ws = self.get_workspace(workspace_id)
        if not ws:
            return None
        new_name = name if name is not None else ws.name
        new_desc = description if description is not None else ws.description
        now = utc_now_iso()
        with self.connect() as conn:
            conn.execute(
                "UPDATE workspaces SET name = ?, description = ?, updated_at = ? WHERE id = ?",
                (new_name, new_desc, now, workspace_id),
            )
        return self.get_workspace(workspace_id)

    def delete_workspace(self, workspace_id: str) -> bool:
        with self.connect() as conn:
            cur = conn.execute("DELETE FROM workspaces WHERE id = ?", (workspace_id,))
            return cur.rowcount > 0

    def touch_workspace(self, workspace_id: str) -> None:
        with self.connect() as conn:
            conn.execute("UPDATE workspaces SET updated_at = ? WHERE id = ?", (utc_now_iso(), workspace_id))

    # ---------- Nodes & Edges ----------
    @staticmethod
    def _row_to_node(r: sqlite3.Row) -> GraphNodeOut:
        return GraphNodeOut(
            id=r["id"],
            workspace_id=r["workspace_id"],
            node_type=NodeType(r["node_type"]),
            value=r["value"],
            label=r["label"],
            properties=json.loads(r["properties_json"] or "{}"),
            tags=json.loads(r["tags_json"] or "[]"),
            note=r["note"] or "",
            color=r["color"],
            is_noise=bool(r["is_noise"]),
            noise_reason=r["noise_reason"] or "",
            collapsed=bool(r["collapsed"]),
            x=r["x"],
            y=r["y"],
            source_query=r["source_query"] or "",
            created_at=r["created_at"],
            updated_at=r["updated_at"],
        )

    @staticmethod
    def _row_to_edge(r: sqlite3.Row) -> GraphEdgeOut:
        return GraphEdgeOut(
            id=r["id"],
            workspace_id=r["workspace_id"],
            source_id=r["source_id"],
            target_id=r["target_id"],
            edge_type=EdgeType(r["edge_type"]),
            label=r["label"] or "",
            properties=json.loads(r["properties_json"] or "{}"),
            created_at=r["created_at"],
        )

    def list_nodes(self, workspace_id: str) -> List[GraphNodeOut]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM nodes WHERE workspace_id = ? ORDER BY created_at ASC", (workspace_id,)
            ).fetchall()
            return [self._row_to_node(r) for r in rows]

    def get_node(self, workspace_id: str, node_id: str) -> Optional[GraphNodeOut]:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM nodes WHERE workspace_id = ? AND id = ?", (workspace_id, node_id)
            ).fetchone()
            return self._row_to_node(row) if row else None

    def list_edges(self, workspace_id: str) -> List[GraphEdgeOut]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM edges WHERE workspace_id = ? ORDER BY created_at ASC", (workspace_id,)
            ).fetchall()
            return [self._row_to_edge(r) for r in rows]

    def upsert_node(
        self,
        workspace_id: str,
        node_type: NodeType,
        value: str,
        label: Optional[str] = None,
        properties: Optional[Dict[str, Any]] = None,
        tags: Optional[List[str]] = None,
        is_noise: bool = False,
        noise_reason: str = "",
        source_query: str = "",
        x: Optional[float] = None,
        y: Optional[float] = None,
    ) -> Tuple[GraphNodeOut, bool]:
        """Insert or merge a node by (workspace_id, node_type, value). Returns (node, created)."""
        norm_val = value.strip()
        disp_label = (label or norm_val).strip()
        props = properties or {}
        tag_list = tags or []
        now = utc_now_iso()

        with self.connect() as conn:
            existing = conn.execute(
                "SELECT * FROM nodes WHERE workspace_id = ? AND node_type = ? AND value = ?",
                (workspace_id, node_type.value, norm_val),
            ).fetchone()

            if existing:
                old_props = json.loads(existing["properties_json"] or "{}")
                merged_props = {**old_props, **{k: v for k, v in props.items() if v not in (None, "", [])}}
                old_tags = json.loads(existing["tags_json"] or "[]")
                merged_tags = list(dict.fromkeys([*old_tags, *tag_list]))
                new_noise = 1 if (existing["is_noise"] or is_noise) else 0
                new_reason = existing["noise_reason"] or noise_reason
                new_label = disp_label if (label and len(disp_label) >= len(existing["label"])) else existing["label"]
                conn.execute(
                    """
                    UPDATE nodes
                    SET label = ?, properties_json = ?, tags_json = ?,
                        is_noise = ?, noise_reason = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        new_label,
                        json.dumps(merged_props, ensure_ascii=False),
                        json.dumps(merged_tags, ensure_ascii=False),
                        new_noise,
                        new_reason,
                        now,
                        existing["id"],
                    ),
                )
                row = conn.execute("SELECT * FROM nodes WHERE id = ?", (existing["id"],)).fetchone()
                return self._row_to_node(row), False

            node_id = f"n_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT INTO nodes(
                    id, workspace_id, node_type, value, label,
                    properties_json, tags_json, note, color,
                    is_noise, noise_reason, collapsed, x, y,
                    source_query, created_at, updated_at
                ) VALUES(?, ?, ?, ?, ?, ?, ?, '', NULL, ?, ?, 0, ?, ?, ?, ?, ?)
                """,
                (
                    node_id,
                    workspace_id,
                    node_type.value,
                    norm_val,
                    disp_label,
                    json.dumps(props, ensure_ascii=False),
                    json.dumps(tag_list, ensure_ascii=False),
                    1 if is_noise else 0,
                    noise_reason,
                    x,
                    y,
                    source_query,
                    now,
                    now,
                ),
            )
            conn.execute("UPDATE workspaces SET updated_at = ? WHERE id = ?", (now, workspace_id))
            row = conn.execute("SELECT * FROM nodes WHERE id = ?", (node_id,)).fetchone()
            return self._row_to_node(row), True

    def upsert_edge(
        self,
        workspace_id: str,
        source_id: str,
        target_id: str,
        edge_type: EdgeType,
        label: str = "",
        properties: Optional[Dict[str, Any]] = None,
    ) -> Tuple[Optional[GraphEdgeOut], bool]:
        """Insert or return existing edge. Self-loops are ignored."""
        if source_id == target_id:
            return None, False
        now = utc_now_iso()
        props = properties or {}
        with self.connect() as conn:
            existing = conn.execute(
                """
                SELECT * FROM edges
                WHERE workspace_id = ? AND source_id = ? AND target_id = ? AND edge_type = ?
                """,
                (workspace_id, source_id, target_id, edge_type.value),
            ).fetchone()
            if existing:
                return self._row_to_edge(existing), False

            edge_id = f"e_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT INTO edges(id, workspace_id, source_id, target_id, edge_type, label, properties_json, created_at)
                VALUES(?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    edge_id,
                    workspace_id,
                    source_id,
                    target_id,
                    edge_type.value,
                    label or edge_type.value.replace("_", " ").lower(),
                    json.dumps(props, ensure_ascii=False),
                    now,
                ),
            )
            row = conn.execute("SELECT * FROM edges WHERE id = ?", (edge_id,)).fetchone()
            return self._row_to_edge(row), True

    def update_node(self, workspace_id: str, node_id: str, updates: Dict[str, Any]) -> Optional[GraphNodeOut]:
        existing = self.get_node(workspace_id, node_id)
        if not existing:
            return None
        fields: List[str] = []
        values: List[Any] = []
        if "label" in updates and updates["label"] is not None:
            fields.append("label = ?")
            values.append(updates["label"])
        if "tags" in updates and updates["tags"] is not None:
            fields.append("tags_json = ?")
            values.append(json.dumps(updates["tags"], ensure_ascii=False))
        if "note" in updates and updates["note"] is not None:
            fields.append("note = ?")
            values.append(updates["note"])
        if "color" in updates:
            fields.append("color = ?")
            values.append(updates["color"])
        if "collapsed" in updates and updates["collapsed"] is not None:
            fields.append("collapsed = ?")
            values.append(1 if updates["collapsed"] else 0)
        if "is_noise" in updates and updates["is_noise"] is not None:
            fields.append("is_noise = ?")
            values.append(1 if updates["is_noise"] else 0)
        if "noise_reason" in updates and updates["noise_reason"] is not None:
            fields.append("noise_reason = ?")
            values.append(updates["noise_reason"])
        if "x" in updates and updates["x"] is not None:
            fields.append("x = ?")
            values.append(float(updates["x"]))
        if "y" in updates and updates["y"] is not None:
            fields.append("y = ?")
            values.append(float(updates["y"]))

        if not fields:
            return existing

        now = utc_now_iso()
        fields.append("updated_at = ?")
        values.append(now)
        values.extend([workspace_id, node_id])

        with self.connect() as conn:
            conn.execute(
                f"UPDATE nodes SET {', '.join(fields)} WHERE workspace_id = ? AND id = ?",
                values,
            )
            conn.execute("UPDATE workspaces SET updated_at = ? WHERE id = ?", (now, workspace_id))
        return self.get_node(workspace_id, node_id)

    def batch_update_positions(self, workspace_id: str, positions: List[Tuple[str, float, float]]) -> int:
        if not positions:
            return 0
        now = utc_now_iso()
        with self.connect() as conn:
            conn.executemany(
                "UPDATE nodes SET x = ?, y = ?, updated_at = ? WHERE workspace_id = ? AND id = ?",
                [(x, y, now, workspace_id, nid) for nid, x, y in positions],
            )
            return len(positions)

    def delete_node(self, workspace_id: str, node_id: str) -> bool:
        with self.connect() as conn:
            cur = conn.execute("DELETE FROM nodes WHERE workspace_id = ? AND id = ?", (workspace_id, node_id))
            if cur.rowcount > 0:
                conn.execute("UPDATE workspaces SET updated_at = ? WHERE id = ?", (utc_now_iso(), workspace_id))
                return True
            return False

    def clear_workspace_graph(self, workspace_id: str) -> None:
        with self.connect() as conn:
            conn.execute("DELETE FROM edges WHERE workspace_id = ?", (workspace_id,))
            conn.execute("DELETE FROM nodes WHERE workspace_id = ?", (workspace_id,))
            conn.execute("UPDATE workspaces SET updated_at = ? WHERE id = ?", (utc_now_iso(), workspace_id))

    # ---------- API Cache & Audit ----------
    def get_cache(self, cache_key: str) -> Optional[Dict[str, Any]]:
        now = utc_now_iso()
        with self.connect() as conn:
            row = conn.execute(
                "SELECT response_json, expires_at FROM api_cache WHERE cache_key = ?", (cache_key,)
            ).fetchone()
            if not row:
                return None
            if row["expires_at"] < now:
                conn.execute("DELETE FROM api_cache WHERE cache_key = ?", (cache_key,))
                return None
            return json.loads(row["response_json"])

    def set_cache(self, cache_key: str, endpoint: str, query_text: str, data: Dict[str, Any], ttl_hours: int) -> None:
        if ttl_hours <= 0:
            return
        now_dt = datetime.now(timezone.utc)
        created = now_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        expires = (now_dt + timedelta(hours=ttl_hours)).strftime("%Y-%m-%dT%H:%M:%SZ")
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO api_cache(cache_key, endpoint, query_text, response_json, created_at, expires_at)
                VALUES(?, ?, ?, ?, ?, ?)
                ON CONFLICT(cache_key) DO UPDATE SET
                    response_json = excluded.response_json,
                    created_at = excluded.created_at,
                    expires_at = excluded.expires_at
                """,
                (cache_key, endpoint, query_text, json.dumps(data, ensure_ascii=False), created, expires),
            )

    def clear_cache(self) -> int:
        with self.connect() as conn:
            cur = conn.execute("DELETE FROM api_cache")
            return cur.rowcount

    def cache_stats(self) -> Dict[str, Any]:
        now = utc_now_iso()
        with self.connect() as conn:
            total = conn.execute("SELECT COUNT(*) AS c FROM api_cache").fetchone()["c"]
            valid = conn.execute("SELECT COUNT(*) AS c FROM api_cache WHERE expires_at >= ?", (now,)).fetchone()["c"]
            return {"total_entries": total, "valid_entries": valid}

    def add_audit_log(
        self,
        workspace_id: str,
        endpoint: str,
        query_text: str,
        result_count: int,
        cached: bool,
        duration_ms: int,
        error_msg: str = "",
    ) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO audit_logs(
                    workspace_id, endpoint, query_text, result_count, cached, duration_ms, error_msg, created_at
                ) VALUES(?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    workspace_id,
                    endpoint,
                    query_text,
                    result_count,
                    1 if cached else 0,
                    duration_ms,
                    error_msg,
                    utc_now_iso(),
                ),
            )

    def list_audit_logs(self, limit: int = 100) -> List[Dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
            return [
                {
                    "id": r["id"],
                    "workspace_id": r["workspace_id"],
                    "endpoint": r["endpoint"],
                    "query_text": r["query_text"],
                    "result_count": r["result_count"],
                    "cached": bool(r["cached"]),
                    "duration_ms": r["duration_ms"],
                    "error_msg": r["error_msg"],
                    "created_at": r["created_at"],
                }
                for r in rows
            ]

    # ---------- Users & Sessions ----------
    def count_users(self) -> int:
        with self.connect() as conn:
            return int(conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"])

    def get_user_by_username(self, username: str) -> Optional[Dict[str, Any]]:
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE username = ?", (username.strip(),)).fetchone()
            return dict(row) if row else None

    def get_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            return dict(row) if row else None

    def create_user(self, username: str, password_hash: str, role: str = "admin") -> Dict[str, Any]:
        uid = f"u_{uuid.uuid4().hex[:10]}"
        now = utc_now_iso()
        with self.connect() as conn:
            conn.execute(
                "INSERT INTO users(id, username, password_hash, role, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?)",
                (uid, username.strip(), password_hash, role, now, now),
            )
            row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
            return dict(row)

    def update_user_password(self, user_id: str, new_password_hash: str) -> None:
        now = utc_now_iso()
        with self.connect() as conn:
            conn.execute(
                "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
                (new_password_hash, now, user_id),
            )
            # Invalidate all existing sessions for security
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))

    def create_session(self, token: str, user_id: str, ttl_days: int = 7) -> str:
        now_dt = datetime.now(timezone.utc)
        created = now_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        expires = (now_dt + timedelta(days=ttl_days)).strftime("%Y-%m-%dT%H:%M:%SZ")
        with self.connect() as conn:
            conn.execute(
                "INSERT INTO sessions(token, user_id, expires_at, created_at) VALUES(?, ?, ?, ?)",
                (token, user_id, expires, created),
            )
        return expires

    def get_session_user(self, token: str) -> Optional[Dict[str, Any]]:
        if not token:
            return None
        now = utc_now_iso()
        with self.connect() as conn:
            row = conn.execute(
                """
                SELECT u.id, u.username, u.role, u.created_at, s.expires_at
                FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token = ?
                """,
                (token,),
            ).fetchone()
            if not row:
                return None
            if row["expires_at"] < now:
                conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                return None
            return {
                "id": row["id"],
                "username": row["username"],
                "role": row["role"],
                "created_at": row["created_at"],
                "expires_at": row["expires_at"],
            }

    def delete_session(self, token: str) -> None:
        with self.connect() as conn:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))


db = Database()
