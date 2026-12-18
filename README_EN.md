# FofaGraph

**Interactive FOFA Asset Correlation Graph & Autonomous Multi-Hop Pivoting Workbench**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-10b981.svg)](https://xunmint.github.io/FofaGraph/)
[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](LICENSE)
[![Python](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](pyproject.toml)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688.svg)](backend/fofagraph/app.py)
[![AntV G6](https://img.shields.io/badge/Graph-AntV%20G6%20v5-7c3aed.svg)](frontend/package.json)
[![i18n](https://img.shields.io/badge/i18n-中文%20%2F%20English-zinc.svg)](README.md)

**[🚀 Try Online Demo](https://xunmint.github.io/FofaGraph/)** · [中文文档](README.md)

<p align="center">
  <img src="docs/assets/demo-auto-pivot.gif" alt="FofaGraph Autonomous Multi-Hop Pivoting Demo" width="100%" />
</p>

---

## Overview

**FofaGraph** is a local-first, open-source visual pivoting workbench designed for External Attack Surface Management (ASM), infrastructure correlation, and defensive threat intelligence built on top of the **FOFA Cyberspace Mapping API**.

Instead of manually copying IPs, certificates, and icon hashes across spreadsheet tabs, FofaGraph turns FOFA queries into an interactive **AntV G6 v5** graph canvas.

### Key Features

* **Autonomous Multi-Hop Pivoting (Auto-Pivot)**: Start from a single seed or any canvas node. The engine prioritizes high-signal pivots (`Icon > Cert > JARM > ICP > FID > Domain > IP`), automatically skips CDN/noise nodes and high-volume queries, and streams live graph growth via SSE.
* **9-Entity Graph Model & Query Volume Preview**: Right-click any `IP`, `Domain`, `Service`, `Cert`, `Icon`, `JARM`, `ICP`, `ASN`, or `FID` node to preview hit counts via `/api/v1/search/stats` before fetching records.
* **Shortest Path Correlation (`Shift + Click`)**: `Shift + Click` any two entities on the canvas to compute and highlight the shortest correlation chain connecting them (`Esc` or click canvas to reset).
* **Visual Clarity & Noise Filtering**: Built-in CDN/WAF & honeypot detection, **smart leaf-port cluster folding** (click dashed cluster nodes/edges to expand on demand), and **1-hop hover neighborhood spotlight**.
* **Active URL Fingerprint Probe**: Supply a target URL to resolve its IP, compute FOFA-compatible MurmurHash3 `icon_hash` (with live thumbnail rendering), and extract TLS X.509 certificate metadata.
* **Built-in Account Auth & Local-First SQLite Storage**: `scrypt`-hashed credentials, first-run admin setup wizard, full API session protection, analyst tags & notes, audit logs, and zero-cost local response caching.
* **Zero-Key 6-Stage Live Demo Playback**: Replay a full sanitized cross-region investigation step-by-step without configuring an API key.
* **Multi-Format Export & Bilingual UI**: Built-in English/Chinese UI plus export to high-res PNG, GraphML (Gephi/Maltego), JSON bundles, and Markdown intelligence reports.

---

## Feature Demos

### 1. Autonomous 6-Stage Multi-Hop Pivoting
![Autonomous Multi-Hop Pivoting](docs/assets/demo-auto-pivot.gif)

### 2. Multi-Layout Switching, Leaf Port Folding & Node Inspector
![Interactive Graph Exploration](docs/assets/demo-explore.gif)

### 3. Shortest Correlation Path Finder (`Shift + Click`)
![Shortest Path Finder](docs/assets/demo-path-finder.gif)

### 4. Multi-Format Report Export & Built-in Authentication
![Report Export & Authentication](docs/assets/demo-export-auth.gif)

---

## Quick Start

### Local Setup

```bash
# 1. Start the Python FastAPI backend (Python 3.10+)
pip install -r requirements.txt
PYTHONPATH=backend python -m fofagraph --host 127.0.0.1 --port 8765

# 2. Start the React + AntV G6 frontend (Node.js 18+)
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`, complete the first-run admin account setup, and configure your FOFA API Key via the top-right **Settings** button (or click **Live Demo** immediately without a key).

### Docker Compose

```bash
cp .env.example .env
# Optional: pre-configure FOFAGRAPH_ADMIN_PASSWORD and FOFA_API_KEY in .env
docker compose up -d --build
```

Then visit `http://127.0.0.1:8765`.

---

## Legal Disclaimer

FofaGraph is open-source software released under the MIT License for non-commercial use. It is intended strictly for **authorized security research, external attack surface management (ASM), and defensive infrastructure analysis**. Users are solely responsible for complying with all applicable laws and regulations.

---

## Acknowledgments

* Powered by **[FOFA Cyberspace Mapping Engine](https://fofa.info/)** — special thanks to the FOFA team for their comprehensive cyberspace mapping APIs.
* Built with **AntV G6** and **FastAPI**.
