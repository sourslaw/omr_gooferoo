# Development Guide

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                   React Frontend (Vite)                 │
│  ┌────────────────────────┬──────────────────────────┐  │
│  │  UniversalViewerWrapper │  ScoreAudioPlayer        │  │
│  │  (IIIF Manifest)        │  (MusicXML + Web Audio)  │  │
│  └────────┬───────────────┴──────────────┬───────────┘  │
│           │                              │               │
│           │  POST /api/omr               │               │
│           └──────────────┬────────────────┘               │
│                          │                               │
└──────────────────────────┼───────────────────────────────┘
                           │ HTTP
┌──────────────────────────┼───────────────────────────────┐
│                 FastAPI Backend (Python)                │
│           ┌──────────────▼───────────────┐             │
│           │   POST /api/omr               │             │
│  ┌────────┴─────────────────────────────┘             │
│  │                                                     │
│  ├─ iiif_parser.py                                   │
│  │  └─ Fetch manifest & extract canvas image URL    │
│  │                                                     │
│  ├─ omr_service.py                                   │
│  │  ├─ Check cache/                                  │
│  │  ├─ Download image (IIIF Image API)               │
│  │  └─ Run homr CLI → MusicXML                       │
│  │                                                     │
│  └─ Respond with MusicXML + metadata                 │
└─────────────────────────────────────────────────────────┘
                           │
                    ┌──────▼──────┐
                    │ backend/     │
                    │ cache/       │
                    │ *.musicxml   │
                    │ *.jpg        │
                    └─────────────┘
```

## Key Files & Their Responsibilities

### Backend

**`backend/main.py`**
- FastAPI application entry point
- Defines POST `/api/omr` endpoint
- Handles CORS, error responses, logging

**`backend/iiif_parser.py`**
- `get_canvas_image_url()`: Fetches IIIF v2 manifest, navigates structure, constructs IIIF Image API URL
- Handles v2 manifest structure: `manifest["sequences"][0]["canvases"][index]`
- Extracts service endpoint and constructs optimized resolution URL

**`backend/omr_service.py`**
- `process_sheet_music()`: Main OMR pipeline
  1. Check if `cache/{cache_key}.musicxml` exists
  2. Download image from IIIF Image API
  3. Run `subprocess.run(["homr", img_path])`
  4. Read generated `.musicxml` and return
- Cache location: `backend/cache/`

### Frontend

**`frontend/src/App.jsx`**
- Main component: layout, state management, manifest switcher
- State: `selectedManifestId`, `currentCanvasIndex`, `musicxml`, `isLoading`, `error`
- Calls `POST /api/omr` on button click

**`frontend/src/components/UniversalViewerWrapper.jsx`**
- Loads Universal Viewer v4 dynamically
- Watches for `manifestUrl` prop changes (re-initializes viewer)
- Subscribes to `canvasIndexChange` event and passes index to parent

**`frontend/src/components/ScoreAudioPlayer.jsx`**
- Loads MusicXML string into OpenSheetMusicDisplay (OSMD)
- Calls `osmd.load(musicxml)` → `osmd.render()`
- Initializes Tone.js PolySynth for audio playback
- Extracts notes from OSMD score (or uses fallback demo notes)
- Renders playback controls: Play/Pause/Stop, Tempo (BPM), Download

## Environment & Configuration

### Backend Environment
- **Port**: `8000` (defined in `main.py`)
- **CORS Origin**: Hardcoded to allow `http://localhost:5173` and `http://localhost:3000`
- **Cache Directory**: `backend/cache/` (auto-created)
- **Homr Timeout**: 60 seconds (defined in `omr_service.py`)

### Frontend Environment
- **Port**: `5173` (Vite default)
- **API Base**: `http://localhost:8000` (hardcoded in `App.jsx`)
- **Build Output**: `frontend/dist/`

### Manifest Configuration
- Hardcoded in `frontend/src/App.jsx` in `MANIFESTS` array
- Users can also paste custom IIIF v2 manifest URLs

## Development Workflow

### Adding a New Feature

1. **Backend Feature** (e.g., new endpoint):
   - Add handler to `backend/main.py`
   - Create helper module if needed
   - Test with `curl` or Swagger UI at `/docs`

2. **Frontend Feature** (e.g., new control):
   - Add state to `App.jsx`
   - Create component in `frontend/src/components/`
   - Import and use in `App.jsx`
   - Style in `frontend/src/App.css`

3. **Frontend-Backend Integration**:
   - Update `axios.post()` call in `App.jsx`
   - Ensure CORS headers and content-type match
   - Test end-to-end with both servers running

### Testing

#### Backend
```bash
# Start server with reload
cd backend
python main.py

# In another terminal, test endpoint
curl -X POST http://localhost:8000/api/omr \
  -H "Content-Type: application/json" \
  -d '{
    "manifest_url": "https://cdm16022.contentdm.oclc.org/iiif/2/p16022coll175:21310/manifest.json",
    "canvas_index": 0
  }' | python -m json.tool
```

#### Frontend
- Run `npm run dev` and open browser DevTools (F12)
- Watch Network tab for POST `/api/omr` requests
- Check console for React errors or Tone.js initialization issues

#### End-to-End
1. Start both backend and frontend
2. Click "Listen to Current Page (Run OMR)"
3. Monitor browser DevTools (Network + Console)
4. Verify MusicXML appears in right pane and audio plays

## Extending OMR Recognition

### Switching OMR Engines
Currently using `homr`. To use a different engine:

1. Update `backend/omr_service.py`:
   ```python
   # Replace subprocess.run(["homr", ...])
   subprocess.run(["<other_engine>", ...], ...)
   ```

2. Update `requirements.txt` with new engine dependency

3. Adjust timeout if needed (currently 60s)

### Improving Score Note Extraction
Currently `ScoreAudioPlayer.jsx` has a placeholder `extractNotesFromOSMD()`. Improve it by:

1. Using OSMD's voice/note API: `sheet.score.measures[i].voices[j].notes`
2. Extracting pitch, duration, and dynamics
3. Building a proper note sequence for Tone.js

## Production Deployment

### Backend
```bash
pip install gunicorn
gunicorn -w 4 -k uvicorn.workers.UvicornWorker -b 0.0.0.0:8000 backend.main:app
```

### Frontend
```bash
npm run build
# Deploy `frontend/dist/` to static hosting (Netlify, Vercel, AWS S3, etc.)
```

### Docker (Optional Future Enhancement)
Create `Dockerfile` and `docker-compose.yml` for containerized deployment.

## Debugging Tips

### Backend Logs
- Server logs appear in terminal where `python main.py` runs
- Use `logging.info()` to add custom log statements in `main.py`, `iiif_parser.py`, or `omr_service.py`

### Frontend Logs
- React DevTools browser extension for component inspection
- Browser console for JavaScript errors
- Network tab to inspect XHR requests and responses

### Common Issues
- **Manifest not loading**: Check IIIF v2 structure with `curl <manifest_url> | python -m json.tool`
- **OMR timeout**: Try with simpler/smaller score; check homr installation
- **Audio not playing**: Verify browser hasn't blocked autoplay; call `Tone.start()` on user gesture first

## Future Enhancements

- [ ] Live cursor sync between OSMD and playback
- [ ] Multi-page score handling (merge adjacent pages)
- [ ] Support for IIIF v3 Presentation API
- [ ] User authentication & personal manifest library
- [ ] Annotation/correction UI for OMR results
- [ ] Real-time collaboration (WebSocket)
- [ ] Integration with other OMR engines (OMR-Lightweight, OMR4all)
