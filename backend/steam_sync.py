import bz2
import gzip
from pathlib import Path
import re
from typing import Any
from urllib.parse import quote, urlparse

import httpx

from backend.http_utils import get_system_ssl_context

DICTIONARY = "ABCDEFGHJKLMNOPQRSTUVWXYZabcdefhijkmnopqrstuvwxyz23456789"
SHARE_CODE_RE = re.compile(
    r"^CSGO-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$"
)


class SteamSyncError(Exception):
    """Raised when share code decoding, Steam API sync, or demo download fails."""


def decode_share_code(code: str) -> dict[str, str]:
    """Decode a Valve CS2 match share code (CSGO-xxxxx-...) into match_id, outcome_id, token."""
    cleaned = (code or "").strip()
    if not SHARE_CODE_RE.match(cleaned):
        raise SteamSyncError(
            "Invalid CS2 share code format. Expected CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx."
        )

    chars = cleaned.replace("CSGO-", "").replace("-", "")
    if len(chars) != 25:
        raise SteamSyncError("Invalid CS2 share code length.")

    big = 0
    base = len(DICTIONARY)
    for ch in reversed(chars):
        idx = DICTIONARY.find(ch)
        if idx == -1:
            raise SteamSyncError(f"Invalid character '{ch}' in CS2 share code.")
        big = big * base + idx

    raw = big.to_bytes(18, byteorder="big", signed=False)
    match_id = int.from_bytes(raw[0:8], byteorder="little", signed=False)
    outcome_id = int.from_bytes(raw[8:16], byteorder="little", signed=False)
    token = int.from_bytes(raw[16:18], byteorder="little", signed=False)

    return {
        "share_code": cleaned,
        "match_id": str(match_id),
        "outcome_id": str(outcome_id),
        "token": str(token),
        "steam_launch_url": (
            f"steam://rungame/730/76561202255233023/+csgo_download_match%20{quote(cleaned)}"
        ),
    }


def sync_steam_matches(
    steam_id: str,
    auth_code: str,
    last_share_code: str,
    api_key: str,
    max_pages: int = 50,
) -> list[dict[str, str]]:
    """Chain Valve's ICSGOPlayers_730/GetNextMatchSharingCode/v1 endpoint to discover new matches."""
    if not steam_id.strip():
        raise SteamSyncError("SteamID64 is required for Steam match sync.")
    if not auth_code.strip():
        raise SteamSyncError("CS2 Match Authentication Code is required.")
    if not last_share_code.strip():
        raise SteamSyncError("Last Known Match Share Code (CSGO-...) is required.")
    if not api_key.strip():
        raise SteamSyncError("Steam Web API Key is required.")

    # Validate starting share code format early
    decode_share_code(last_share_code.strip())

    endpoint = "https://api.steampowered.com/ICSGOPlayers_730/GetNextMatchSharingCode/v1"
    current_code = last_share_code.strip()
    discovered: list[dict[str, str]] = []

    with httpx.Client(timeout=15.0, verify=get_system_ssl_context()) as client:
        for _ in range(max_pages):
            params = {
                "key": api_key.strip(),
                "steamid": steam_id.strip(),
                "steamidkey": auth_code.strip(),
                "knowncode": current_code,
            }
            try:
                res = client.get(endpoint, params=params)
            except httpx.HTTPError as exc:
                raise SteamSyncError(f"Failed to contact Valve Steam API: {exc}") from exc

            if res.status_code == 202:
                # No newer match share codes available
                break
            if res.status_code == 403:
                raise SteamSyncError(
                    "Steam API rejected credentials (403). Verify your Steam Web API key and CS2 Auth Code."
                )
            if res.status_code == 412:
                raise SteamSyncError(
                    "Steam returned 412 (Precondition Failed). Your known share code may be too old or invalid for this account."
                )
            if res.status_code == 400:
                raise SteamSyncError("Steam API rejected request parameters (400). Check SteamID64 and Auth Code.")
            if res.status_code != 200:
                raise SteamSyncError(f"Steam API returned unexpected status {res.status_code}.")

            data: dict[str, Any] = res.json() if res.content else {}
            next_code = (data.get("result") or {}).get("nextcode")
            if not next_code or next_code == "n/a" or next_code == current_code:
                break

            decoded = decode_share_code(next_code)
            discovered.append(decoded)
            current_code = next_code

    return discovered


def get_demo_downloads_dir() -> Path:
    """Return the persistent folder on the user's PC where downloaded .dem files are saved."""
    downloads = Path.home() / "Downloads"
    if downloads.exists() and downloads.is_dir():
        target = downloads / "CS2ReplayCoach_Demos"
    else:
        target = Path(__file__).resolve().parent / "downloaded_demos"
    target.mkdir(parents=True, exist_ok=True)
    return target


def download_demo_from_url(url: str, dest_dir: Path | None = None) -> Path:
    """Download a CS2 .dem, .dem.bz2, or .dem.gz file from an HTTP(S) URL and auto-decompress to a .dem file."""
    cleaned = (url or "").strip()
    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise SteamSyncError("Demo URL must start with http:// or https://.")

    target_dir = dest_dir or get_demo_downloads_dir()
    target_dir.mkdir(parents=True, exist_ok=True)
    raw_name = Path(parsed.path).name or "downloaded_match.dem"
    # Sanitize filename for Windows filesystem
    raw_name = re.sub(r'[<>:"/\\|?*]', "_", raw_name)
    low_name = raw_name.lower()
    is_bz2 = low_name.endswith(".bz2")
    is_gz = low_name.endswith(".gz") and not is_bz2

    if is_bz2:
        final_name = raw_name[:-4]
    elif is_gz:
        final_name = raw_name[:-3]
    else:
        final_name = raw_name
    if not final_name.lower().endswith(".dem"):
        final_name += ".dem"

    download_path = target_dir / (raw_name if (is_bz2 or is_gz) else f"{raw_name}.part")
    dem_path = target_dir / final_name

    try:
        with httpx.Client(timeout=180.0, follow_redirects=True, verify=get_system_ssl_context()) as client:
            with client.stream("GET", cleaned) as resp:
                if resp.status_code != 200:
                    raise SteamSyncError(f"Demo download failed with HTTP {resp.status_code}.")
                with download_path.open("wb") as out:
                    for chunk in resp.iter_bytes(chunk_size=1024 * 64):
                        out.write(chunk)
    except SteamSyncError:
        download_path.unlink(missing_ok=True)
        raise
    except httpx.HTTPError as exc:
        download_path.unlink(missing_ok=True)
        raise SteamSyncError(f"Network error downloading demo: {exc}") from exc

    if is_bz2:
        try:
            with bz2.open(download_path, "rb") as src, dem_path.open("wb") as dst:
                while True:
                    block = src.read(1024 * 128)
                    if not block:
                        break
                    dst.write(block)
        except Exception as exc:
            dem_path.unlink(missing_ok=True)
            raise SteamSyncError(f"Failed to decompress .bz2 demo archive: {exc}") from exc
        finally:
            download_path.unlink(missing_ok=True)
    elif is_gz:
        try:
            with gzip.open(download_path, "rb") as src, dem_path.open("wb") as dst:
                while True:
                    block = src.read(1024 * 128)
                    if not block:
                        break
                    dst.write(block)
        except Exception as exc:
            dem_path.unlink(missing_ok=True)
            raise SteamSyncError(f"Failed to decompress .gz demo archive: {exc}") from exc
        finally:
            download_path.unlink(missing_ok=True)
    else:
        download_path.replace(dem_path)

    return dem_path
