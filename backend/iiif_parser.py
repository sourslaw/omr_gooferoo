"""
IIIF v2 Manifest parser for extracting canvas image URLs.
"""
import hashlib
import requests
from typing import Tuple
from urllib.parse import urlparse


def sanitize_cache_key(canvas_id: str) -> str:
    """Convert canvas ID to filesystem-safe cache key using SHA256."""
    hash_obj = hashlib.sha256(canvas_id.encode())
    return hash_obj.hexdigest()[:16]


def get_canvas_image_url(manifest_url: str, canvas_index: int = 0) -> Tuple[str, str]:
    """
    Fetch IIIF v2 manifest and extract the canvas image URL for OMR processing.
    
    Returns:
        Tuple of (cache_key, image_url)
    
    Raises:
        ValueError: If manifest structure is invalid or canvas not found
        requests.RequestException: If manifest fetch fails
    """
    headers = {
        "User-Agent": "IIIF-OMR-Player/1.0 (+https://github.com/sourslaw/omr_gooferoo)"
    }
    
    # Fetch the manifest
    response = requests.get(manifest_url, headers=headers, timeout=10)
    response.raise_for_status()
    manifest = response.json()
    
    # Navigate IIIF Presentation v2 structure
    if "sequences" not in manifest or not manifest["sequences"]:
        raise ValueError("Manifest has no sequences")
    
    sequence = manifest["sequences"][0]
    if "canvases" not in sequence or canvas_index >= len(sequence["canvases"]):
        raise ValueError(f"Canvas index {canvas_index} not found in manifest")
    
    canvas = sequence["canvases"][canvas_index]
    
    # Extract canvas ID for caching
    canvas_id = canvas.get("@id", f"canvas_{canvas_index}")
    cache_key = sanitize_cache_key(canvas_id)
    
    # Extract image service or fallback to direct image URL
    if "images" not in canvas or not canvas["images"]:
        raise ValueError(f"Canvas {canvas_index} has no images")
    
    image_data = canvas["images"][0]["resource"]
    
    # Try to get IIIF Image Service
    if "service" in image_data:
        service_id = image_data["service"].get("@id", "")
    else:
        # Fallback: extract base URL from direct image URL
        image_url = image_data.get("@id", "")
        if not image_url:
            raise ValueError("No image URL found in canvas")
        # Strip the resolution and format parts
        service_id = image_url.rsplit("/full/", 1)[0] if "/full/" in image_url else image_url
    
    if not service_id:
        raise ValueError("Could not extract IIIF Image Service URL")
    
    # Construct OMR-optimized IIIF Image API v2 URL
    # Request 2000px width, preserve aspect ratio, rotation 0, default quality
    omr_image_url = f"{service_id.rstrip('/')}/full/2000,/0/default.jpg"
    
    return cache_key, omr_image_url
