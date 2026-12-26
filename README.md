# CS2 Replay Coach

**Live Web App:** [https://lexkozd.github.io/cs2-replay-coach/](https://lexkozd.github.io/cs2-replay-coach/) *(runs 100% locally in your browser using `cs2parser` WASM + `localStorage` — no install or server needed!)*

Local-first Counter-Strike 2 replay analyzer and coaching dashboard. Create your player profile, upload your `.dem` files, compare your performance against your CS2 Premier rank tier, and get deterministic, actionable coaching feedback — with zero cloud dependency or API keys required.

## Features

- **Player Profiles** — Create, switch, edit, and delete profiles using your in-game name, optional SteamID64, and CS2 Premier rank tier (`0-5k (Grey)` through `20k+ (Pink/Red)`).
- **Local `.dem` Replay Parsing** — Parses real Valve CS2 `.dem` replays via [`@laihoe/demoparser2`](https://github.com/LaihoE/demoparser) (Rust core via Node.js bridge), accurately filtering warmup rounds and tracking MR12 half-time side swaps.
- **8 Core CS2 KPIs** — `ADR`, `KAST %`, `Headshot %`, `K/D Ratio`, `Opening Duel Win %`, `Utility Dmg / Rd`, `Flash Assists`, and `Untraded Deaths %`.
- **Rank Benchmarking & Radar Charts** — Interactive Recharts Radar Chart comparing your match percentiles against your rank average, plus multi-metric trend lines across matches.
- **Rule-Based Coaching Engine** — Flags **What Went Well** (`>75th %ile`) and **Focus Areas** (`<35th %ile`, prioritized by win correlation) with map-aware, actionable CS2 tips.
- **Crowd-Sourced Rank Pool** — Every uploaded 10-player replay anonymously folds the other 9 lobby players into your selected rank tier's running benchmarks.
- **Replay Folder Auto-Watcher** — Point to your CS2 `replays` folder to batch-import new `.dem` files.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite, Tailwind CSS v4, Recharts, Lucide Icons |
| Backend | Python 3.10+, FastAPI, SQLAlchemy, SQLite |
| Replay Parser | Node.js 18+ with `@laihoe/demoparser2` (`backend/dem_bridge`) |
| Packaging | PyInstaller standalone executable (`CS2ReplayCoach.exe`) |
| CI | GitHub Actions (`.github/workflows/ci.yml`) |

## Project Structure

```text
cs2-replay-coach/
├── .github/workflows/ci.yml   # Backend pytest + frontend build CI
├── backend/
│   ├── dem_bridge/            # Node.js @laihoe/demoparser2 bridge
│   ├── coaching.py            # Percentile math & rule-based coaching tips
│   ├── database.py            # SQLite / SQLAlchemy engine config
│   ├── main.py                # FastAPI endpoints + SPA static serving
│   ├── models.py              # PlayerProfile, Match, PlayerStat, RankBenchmark
│   ├── parser.py              # Replay ingestion & KPI aggregator
│   ├── seed.py                # Static CS2 Premier rank benchmark baselines
│   ├── watcher.py             # Replay folder scanner
│   └── requirements.txt       # Python dependencies
├── frontend/                  # React + Vite + Tailwind + Recharts app
├── tests/                     # Backend pytest suite + JSON event fixture
├── launcher.py                # Single-process launcher (UI + API + auto browser)
├── CS2ReplayCoach.spec        # PyInstaller build specification
├── start-dev.ps1              # Launch backend + Vite dev server (Windows)
├── Start-CS2ReplayCoach.bat   # Double-click production launcher (Windows)
├── build-exe.ps1              # Rebuild dist/CS2ReplayCoach.exe (Windows)
└── sync-github.ps1            # One-command commit & push helper (Windows)
```

## Quick Start

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** (also checks `~/.local/node/` automatically)

### 1. Install Dependencies

```powershell
# Python backend virtual environment
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# Node.js CS2 demo parser bridge
cd backend\dem_bridge
npm ci
cd ..\..

# React frontend
cd frontend
npm ci --legacy-peer-deps
cd ..
```

### 2. Run the App

**Development mode (hot reload):**
```powershell
.\start-dev.ps1
```
Opens FastAPI on `http://127.0.0.1:8000` and Vite on `http://127.0.0.1:5173`.

**Single-process mode (serves built UI + API on one port):**
```powershell
cd frontend && npm run build && cd ..
.\Start-CS2ReplayCoach.bat
```
Or run directly on any OS:
```bash
python launcher.py
```

## Building a Standalone Windows Executable

```powershell
.\build-exe.ps1
```
Outputs `dist\CS2ReplayCoach.exe` bundling the backend, built frontend, Node.js, and `@laihoe/demoparser2`.

> **Note:** On PCs with Windows Application Control / Smart App Control enabled, unsigned locally-built `.exe` binaries may be blocked. Use `Start-CS2ReplayCoach.bat` instead on those machines.

## Running Tests

```bash
pytest tests/test_backend.py -v
```

## Automatic GitHub Sync

This repository includes a local `.git/hooks/post-commit` hook that pushes commits to `origin` automatically when configured, plus a helper script:

```powershell
.\sync-github.ps1 "Describe your update"
```

To skip auto-push for a single commit:
```powershell
$env:CS2_SKIP_AUTOPUSH = "1"
git commit -m "Local WIP commit"
```

## License

[MIT](LICENSE)
