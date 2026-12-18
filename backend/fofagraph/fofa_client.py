from __future__ import annotations

import asyncio
import base64
import hashlib
import time
from typing import Any, Dict, List, Optional, Tuple

import httpx

from .config import settings
from .database import db

# Official FOFA API field names, ordered from highest membership tier to universal basic tier
RICH_SEARCH_FIELDS = [
    "host",
    "ip",
    "port",
    "protocol",
    "domain",
    "title",
    "server",
    "country_name",
    "city",
    "as_number",
    "as_organization",
    "icp",
    "jarm",
    "icon_hash",
    "fid",
    "product",
    "certs_subject_cn",
    "certs_subject_org",
    "certs_issuer_org",
    "cert",
]

FINGERPRINT_NO_CERT_FIELDS = [
    "host",
    "ip",
    "port",
    "protocol",
    "domain",
    "title",
    "server",
    "country_name",
    "city",
    "as_number",
    "as_organization",
    "icp",
    "jarm",
    "icon_hash",
    "fid",
    "product",
]

STANDARD_SEARCH_FIELDS = [
    "host",
    "ip",
    "port",
    "protocol",
    "domain",
    "title",
    "server",
    "country_name",
    "as_number",
    "as_organization",
    "icp",
    "cert",
]

BASIC_SEARCH_FIELDS = [
    "host",
    "ip",
    "port",
    "protocol",
    "domain",
    "title",
    "server",
    "country_name",
    "as_number",
    "as_organization",
]


class FofaAPIError(Exception):
    """Structured exception for FOFA API failures."""

    def __init__(self, message: str, status_code: int = 400, raw_code: Optional[str] = None) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.raw_code = raw_code


class EndpointRateLimiter:
    """Async per-endpoint minimum interval limiter to respect FOFA API rate limits."""

    def __init__(self) -> None:
        self._locks: Dict[str, asyncio.Lock] = {}
        self._last_call: Dict[str, float] = {}
        self._intervals: Dict[str, float] = {
            "host": 1.05,     # Official FOFA host endpoint limit: 1 req / sec
            "stats": 5.05,    # Official FOFA stats endpoint limit: 1 req / 5 sec
            "search": 0.45,
            "info": 0.3,
        }

    async def wait(self, bucket: str) -> None:
        lock = self._locks.setdefault(bucket, asyncio.Lock())
        interval = self._intervals.get(bucket, 0.5)
        async with lock:
            now = time.monotonic()
            last = self._last_call.get(bucket, 0.0)
            delta = now - last
            if delta < interval:
                await asyncio.sleep(interval - delta)
            self._last_call[bucket] = time.monotonic()


class FofaClient:
    """Async FOFA API client supporting info/my, search/all, search/next, search/stats, and host."""

    def __init__(self) -> None:
        self._limiter = EndpointRateLimiter()
        self._best_field_tier: Dict[str, int] = {}
        self._stats_unsupported: set[str] = set()

    @staticmethod
    def _runtime_creds() -> Tuple[str, str, int]:
        cfg = db.get_runtime_config()
        api_base = cfg["fofa_api_base"].rstrip("/")
        api_key = cfg["fofa_api_key"].strip()
        cache_ttl = int(cfg["cache_ttl_hours"])
        if not api_key:
            raise FofaAPIError(
                "尚未配置 FOFA API Key。请点击右上角“设置”填入 Key，或先点击“加载演示案例”零 Key 体验。",
                status_code=400,
            )
        return api_base, api_key, cache_ttl

    @staticmethod
    def _encode_query(query: str) -> str:
        return base64.b64encode(query.encode("utf-8")).decode("ascii")

    @staticmethod
    def _make_cache_key(api_base: str, endpoint: str, params: Dict[str, Any]) -> str:
        # Exclude api key from cache key so changing key preserves cache safely per base URL
        clean = {k: v for k, v in sorted(params.items()) if k != "key"}
        raw = f"{api_base}|{endpoint}|{clean}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    async def _request(
        self,
        endpoint: str,
        params: Dict[str, Any],
        bucket: str,
        workspace_id: str = "",
        query_text: str = "",
        use_cache: bool = True,
        force_refresh: bool = False,
    ) -> Tuple[Dict[str, Any], bool]:
        api_base, api_key, cache_ttl = self._runtime_creds()
        cache_key = self._make_cache_key(api_base, endpoint, params)

        if use_cache and not force_refresh and cache_ttl > 0:
            cached_data = db.get_cache(cache_key)
            if cached_data is not None:
                count = self._extract_result_count(endpoint, cached_data)
                db.add_audit_log(workspace_id, endpoint, query_text, count, True, 0)
                return cached_data, True

        await self._limiter.wait(bucket)
        url = f"{api_base}{endpoint}"
        req_params = {**params, "key": api_key}
        t0 = time.monotonic()

        try:
            async with httpx.AsyncClient(timeout=settings.http_timeout, follow_redirects=True) as client:
                resp = await client.get(url, params=req_params)
                duration_ms = int((time.monotonic() - t0) * 1000)
                if resp.status_code >= 400:
                    msg = f"HTTP {resp.status_code}: {resp.text[:240]}"
                    db.add_audit_log(workspace_id, endpoint, query_text, 0, False, duration_ms, msg)
                    raise FofaAPIError(msg, status_code=resp.status_code)

                try:
                    payload = resp.json()
                except ValueError as exc:
                    snippet = resp.text.strip()[:160].replace("\n", " ")
                    msg = f"上游接口 ({endpoint}) 返回了非 JSON 响应（可能是接口不支持或服务端异常）: {snippet}"
                    db.add_audit_log(workspace_id, endpoint, query_text, 0, False, duration_ms, msg)
                    raise FofaAPIError(msg, status_code=502) from exc
        except httpx.RequestError as exc:
            duration_ms = int((time.monotonic() - t0) * 1000)
            msg = f"无法连接 FOFA 接口 ({api_base}): {exc}"
            db.add_audit_log(workspace_id, endpoint, query_text, 0, False, duration_ms, msg)
            raise FofaAPIError(msg, status_code=502) from exc

        if payload.get("error"):
            errmsg = str(payload.get("errmsg") or "FOFA API 返回未知错误")
            db.add_audit_log(workspace_id, endpoint, query_text, 0, False, duration_ms, errmsg)
            raise FofaAPIError(errmsg, status_code=400, raw_code=errmsg)

        count = self._extract_result_count(endpoint, payload)
        db.add_audit_log(workspace_id, endpoint, query_text, count, False, duration_ms)

        if use_cache and cache_ttl > 0:
            db.set_cache(cache_key, endpoint, query_text, payload, cache_ttl)

        return payload, False

    @staticmethod
    def _extract_result_count(endpoint: str, payload: Dict[str, Any]) -> int:
        if "results" in payload and isinstance(payload["results"], list):
            return len(payload["results"])
        if "ports" in payload and isinstance(payload["ports"], list):
            return len(payload["ports"])
        if "size" in payload and isinstance(payload["size"], int):
            return payload["size"]
        return 0

    async def get_account_info(self, force_refresh: bool = True) -> Dict[str, Any]:
        payload, _ = await self._request(
            endpoint="/api/v1/info/my",
            params={},
            bucket="info",
            query_text="info/my",
            use_cache=not force_refresh,
            force_refresh=force_refresh,
        )
        return payload

    async def search_stats(
        self,
        query: str,
        fields: str = "country,port,title,server",
        workspace_id: str = "",
        force_refresh: bool = False,
    ) -> Tuple[Dict[str, Any], bool]:
        """Call /api/v1/search/stats; fallback to size=1 search if mirror or tier lacks stats."""
        qbase64 = self._encode_query(query)
        api_base, _, _ = self._runtime_creds()
        if api_base not in self._stats_unsupported:
            try:
                return await self._request(
                    endpoint="/api/v1/search/stats",
                    params={"qbase64": qbase64, "fields": fields},
                    bucket="stats",
                    workspace_id=workspace_id,
                    query_text=query,
                    use_cache=True,
                    force_refresh=force_refresh,
                )
            except FofaAPIError as exc:
                if exc.status_code >= 500 or "非 JSON" in exc.message:
                    self._stats_unsupported.add(api_base)

        # Graceful fallback: query 1 row via search/all to get exact `size`
        fallback, cached = await self._request(
            endpoint="/api/v1/search/all",
            params={"qbase64": qbase64, "size": 1, "fields": "host"},
            bucket="search",
            workspace_id=workspace_id,
            query_text=f"[count] {query}",
            use_cache=True,
            force_refresh=force_refresh,
        )
        return {
            "size": int(fallback.get("size", 0)),
            "aggs": {},
            "distinct": {},
            "fallback": True,
        }, cached

    async def host_detail(
        self,
        host: str,
        detail: bool = True,
        workspace_id: str = "",
        force_refresh: bool = False,
    ) -> Tuple[Dict[str, Any], bool]:
        return await self._request(
            endpoint=f"/api/v1/host/{host}",
            params={"detail": "true" if detail else "false"},
            bucket="host",
            workspace_id=workspace_id,
            query_text=f"host:{host}",
            use_cache=True,
            force_refresh=force_refresh,
        )

    async def search_assets(
        self,
        query: str,
        size: int = 50,
        full: bool = False,
        use_next: bool = False,
        workspace_id: str = "",
        force_refresh: bool = False,
    ) -> Tuple[List[Dict[str, Any]], int, bool, List[str]]:
        """
        Execute asset search via /api/v1/search/all or /api/v1/search/next.
        Automatically downgrades field list if the user's membership lacks advanced fields.
        Returns: (records_as_dicts, total_size, cached, warnings)
        """
        qbase64 = self._encode_query(query)
        warnings: List[str] = []
        field_tiers = [
            ("完整指纹与证书字段", RICH_SEARCH_FIELDS),
            ("指纹扩展字段", FINGERPRINT_NO_CERT_FIELDS),
            ("标准资产字段", STANDARD_SEARCH_FIELDS),
            ("基础通用字段", BASIC_SEARCH_FIELDS),
        ]

        api_base, _, _ = self._runtime_creds()
        start_tier = self._best_field_tier.get(api_base, 0)
        last_err: Optional[FofaAPIError] = None
        for tier_idx in range(start_tier, len(field_tiers)):
            tier_name, fields = field_tiers[tier_idx]
            fields_str = ",".join(fields)
            try:
                if use_next:
                    records, total, cached = await self._search_with_next(
                        qbase64=qbase64,
                        query=query,
                        fields=fields,
                        fields_str=fields_str,
                        size=size,
                        full=full,
                        workspace_id=workspace_id,
                        force_refresh=force_refresh,
                    )
                else:
                    payload, cached = await self._request(
                        endpoint="/api/v1/search/all",
                        params={
                            "qbase64": qbase64,
                            "fields": fields_str,
                            "size": size,
                            "page": 1,
                            "full": "true" if full else "false",
                        },
                        bucket="search",
                        workspace_id=workspace_id,
                        query_text=query,
                        use_cache=True,
                        force_refresh=force_refresh,
                    )
                    total = int(payload.get("size", 0))
                    raw_rows = payload.get("results") or []
                    records = [self._zip_row(fields, row) for row in raw_rows]

                self._best_field_tier[api_base] = tier_idx
                if tier_idx > 0:
                    warnings.append(f"当前账号权限不支持部分高级字段，已自动降级为「{tier_name}」完成查询。")
                return records, total, cached, warnings

            except FofaAPIError as exc:
                last_err = exc
                err_lower = exc.message.lower()
                is_field_perm_error = any(
                    k in err_lower
                    for k in (
                        "field",
                        "820001",
                        "820031",
                        "vip",
                        "permission",
                        "invalid",
                        "权限",
                        "不支持",
                        "不被允许",
                        "无权",
                        "字段",
                    )
                )
                if is_field_perm_error and tier_idx < len(field_tiers) - 1:
                    continue
                raise

        if last_err:
            raise last_err
        return [], 0, False, warnings

    async def _search_with_next(
        self,
        qbase64: str,
        query: str,
        fields: List[str],
        fields_str: str,
        size: int,
        full: bool,
        workspace_id: str,
        force_refresh: bool,
    ) -> Tuple[List[Dict[str, Any]], int, bool]:
        """Paginate using /api/v1/search/next cursor API until `size` records are fetched."""
        collected: List[Dict[str, Any]] = []
        next_cursor: Optional[str] = None
        total = 0
        all_cached = True
        page_size = min(size, 500)

        while len(collected) < size:
            remaining = size - len(collected)
            params: Dict[str, Any] = {
                "qbase64": qbase64,
                "fields": fields_str,
                "size": min(page_size, remaining),
                "full": "true" if full else "false",
            }
            if next_cursor:
                params["next"] = next_cursor

            payload, cached = await self._request(
                endpoint="/api/v1/search/next",
                params=params,
                bucket="search",
                workspace_id=workspace_id,
                query_text=query,
                use_cache=True,
                force_refresh=force_refresh,
            )
            all_cached = all_cached and cached
            total = int(payload.get("size", total))
            raw_rows = payload.get("results") or []
            if not raw_rows:
                break
            collected.extend(self._zip_row(fields, row) for row in raw_rows)
            next_cursor = payload.get("next")
            if not next_cursor or len(raw_rows) < min(page_size, remaining):
                break

        return collected[:size], total, all_cached

    @staticmethod
    def _zip_row(fields: List[str], row: Any) -> Dict[str, Any]:
        if isinstance(row, dict):
            return row
        if isinstance(row, list):
            return {fields[i]: row[i] for i in range(min(len(fields), len(row)))}
        return {"host": str(row)}


fofa_client = FofaClient()
