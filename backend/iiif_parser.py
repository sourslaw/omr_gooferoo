"""
IIIF manifest parser for extracting canvas image URLs (IIIF Presentation v2 and v3).
"""
import hashlib
from typing import Any, Dict, List, Tuple

import requests


USER_AGENT = "IIIF-OMR-Player/1.0 (+https://github.com/sourslaw/omr_gooferoo)"


def sanitize_cache_key(canvas_id: str) -> str:
    """Convert canvas ID to filesystem-safe cache key using SHA256."""
    hash_obj = hashlib.sha256(canvas_id.encode())
    return hash_obj.hexdigest()[:16]


def fetch_manifest(manifest_url: str) -> Dict[str, Any]:
    """Fetch manifest JSON from a URL."""
    response = requests.get(
        manifest_url,
        headers={"User-Agent": USER_AGENT},
        timeout=20,
    )
    response.raise_for_status()
    return response.json()


def extract_canvas_label(label_value: Any, index: int) -> str:
    """Extract a readable canvas label from IIIF v2/v3 label shape."""
    if isinstance(label_value, str) and label_value.strip():
        return label_value.strip()
    if isinstance(label_value, dict):
        # IIIF v3 labels are often language maps, e.g. {"none": ["Page 1"]}.
        for values in label_value.values():
            if isinstance(values, list) and values:
                first = values[0]
                if isinstance(first, str) and first.strip():
                    return first.strip()
    return f"Page {index + 1}"


def pick_first_dict(value: Any) -> Dict[str, Any] | None:
    """Return first dict item from a dict/list union."""
    if isinstance(value, dict):
        return value
    if isinstance(value, list):
        for item in value:
            if isinstance(item, dict):
                return item
    return None


def extract_canvases(manifest: Dict[str, Any]) -> List[Dict[str, Any]]:
    """
    Normalize IIIF v2/v3 manifests into a canvas list with image resource payloads.
    """
    canvases: List[Dict[str, Any]] = []

    # IIIF Presentation v2: manifest.sequences[0].canvases[]
    sequences = manifest.get("sequences")
    if isinstance(sequences, list) and sequences:
        sequence = sequences[0] if isinstance(sequences[0], dict) else {}
        raw_canvases = sequence.get("canvases", [])
        if not isinstance(raw_canvases, list):
            raw_canvases = []

        for index, canvas in enumerate(raw_canvases):
            if not isinstance(canvas, dict):
                continue
            images = canvas.get("images", [])
            image_resource = {}
            if isinstance(images, list) and images:
                first_image = images[0] if isinstance(images[0], dict) else {}
                image_resource = first_image.get("resource", {}) if isinstance(first_image, dict) else {}
            canvases.append(
                {
                    "id": canvas.get("@id") or canvas.get("id") or f"canvas_{index}",
                    "label": extract_canvas_label(canvas.get("label"), index),
                    "resource": image_resource if isinstance(image_resource, dict) else {},
                }
            )

        if canvases:
            return canvases

    # IIIF Presentation v3: manifest.items[] (canvas) -> items[] (annotation page) -> items[] (annotation) -> body
    raw_items = manifest.get("items", [])
    if isinstance(raw_items, list):
        for index, canvas in enumerate(raw_items):
            if not isinstance(canvas, dict):
                continue

            annotation_page = pick_first_dict(canvas.get("items"))
            annotation = pick_first_dict(annotation_page.get("items") if annotation_page else None)
            body = annotation.get("body") if isinstance(annotation, dict) else None
            resource = pick_first_dict(body) if isinstance(body, list) else (body if isinstance(body, dict) else {})

            canvases.append(
                {
                    "id": canvas.get("id") or canvas.get("@id") or f"canvas_{index}",
                    "label": extract_canvas_label(canvas.get("label"), index),
                    "resource": resource if isinstance(resource, dict) else {},
                }
            )

    return canvases


def resolve_image_url(resource: Dict[str, Any]) -> str:
    """
    Build an OMR-optimized image URL from an IIIF image resource.

    Prefers IIIF Image API service URLs and requests width=2000px.
    Falls back to direct image URL when no service is available.
    """
    service = pick_first_dict(resource.get("service"))
    if service:
        service_id = service.get("@id") or service.get("id")
        if isinstance(service_id, str) and service_id.strip():
            return f"{service_id.rstrip('/')}/full/2000,/0/default.jpg"

    direct_id = resource.get("@id") or resource.get("id")
    if not isinstance(direct_id, str) or not direct_id.strip():
        return ""
    direct_id = direct_id.strip()

    if "/full/" in direct_id:
        base = direct_id.split("/full/", 1)[0]
        return f"{base.rstrip('/')}/full/2000,/0/default.jpg"

    if direct_id.lower().endswith((".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp")):
        return direct_id

    return f"{direct_id.rstrip('/')}/full/2000,/0/default.jpg"


def get_manifest_pages(manifest_url: str) -> List[Dict[str, Any]]:
    """Return normalized canvas/page metadata for a manifest."""
    manifest = fetch_manifest(manifest_url)
    canvases = extract_canvases(manifest)
    if not canvases:
        raise ValueError("Manifest has no canvases/items")

    return [
        {
            "index": index,
            "label": canvas["label"] or f"Page {index + 1}",
            "canvas_id": canvas["id"],
        }
        for index, canvas in enumerate(canvases)
    ]


def get_canvas_image_url(manifest_url: str, canvas_index: int = 0) -> Tuple[str, str]:
    """
    Fetch IIIF manifest and extract the canvas image URL for OMR processing.

    Returns:
        Tuple of (cache_key, image_url)
    """
    manifest = fetch_manifest(manifest_url)
    canvases = extract_canvases(manifest)
    if not canvases:
        raise ValueError("Manifest has no canvases/items")
    if canvas_index < 0 or canvas_index >= len(canvases):
        raise ValueError(f"Canvas index {canvas_index} not found in manifest (total: {len(canvases)})")

    canvas = canvases[canvas_index]
    cache_key = sanitize_cache_key(canvas["id"])
    image_url = resolve_image_url(canvas["resource"])
    if not image_url:
        raise ValueError(f"Could not resolve image URL for canvas index {canvas_index}")

    return cache_key, image_url
