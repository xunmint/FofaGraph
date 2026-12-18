from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env if present in current working directory or project root
PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT / ".env", override=False)
load_dotenv(Path.cwd() / ".env", override=False)


class Settings:
    """Application bootstrap settings loaded from environment variables."""

    def __init__(self) -> None:
        self.host: str = os.getenv("FOFAGRAPH_HOST", "127.0.0.1")
        self.port: int = int(os.getenv("FOFAGRAPH_PORT", "8765"))
        raw_data_dir = os.getenv("FOFAGRAPH_DATA_DIR", str(PROJECT_ROOT / "data"))
        self.data_dir: Path = Path(raw_data_dir).expanduser().resolve()
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.db_path: Path = self.data_dir / "fofagraph.db"

        self.default_fofa_base: str = os.getenv("FOFA_API_BASE", "https://fofa.info").rstrip("/")
        self.default_fofa_key: str = os.getenv("FOFA_API_KEY", "").strip()
        self.default_cache_ttl_hours: int = int(os.getenv("FOFAGRAPH_CACHE_TTL_HOURS", "24"))
        self.http_timeout: float = float(os.getenv("FOFAGRAPH_HTTP_TIMEOUT", "20"))
        self.admin_username: str = os.getenv("FOFAGRAPH_ADMIN_USER", "admin").strip() or "admin"
        self.admin_password: str = os.getenv("FOFAGRAPH_ADMIN_PASSWORD", "").strip()
        self.session_ttl_days: int = int(os.getenv("FOFAGRAPH_SESSION_TTL_DAYS", "7"))
        self.frontend_dist_dir: Path = PROJECT_ROOT / "frontend" / "dist"


settings = Settings()
