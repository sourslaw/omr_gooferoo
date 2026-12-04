"""
OMR Service: Runs optical music recognition and manages caching.
"""
import os
import subprocess
import sys
import shutil
import zipfile
from pathlib import Path
import requests
from typing import Tuple


CACHE_DIR = Path(os.getenv("OMR_CACHE_DIR", str(Path(__file__).parent / "cache"))).resolve()
CACHE_DIR.mkdir(parents=True, exist_ok=True)
OMR_ENGINE = os.getenv("OMR_ENGINE", "homr").strip().lower()
AUDIVERIS_CMD = os.getenv("AUDIVERIS_CMD", "audiveris").strip() or "audiveris"


def summarize_omr_output(output: str) -> str:
    """Convert noisy engine stderr/stdout into a user-facing error."""
    normalized = " ".join((output or "").split())
    if "No regularly spaced lines found" in normalized or "No staffs found" in normalized:
        return (
            "No readable music staff lines were detected on this page. "
            "Try a clearer/higher-resolution score page or a different manifest page."
        )
    if len(normalized) > 600:
        return f"{normalized[:600]}..."
    return normalized or "Unknown OMR engine error"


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
            raise RuntimeError(f"OMR failed for {cache_key}: {summarize_omr_output(output or str(e))}")
        except FileNotFoundError:
            last_missing = True
            continue

    if last_missing:
        raise RuntimeError(
            "homr is not available in the active Python environment"
        )
    raise RuntimeError(f"OMR failed for {cache_key}: could not run homr")


def run_audiveris(jpg_path: Path, cache_key: str) -> None:
    """Run Audiveris CLI in batch mode and export MusicXML."""
    command = [
        AUDIVERIS_CMD,
        "-batch",
        "-export",
        "-output",
        str(CACHE_DIR),
        "--",
        str(jpg_path),
    ]

    try:
        subprocess.run(
            command,
            check=True,
            capture_output=True,
            text=True,
            timeout=180,
        )
    except subprocess.CalledProcessError as e:
        output = (e.stderr or e.stdout or "").strip()
        raise RuntimeError(f"OMR failed for {cache_key}: {summarize_omr_output(output or str(e))}")
    except FileNotFoundError:
        raise RuntimeError("audiveris is not installed or not in PATH")


def read_audiveris_musicxml(cache_key: str) -> str:
    """Read Audiveris output from .mxl/.musicxml/.xml."""
    base = CACHE_DIR / cache_key
    mxl_path = base.with_suffix(".mxl")
    if mxl_path.exists():
        try:
            with zipfile.ZipFile(mxl_path, "r") as zf:
                xml_members = [name for name in zf.namelist() if name.lower().endswith(".xml")]
                if not xml_members:
                    raise RuntimeError(f"Audiveris output .mxl has no XML content for {cache_key}")
                with zf.open(xml_members[0]) as xml_file:
                    return xml_file.read().decode("utf-8")
        except zipfile.BadZipFile as e:
            raise RuntimeError(f"Invalid Audiveris .mxl output for {cache_key}: {e}")

    for candidate in [base.with_suffix(".musicxml"), base.with_suffix(".xml")]:
        if candidate.exists():
            return candidate.read_text(encoding="utf-8")

    raise RuntimeError(f"Audiveris did not generate MusicXML for {cache_key}")


def process_sheet_music(cache_key: str, image_url: str) -> Tuple[str, bool]:
    """
    Process sheet music via OMR (homr/audiveris) with caching.
    
    Args:
        cache_key: Filesystem-safe unique identifier for the page
        image_url: Full IIIF Image API URL to fetch
    
    Returns:
        Tuple of (musicxml_string, was_cached)
    
    Raises:
        RuntimeError: If OMR execution fails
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
    
    if OMR_ENGINE == "homr":
        run_homr(jpg_path, cache_key)
        if not musicxml_path.exists():
            raise RuntimeError(f"homr did not generate MusicXML for {cache_key}")
        musicxml_content = musicxml_path.read_text(encoding="utf-8")
    elif OMR_ENGINE == "audiveris":
        try:
            run_audiveris(jpg_path, cache_key)
            musicxml_content = read_audiveris_musicxml(cache_key)
            musicxml_path.write_text(musicxml_content, encoding="utf-8")
        except RuntimeError as audiveris_error:
            # Fallback to homr when Audiveris cannot detect valid staff lines.
            run_homr(jpg_path, cache_key)
            if not musicxml_path.exists():
                raise RuntimeError(str(audiveris_error))
            musicxml_content = musicxml_path.read_text(encoding="utf-8")
    else:
        raise RuntimeError(
            f"Unsupported OMR engine '{OMR_ENGINE}'. Use 'homr' or 'audiveris'."
        )
    
    return musicxml_content, False
