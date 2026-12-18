from __future__ import annotations

from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class NodeType(str, Enum):
    IP = "IP"
    DOMAIN = "Domain"
    SERVICE = "Service"
    CERT = "Cert"
    ICON = "Icon"
    JARM = "JARM"
    ICP = "ICP"
    ASN = "ASN"
    FID = "FID"


class EdgeType(str, Enum):
    RESOLVES_TO = "RESOLVES_TO"
    EXPOSES = "EXPOSES"
    USES_CERT = "USES_CERT"
    HAS_ICON = "HAS_ICON"
    HAS_JARM = "HAS_JARM"
    MATCHES_FID = "MATCHES_FID"
    REGISTERED_BY = "REGISTERED_BY"
    BELONGS_TO_ASN = "BELONGS_TO_ASN"
    SAME_SUBNET = "SAME_SUBNET"
    RELATED_TO = "RELATED_TO"


class WorkspaceCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    description: str = Field(default="", max_length=500)


class WorkspaceUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    description: Optional[str] = Field(default=None, max_length=500)


class WorkspaceOut(BaseModel):
    id: str
    name: str
    description: str
    node_count: int = 0
    edge_count: int = 0
    created_at: str
    updated_at: str


class GraphNodeOut(BaseModel):
    id: str
    workspace_id: str
    node_type: NodeType
    value: str
    label: str
    properties: Dict[str, Any] = Field(default_factory=dict)
    tags: List[str] = Field(default_factory=list)
    note: str = ""
    color: Optional[str] = None
    is_noise: bool = False
    noise_reason: str = ""
    collapsed: bool = False
    x: Optional[float] = None
    y: Optional[float] = None
    source_query: str = ""
    created_at: str
    updated_at: str


class GraphEdgeOut(BaseModel):
    id: str
    workspace_id: str
    source_id: str
    target_id: str
    edge_type: EdgeType
    label: str = ""
    properties: Dict[str, Any] = Field(default_factory=dict)
    created_at: str


class GraphStateOut(BaseModel):
    workspace: WorkspaceOut
    nodes: List[GraphNodeOut]
    edges: List[GraphEdgeOut]
    stats: Dict[str, Any] = Field(default_factory=dict)


class NodeUpdateRequest(BaseModel):
    label: Optional[str] = None
    tags: Optional[List[str]] = None
    note: Optional[str] = None
    color: Optional[str] = None
    collapsed: Optional[bool] = None
    is_noise: Optional[bool] = None
    noise_reason: Optional[str] = None
    x: Optional[float] = None
    y: Optional[float] = None


class NodePositionItem(BaseModel):
    id: str
    x: float
    y: float


class NodePositionsBatchRequest(BaseModel):
    positions: List[NodePositionItem]


class SeedEntityRequest(BaseModel):
    input_value: str = Field(..., min_length=1, max_length=1000)
    node_type: Optional[NodeType] = None
    auto_expand: bool = False
    size: int = Field(default=30, ge=1, le=2000)
    exclude_honeypot: bool = True


class SeedQueryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    size: int = Field(default=50, ge=1, le=2000)
    full: bool = False
    exclude_honeypot: bool = True
    use_next: bool = False


class SeedProbeRequest(BaseModel):
    url: str = Field(..., min_length=4, max_length=1000)
    timeout: float = Field(default=10.0, ge=2.0, le=30.0)


class PivotOption(BaseModel):
    action: str
    title: str
    description: str
    query: str
    endpoint: str  # "search" or "host"


class PivotPreviewRequest(BaseModel):
    node_id: str
    action: str
    exclude_honeypot: bool = True
    status_200_only: bool = False
    country: Optional[str] = None
    extra_filter: str = ""
    full: bool = False


class PivotPreviewResponse(BaseModel):
    node_id: str
    action: str
    query: str
    endpoint: str
    estimated_total: int
    risk_level: str  # "safe" | "warning" | "danger"
    risk_message: str
    noise_warning: str = ""
    top_countries: List[Dict[str, Any]] = Field(default_factory=list)
    top_ports: List[Dict[str, Any]] = Field(default_factory=list)
    top_titles: List[Dict[str, Any]] = Field(default_factory=list)
    top_servers: List[Dict[str, Any]] = Field(default_factory=list)
    cached: bool = False


class PivotExecuteRequest(BaseModel):
    node_id: str
    action: str
    size: int = Field(default=50, ge=1, le=2000)
    exclude_honeypot: bool = True
    status_200_only: bool = False
    country: Optional[str] = None
    extra_filter: str = ""
    full: bool = False
    use_next: bool = False
    force_refresh: bool = False


class PivotExecuteResponse(BaseModel):
    query: str
    endpoint: str
    fetched_records: int
    total_available: int
    added_nodes: List[GraphNodeOut]
    added_edges: List[GraphEdgeOut]
    cached: bool = False
    warnings: List[str] = Field(default_factory=list)


class PathFindRequest(BaseModel):
    source_id: str
    target_id: str
    ignore_noise: bool = False


class PathFindResponse(BaseModel):
    found: bool
    node_ids: List[str] = Field(default_factory=list)
    edge_ids: List[str] = Field(default_factory=list)
    hop_count: int = 0
    summary: str = ""


class SettingsUpdateRequest(BaseModel):
    fofa_api_base: Optional[str] = None
    fofa_api_key: Optional[str] = None
    cache_ttl_hours: Optional[int] = Field(default=None, ge=0, le=720)
    default_fetch_size: Optional[int] = Field(default=None, ge=10, le=1000)


class SettingsOut(BaseModel):
    fofa_api_base: str
    fofa_api_key_configured: bool
    fofa_api_key_masked: str
    cache_ttl_hours: int
    default_fetch_size: int


class AuditLogOut(BaseModel):
    id: int
    workspace_id: str
    endpoint: str
    query_text: str
    result_count: int
    cached: bool
    duration_ms: int
    error_msg: str
    created_at: str


class AutoPivotRequest(BaseModel):
    seed_input: Optional[str] = Field(default=None, max_length=1000)
    start_node_id: Optional[str] = None
    enable_url_probe: bool = True
    max_depth: int = Field(default=2, ge=1, le=3)
    max_steps: int = Field(default=6, ge=1, le=20)
    per_step_size: int = Field(default=30, ge=5, le=200)
    max_pivot_hits: int = Field(default=500, ge=10, le=50000)
    skip_noise: bool = True
    exclude_honeypot: bool = True
    allowed_types: List[NodeType] = Field(
        default_factory=lambda: [
            NodeType.DOMAIN,
            NodeType.IP,
            NodeType.ICON,
            NodeType.CERT,
            NodeType.JARM,
            NodeType.ICP,
            NodeType.FID,
        ]
    )


class AuthCredentialsRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=64)
    password: str = Field(..., min_length=6, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=6, max_length=128)


class UserOut(BaseModel):
    id: str
    username: str
    role: str
    created_at: str
