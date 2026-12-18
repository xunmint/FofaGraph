# FofaGraph

**Interactive FOFA Asset Correlation Graph & Infrastructure Pivoting Workbench**

[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](LICENSE)
[![Python](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](pyproject.toml)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688.svg)](backend/fofagraph/app.py)
[![AntV G6](https://img.shields.io/badge/Graph-AntV%20G6%20v5-7c3aed.svg)](frontend/package.json)

[中文文档](README.md)

---

## Overview

**FofaGraph** is a local-first, open-source visual pivoting workbench designed for External Attack Surface Management (ASM), infrastructure correlation, and defensive threat intelligence built on top of the **FOFA Cyberspace Mapping API**.

Instead of manually copying IPs, certificates, and icon hashes across spreadsheet tabs, FofaGraph turns FOFA queries into an interactive **AntV G6 v5** graph canvas.

### Key Features

* **9-Entity Graph Model & One-Click Pivoting**: Right-click any `IP`, `Domain`, `Service`, `Cert`, `Icon`, `JARM`, `ICP`, `ASN`, or `FID` node to pivot across FOFA dimensions with automatic entity deduplication.
* **Pre-Expansion Quota Guard**: Automatically invokes `/api/v1/search/stats` before expanding a node to estimate hit volume, show top country/port distributions, and warn against high-cardinality or shared-template explosions.
* **CDN & Honeypot Noise Filtering**: Built-in detection rules for major CDN/WAF providers (Cloudflare, Akamai, Fastly, etc.) and honeypot heuristics with one-click noise hiding.
* **Active URL Fingerprint Probe**: Supply a target URL to resolve its IP, fetch its Favicon and compute FOFA-compatible MurmurHash3 `icon_hash` (with live thumbnail rendering on the canvas), and parse TLS X.509 certificate metadata as a starting seed cluster.
* **Shortest Path Correlation**: `Shift + Click` any two nodes to highlight the shortest correlation chain connecting them.
* **Local-First SQLite Storage & Zero-Cost Cache**: Persistent multi-workspace projects, analyst tags & Markdown notes, API audit logs, and configurable response caching to protect your FOFA query quota.
* **Zero-Key Offline Demo Mode**: Ships with a sanitized simulation dataset so you can explore the full graph experience immediately without an API key.
* **Multi-Format Export**: Export high-res PNG snapshots, GraphML (Gephi/Maltego compatible), JSON bundles, and structured Markdown investigation reports.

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

Open `http://localhost:5173` in your browser and configure your FOFA API Key via the top-right **Settings** button (custom API Base URLs are also supported).

### Docker Compose

```bash
cp .env.example .env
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
