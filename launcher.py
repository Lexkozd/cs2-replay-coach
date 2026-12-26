from __future__ import annotations

import argparse
import os
from pathlib import Path
import socket
import sys
import threading
import time
import webbrowser


def _app_base_dir() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent


def _resolve_data_dir(explicit: str | None) -> Path:
    if explicit:
        target = Path(explicit).expanduser().resolve()
        target.mkdir(parents=True, exist_ok=True)
        return target

    env_override = os.environ.get("CS2_COACH_DATA_DIR")
    if env_override:
        target = Path(env_override).expanduser().resolve()
        target.mkdir(parents=True, exist_ok=True)
        return target

    preferred = _app_base_dir() / "cs2_coach_data"
    try:
        preferred.mkdir(parents=True, exist_ok=True)
        probe = preferred / ".write_test"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink(missing_ok=True)
        return preferred
    except OSError:
        local_app_data = os.environ.get("LOCALAPPDATA") or str(Path.home())
        fallback = Path(local_app_data) / "CS2ReplayCoach"
        fallback.mkdir(parents=True, exist_ok=True)
        return fallback


def _pick_available_port(host: str, start_port: int, attempts: int = 20) -> int:
    for offset in range(attempts):
        candidate = start_port + offset
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind((host, candidate))
                return candidate
            except OSError:
                continue
    return start_port


def main() -> None:
    parser = argparse.ArgumentParser(description="CS2 Replay Coach standalone desktop server")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8000, help="Starting TCP port (default: 8000)")
    parser.add_argument("--no-browser", action="store_true", help="Do not open browser automatically")
    parser.add_argument("--data-dir", default=None, help="Directory for SQLite database storage")
    args = parser.parse_args()

    data_dir = _resolve_data_dir(args.data_dir)
    db_path = (data_dir / "cs2_coach.db").as_posix()

    # Configure DB path BEFORE importing backend.main / backend.database
    os.environ.setdefault("CS2_COACH_DB_URL", f"sqlite:///{db_path}")

    import uvicorn
    from backend.main import app
    from backend.parser import is_parser_available

    port = _pick_available_port(args.host, args.port)
    display_host = "127.0.0.1" if args.host in ("0.0.0.0", "::") else args.host
    url = f"http://{display_host}:{port}"

    print("=" * 60)
    print("  CS2 Replay Coach — Standalone Replay Analyzer")
    print("=" * 60)
    print(f"  Dashboard : {url}")
    print(f"  API Docs  : {url}/docs")
    print(f"  Data Dir  : {data_dir}")
    print(f"  Parser    : {'demoparser2 ready' if is_parser_available() else 'UNAVAILABLE'}")
    print("  Press Ctrl+C to stop.")
    print("=" * 60)

    if not args.no_browser:
        launch_url = f"{url}/?v={int(time.time())}"
        timer = threading.Timer(1.2, lambda: webbrowser.open(launch_url))
        timer.daemon = True
        timer.start()

    uvicorn.run(app, host=args.host, port=port, log_level="info")


if __name__ == "__main__":
    main()
