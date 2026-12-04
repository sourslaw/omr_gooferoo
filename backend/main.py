"""
FastAPI backend for IIIF Sheet Music OMR Player.
"""
import logging
import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import uvicorn

from iiif_parser import get_canvas_image_url, get_manifest_pages
from omr_service import process_sheet_music


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

DEFAULT_DEV_ORIGINS = [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
]


def parse_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "")
    if not raw.strip():
        return DEFAULT_DEV_ORIGINS
    origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
    return origins or DEFAULT_DEV_ORIGINS


app = FastAPI(
    title="IIIF OMR Player Backend",
    description="REST API for optical music recognition on IIIF manifests"
)

# Enable CORS for local frontend dev servers and production origins.
app.add_middleware(
    CORSMiddleware,
    allow_origins=parse_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class OMRRequest(BaseModel):
    """Request body for OMR processing."""
    manifest_url: str = Field(..., description="IIIF v2 Manifest URL")
    canvas_index: int = Field(0, ge=0, description="Index of canvas to process")


class OMRResponse(BaseModel):
    """Response body for OMR processing."""
    cache_key: str = Field(..., description="Cache identifier")
    image_url: str = Field(..., description="IIIF Image API URL used")
    musicxml: str = Field(..., description="Generated MusicXML")
    cached: bool = Field(..., description="Whether result was from cache")


class ManifestPage(BaseModel):
    """Single manifest page/canvas metadata."""
    index: int
    label: str
    canvas_id: str


class ManifestInfoResponse(BaseModel):
    """Manifest metadata used by the frontend page selector."""
    manifest_url: str
    total_canvases: int
    pages: list[ManifestPage]


@app.get("/")
def root():
    """Health check endpoint."""
    return {"status": "ok", "service": "IIIF OMR Player Backend"}


@app.post("/api/omr", response_model=OMRResponse)
async def run_omr(request: OMRRequest):
    """
    Run optical music recognition on a canvas from an IIIF manifest.
    
    - **manifest_url**: URL to IIIF v2 Manifest JSON
    - **canvas_index**: Zero-based index of canvas to process (default 0)
    
    Returns MusicXML string and caching information.
    """
    try:
        # Parse IIIF manifest and extract canvas image URL
        logger.info(f"Fetching manifest: {request.manifest_url}")
        cache_key, image_url = get_canvas_image_url(
            request.manifest_url,
            request.canvas_index
        )
        logger.info(f"Extracted canvas image: {image_url}")
        
        # Process via OMR (with caching)
        logger.info(f"Running OMR on {cache_key}...")
        musicxml, was_cached = process_sheet_music(cache_key, image_url)
        logger.info(f"OMR complete (cached={was_cached})")
        
        return OMRResponse(
            cache_key=cache_key,
            image_url=image_url,
            musicxml=musicxml,
            cached=was_cached
        )
    
    except ValueError as e:
        logger.error(f"Invalid manifest structure: {e}")
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        logger.error(f"OMR processing failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")


@app.get("/api/manifest-info", response_model=ManifestInfoResponse)
async def manifest_info(manifest_url: str):
    """
    Resolve manifest canvases/pages so the frontend can select page index for OMR.
    """
    try:
        pages = get_manifest_pages(manifest_url)
        return ManifestInfoResponse(
            manifest_url=manifest_url,
            total_canvases=len(pages),
            pages=[ManifestPage(**page) for page in pages],
        )
    except ValueError as e:
        logger.error(f"Invalid manifest structure: {e}")
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Failed to fetch manifest info: {e}")
        raise HTTPException(status_code=500, detail="Could not load manifest info")


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
