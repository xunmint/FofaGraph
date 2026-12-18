from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import __version__
from .auth import (
    SESSION_COOKIE_NAME,
    ensure_bootstrap_admin,
    hash_password,
    issue_session,
    require_auth,
    verify_password,
)
from .auto_pivot import run_auto_pivot_stream
from .config import settings
from .database import db
from .demo_data import create_demo_workspace, run_demo_playback_stream
from .exporter import export_graphml, export_json_bundle, export_markdown_report
from .fofa_client import FofaAPIError, fofa_client
from .graph_algo import compute_graph_stats, find_shortest_path
from .models import (
    AuditLogOut,
    AuthCredentialsRequest,
    AutoPivotRequest,
    ChangePasswordRequest,
    GraphNodeOut,
    GraphStateOut,
    NodePositionsBatchRequest,
    NodeUpdateRequest,
    PathFindRequest,
    PathFindResponse,
    PivotExecuteRequest,
    PivotExecuteResponse,
    PivotOption,
    PivotPreviewRequest,
    PivotPreviewResponse,
    SeedEntityRequest,
    SeedProbeRequest,
    SeedQueryRequest,
    SettingsOut,
    SettingsUpdateRequest,
    UserOut,
    WorkspaceCreate,
    WorkspaceOut,
    WorkspaceUpdate,
)
from .pivot_engine import (
    build_filtered_query,
    execute_pivot,
    get_pivot_options,
    infer_node_type,
    ingest_fofa_records,
    preview_pivot,
)
from .probe import probe_target_url

ensure_bootstrap_admin()

app = FastAPI(
    title="FofaGraph API",
    description="Interactive FOFA Asset Correlation Graph & Infrastructure Pivoting Workbench",
    version=__version__,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _mask_key(key: str) -> str:
    if not key:
        return ""
    if len(key) <= 8:
        return "*" * len(key)
    return f"{key[:4]}{'*' * (len(key) - 8)}{key[-4:]}"


def _require_workspace(workspace_id: str) -> WorkspaceOut:
    ws = db.get_workspace(workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail="工作空间不存在")
    return ws


def _build_auth_response(user: Dict[str, Any], token: str, expires_at: str) -> JSONResponse:
    user_out = UserOut(
        id=user["id"],
        username=user["username"],
        role=user["role"],
        created_at=user["created_at"],
    )
    resp = JSONResponse(
        content={
            "token": token,
            "expires_at": expires_at,
            "user": user_out.model_dump(),
        }
    )
    resp.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        max_age=settings.session_ttl_days * 86400,
    )
    return resp


# ---------- Public Health & Auth Endpoints ----------
@app.get("/api/health")
async def health() -> Dict[str, Any]:
    return {"status": "ok", "version": __version__}


@app.get("/api/auth/status")
async def auth_status() -> Dict[str, Any]:
    return {
        "initialized": db.count_users() > 0,
        "version": __version__,
    }


@app.post("/api/auth/setup")
async def auth_setup(req: AuthCredentialsRequest) -> JSONResponse:
    if db.count_users() > 0:
        raise HTTPException(status_code=400, detail="管理员账户已初始化，请直接登录")
    username = req.username.strip()
    if not username:
        raise HTTPException(status_code=400, detail="用户名不能为空")
    user = db.create_user(username=username, password_hash=hash_password(req.password), role="admin")
    token, expires_at = issue_session(user["id"])
    return _build_auth_response(user, token, expires_at)


@app.post("/api/auth/login")
async def auth_login(req: AuthCredentialsRequest) -> JSONResponse:
    if db.count_users() == 0:
        raise HTTPException(status_code=400, detail="系统尚未初始化账户，请先设置管理员账号")
    user = db.get_user_by_username(req.username)
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="用户名或密码错误")
    token, expires_at = issue_session(user["id"])
    return _build_auth_response(user, token, expires_at)


@app.post("/api/auth/logout")
async def auth_logout(request: Request, user: Dict[str, Any] = Depends(require_auth)) -> JSONResponse:
    token = getattr(request.state, "auth_token", "")
    if token:
        db.delete_session(token)
    resp = JSONResponse(content={"logged_out": True})
    resp.delete_cookie(SESSION_COOKIE_NAME)
    return resp


@app.get("/api/auth/me", response_model=UserOut)
async def auth_me(user: Dict[str, Any] = Depends(require_auth)) -> UserOut:
    return UserOut(
        id=user["id"],
        username=user["username"],
        role=user["role"],
        created_at=user["created_at"],
    )


@app.post("/api/auth/password")
async def auth_change_password(
    req: ChangePasswordRequest,
    user: Dict[str, Any] = Depends(require_auth),
) -> JSONResponse:
    full_user = db.get_user_by_id(user["id"])
    if not full_user or not verify_password(req.current_password, full_user["password_hash"]):
        raise HTTPException(status_code=400, detail="当前密码不正确")
    db.update_user_password(full_user["id"], hash_password(req.new_password))
    # Issue a fresh session for the current client while old sessions are invalidated
    token, expires_at = issue_session(full_user["id"])
    return _build_auth_response(full_user, token, expires_at)


# ---------- Protected API Router (Requires Authentication) ----------
protected = APIRouter(prefix="/api", dependencies=[Depends(require_auth)])


@protected.get("/settings", response_model=SettingsOut)
async def get_settings() -> SettingsOut:
    cfg = db.get_runtime_config()
    key = cfg["fofa_api_key"]
    return SettingsOut(
        fofa_api_base=cfg["fofa_api_base"],
        fofa_api_key_configured=bool(key),
        fofa_api_key_masked=_mask_key(key),
        cache_ttl_hours=cfg["cache_ttl_hours"],
        default_fetch_size=cfg["default_fetch_size"],
    )


@protected.put("/settings", response_model=SettingsOut)
async def update_settings(req: SettingsUpdateRequest) -> SettingsOut:
    if req.fofa_api_base is not None:
        base = req.fofa_api_base.strip().rstrip("/")
        if base and not base.startswith(("http://", "https://")):
            base = f"https://{base}"
        db.set_setting("fofa_api_base", base or "https://fofa.info")
    if req.fofa_api_key is not None:
        db.set_setting("fofa_api_key", req.fofa_api_key.strip())
    if req.cache_ttl_hours is not None:
        db.set_setting("cache_ttl_hours", str(req.cache_ttl_hours))
    if req.default_fetch_size is not None:
        db.set_setting("default_fetch_size", str(req.default_fetch_size))
    return await get_settings()


@protected.get("/fofa/account")
async def get_fofa_account() -> Dict[str, Any]:
    try:
        info = await fofa_client.get_account_info(force_refresh=True)
        return {"connected": True, "account": info}
    except FofaAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


# ---------- Cache & Audit ----------
@protected.get("/audit", response_model=List[AuditLogOut])
async def list_audit(limit: int = Query(default=100, ge=1, le=500)) -> List[AuditLogOut]:
    return [AuditLogOut(**row) for row in db.list_audit_logs(limit=limit)]


@protected.get("/cache/stats")
async def get_cache_stats() -> Dict[str, Any]:
    return db.cache_stats()


@protected.delete("/cache")
async def clear_cache() -> Dict[str, Any]:
    cleared = db.clear_cache()
    return {"cleared": cleared}


# ---------- Workspaces ----------
@protected.get("/workspaces", response_model=List[WorkspaceOut])
async def list_workspaces() -> List[WorkspaceOut]:
    return db.list_workspaces()


@protected.post("/workspaces", response_model=WorkspaceOut)
async def create_workspace(req: WorkspaceCreate) -> WorkspaceOut:
    return db.create_workspace(name=req.name, description=req.description)


@protected.post("/workspaces/demo", response_model=WorkspaceOut)
async def create_demo() -> WorkspaceOut:
    return create_demo_workspace()


@protected.post("/workspaces/demo/stream")
async def stream_demo(speed: str = Query(default="normal")) -> StreamingResponse:
    return StreamingResponse(
        run_demo_playback_stream(speed=speed),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@protected.patch("/workspaces/{workspace_id}", response_model=WorkspaceOut)
async def update_workspace(workspace_id: str, req: WorkspaceUpdate) -> WorkspaceOut:
    ws = db.update_workspace(workspace_id, req.name, req.description)
    if not ws:
        raise HTTPException(status_code=404, detail="工作空间不存在")
    return ws


@protected.delete("/workspaces/{workspace_id}")
async def delete_workspace(workspace_id: str) -> Dict[str, Any]:
    if not db.delete_workspace(workspace_id):
        raise HTTPException(status_code=404, detail="工作空间不存在")
    return {"deleted": True}


# ---------- Graph State & Nodes ----------
@protected.get("/workspaces/{workspace_id}/graph", response_model=GraphStateOut)
async def get_graph(workspace_id: str) -> GraphStateOut:
    ws = _require_workspace(workspace_id)
    nodes = db.list_nodes(workspace_id)
    edges = db.list_edges(workspace_id)
    return GraphStateOut(
        workspace=ws,
        nodes=nodes,
        edges=edges,
        stats=compute_graph_stats(nodes, edges),
    )


@protected.delete("/workspaces/{workspace_id}/graph")
async def clear_graph(workspace_id: str) -> Dict[str, Any]:
    _require_workspace(workspace_id)
    db.clear_workspace_graph(workspace_id)
    return {"cleared": True}


@protected.get("/workspaces/{workspace_id}/nodes/{node_id}/pivots", response_model=List[PivotOption])
async def get_node_pivots(workspace_id: str, node_id: str) -> List[PivotOption]:
    _require_workspace(workspace_id)
    node = db.get_node(workspace_id, node_id)
    if not node:
        raise HTTPException(status_code=404, detail="节点不存在")
    return get_pivot_options(node)


@protected.patch("/workspaces/{workspace_id}/nodes/{node_id}", response_model=GraphNodeOut)
async def patch_node(workspace_id: str, node_id: str, req: NodeUpdateRequest) -> GraphNodeOut:
    _require_workspace(workspace_id)
    updated = db.update_node(workspace_id, node_id, req.model_dump(exclude_unset=True))
    if not updated:
        raise HTTPException(status_code=404, detail="节点不存在")
    return updated


@protected.put("/workspaces/{workspace_id}/positions")
async def save_positions(workspace_id: str, req: NodePositionsBatchRequest) -> Dict[str, Any]:
    _require_workspace(workspace_id)
    count = db.batch_update_positions(workspace_id, [(p.id, p.x, p.y) for p in req.positions])
    return {"updated": count}


@protected.delete("/workspaces/{workspace_id}/nodes/{node_id}")
async def remove_node(workspace_id: str, node_id: str) -> Dict[str, Any]:
    _require_workspace(workspace_id)
    if not db.delete_node(workspace_id, node_id):
        raise HTTPException(status_code=404, detail="节点不存在")
    return {"deleted": True}


# ---------- Seeding (Entity / Query / Active URL Probe) ----------
@protected.post("/workspaces/{workspace_id}/seed/entity")
async def seed_entity(workspace_id: str, req: SeedEntityRequest) -> Dict[str, Any]:
    _require_workspace(workspace_id)
    inferred_type, clean_val = infer_node_type(req.input_value)
    final_type = req.node_type or inferred_type
    node, _ = db.upsert_node(
        workspace_id=workspace_id,
        node_type=final_type,
        value=clean_val,
        label=clean_val,
        tags=["起点种子"],
        source_query=f"seed:{clean_val}",
    )

    pivot_result = None
    if req.auto_expand:
        opts = get_pivot_options(node)
        if opts:
            try:
                pivot_result = await execute_pivot(
                    workspace_id,
                    PivotExecuteRequest(
                        node_id=node.id,
                        action=opts[0].action,
                        size=req.size,
                        exclude_honeypot=req.exclude_honeypot,
                    ),
                )
            except FofaAPIError as exc:
                raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    return {
        "seed_node": node.model_dump(),
        "pivot_result": pivot_result.model_dump() if pivot_result else None,
    }


@protected.post("/workspaces/{workspace_id}/seed/query", response_model=PivotExecuteResponse)
async def seed_query(workspace_id: str, req: SeedQueryRequest) -> PivotExecuteResponse:
    _require_workspace(workspace_id)
    final_query = build_filtered_query(req.query, exclude_honeypot=req.exclude_honeypot)
    try:
        records, total, cached, warnings = await fofa_client.search_assets(
            query=final_query,
            size=req.size,
            full=req.full,
            use_next=req.use_next,
            workspace_id=workspace_id,
        )
    except FofaAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    nodes, edges = ingest_fofa_records(workspace_id, records, source_query=final_query)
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


@protected.post("/workspaces/{workspace_id}/seed/probe")
async def seed_probe(workspace_id: str, req: SeedProbeRequest) -> Dict[str, Any]:
    _require_workspace(workspace_id)
    try:
        res = await probe_target_url(workspace_id, req.url, timeout=req.timeout)
        res["added_nodes"] = [n.model_dump() for n in res["added_nodes"]]
        res["added_edges"] = [e.model_dump() for e in res["added_edges"]]
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# ---------- Pivoting (Preview Guard, Execute & Auto-Pivot SSE) ----------
@protected.post("/workspaces/{workspace_id}/pivot/preview", response_model=PivotPreviewResponse)
async def api_preview_pivot(workspace_id: str, req: PivotPreviewRequest) -> PivotPreviewResponse:
    _require_workspace(workspace_id)
    try:
        return await preview_pivot(workspace_id, req)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except FofaAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@protected.post("/workspaces/{workspace_id}/pivot/execute", response_model=PivotExecuteResponse)
async def api_execute_pivot(workspace_id: str, req: PivotExecuteRequest) -> PivotExecuteResponse:
    _require_workspace(workspace_id)
    try:
        return await execute_pivot(workspace_id, req)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except FofaAPIError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@protected.post("/workspaces/{workspace_id}/auto-pivot/stream")
async def api_auto_pivot_stream(workspace_id: str, req: AutoPivotRequest) -> StreamingResponse:
    _require_workspace(workspace_id)
    return StreamingResponse(
        run_auto_pivot_stream(workspace_id, req),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ---------- Graph Analysis & Exports ----------
@protected.post("/workspaces/{workspace_id}/path", response_model=PathFindResponse)
async def api_find_path(workspace_id: str, req: PathFindRequest) -> PathFindResponse:
    _require_workspace(workspace_id)
    nodes = db.list_nodes(workspace_id)
    edges = db.list_edges(workspace_id)
    return find_shortest_path(nodes, edges, req.source_id, req.target_id, ignore_noise=req.ignore_noise)


@protected.get("/workspaces/{workspace_id}/export/{fmt}")
async def api_export(workspace_id: str, fmt: str) -> Response:
    ws = _require_workspace(workspace_id)
    nodes = db.list_nodes(workspace_id)
    edges = db.list_edges(workspace_id)
    fmt_lower = fmt.lower()

    if fmt_lower == "json":
        content = export_json_bundle(ws, nodes, edges)
        return Response(
            content=content,
            media_type="application/json; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{ws.id}.json"'},
        )
    if fmt_lower == "graphml":
        content = export_graphml(ws, nodes, edges)
        return Response(
            content=content,
            media_type="application/xml; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{ws.id}.graphml"'},
        )
    if fmt_lower in ("md", "markdown"):
        content = export_markdown_report(ws, nodes, edges)
        return PlainTextResponse(
            content=content,
            media_type="text/markdown; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{ws.id}-report.md"'},
        )

    raise HTTPException(status_code=400, detail=f"不支持的导出格式: {fmt}")


app.include_router(protected)


# ---------- Serve Built Frontend Assets (Production Single-Server Mode) ----------
if settings.frontend_dist_dir.exists() and (settings.frontend_dist_dir / "index.html").exists():
    assets_dir = settings.frontend_dist_dir / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str) -> FileResponse:
        candidate = settings.frontend_dist_dir / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(settings.frontend_dist_dir / "index.html"))
