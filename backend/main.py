"""
FastAPI backend for IIIF Sheet Music OMR Player.
"""
import logging
from fastapi import FastAPI, HTTPException, CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
import uvicorn

from iiif_parser import get_canvas_image_url
from omr_service import process_sheet_music


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="IIIF OMR Player Backend",
    description="REST API for optical music recognition on IIIF manifests"
)

# Enable CORS for frontend on localhost:5173
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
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


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)
