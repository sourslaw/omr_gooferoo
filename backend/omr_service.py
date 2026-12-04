"""
OMR Service: Runs optical music recognition and manages caching.
"""
import os
import subprocess
import sys
import shutil
from pathlib import Path
import requests
from typing import Tuple


CACHE_DIR = Path(os.getenv("OMR_CACHE_DIR", str(Path(__file__).parent / "cache"))).resolve()
CACHE_DIR.mkdir(parents=True, exist_ok=True)


def run_homr(jpg_path: Path, cache_key: str) -> None:
    """Run homr using the active Python environment, with CLI fallback."""
    commands = [
        [sys.executable, "-m", "homr.main", str(jpg_path)],
    ]
    if shutil.which("homr"):
        commands.append(["homr", str(jpg_path)])

    last_missing = False
    for command in commands:
        try:
            subprocess.run(
                command,
                check=True,
                capture_output=True,
                text=True,
                timeout=60,
            )
            return
        except subprocess.CalledProcessError as e:
            output = (e.stderr or e.stdout or "").strip()
            if command[:3] == [sys.executable, "-m", "homr.main"] and "No module named homr" in output:
                last_missing = True
                continue
            raise RuntimeError(f"OMR failed for {cache_key}: {output or str(e)}")
        except FileNotFoundError:
            last_missing = True
            continue

    if last_missing:
        raise RuntimeError(
            "homr is not available in the active Python environment"
        )
    raise RuntimeError(f"OMR failed for {cache_key}: could not run homr")


def process_sheet_music(cache_key: str, image_url: str) -> Tuple[str, bool]:
    """
    Process sheet music via OMR (homr) with caching.
    
    Args:
        cache_key: Filesystem-safe unique identifier for the page
        image_url: Full IIIF Image API URL to fetch
    
    Returns:
        Tuple of (musicxml_string, was_cached)
    
    Raises:
        RuntimeError: If homr execution fails
        requests.RequestException: If image download fails
    """
    musicxml_path = CACHE_DIR / f"{cache_key}.musicxml"
    jpg_path = CACHE_DIR / f"{cache_key}.jpg"
    
    # Check cache first
    if musicxml_path.exists():
        with open(musicxml_path, "r", encoding="utf-8") as f:
            return f.read(), True
    
    # Download image
    headers = {
        "User-Agent": "IIIF-OMR-Player/1.0 (+https://github.com/sourslaw/omr_gooferoo)"
    }
    response = requests.get(image_url, headers=headers, timeout=30)
    response.raise_for_status()
    
    with open(jpg_path, "wb") as f:
        f.write(response.content)
    
    # Run homr
    run_homr(jpg_path, cache_key)
    
    # Read generated MusicXML
    if not musicxml_path.exists():
        raise RuntimeError(f"homr did not generate MusicXML for {cache_key}")
    
    with open(musicxml_path, "r", encoding="utf-8") as f:
        musicxml_content = f.read()
    
    return musicxml_content, False
