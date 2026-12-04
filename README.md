# IIIF Sheet Music OMR Player

A full-stack web application for viewing digitized sheet music from IIIF manifests, running Optical Music Recognition (OMR), and playing back synthesized audio with an interactive score display.

## 🎯 Features

- **Universal Viewer Integration**: Display IIIF manifests (v2 and v3) with in-app page selection
- **Real-Time OMR**: Convert sheet music images to MusicXML using configurable OMR engine (`homr` or `audiveris`)
- **Interactive Score Display**: Render MusicXML with OpenSheetMusicDisplay (OSMD)
- **Realistic SoundFont Playback**: Play recognized scores with sampled instruments in browser
- **Playback Controls**: Play, Pause, Stop, and Tempo (BPM) adjustment
- **Instrument Presets**: Switch playback timbre (piano, guitar, ukulele, violin, flute, organ)
- **Smart Caching**: Cache OMR results by canvas for instant repeat access
- **Preconfigured Manifests**: Two example IIIF manifests from University of Minnesota Libraries
  - Score 1: "Hail! Minnesota" (anthem sheet music)
  - Score 2: "Andante Misterioso No. 6" (silent film music)
- **Custom Manifest Support**: Paste any IIIF v2/v3 manifest URL to transcribe
- **MusicXML Export**: Download recognized scores for use in other music software

## 📋 Prerequisites

Before running this application, ensure you have:

1. **Python 3.8+**: Backend runtime
   ```bash
   python3 --version
   ```

2. **Node.js 16+ & npm**: Frontend build and runtime
   ```bash
   node --version
   npm --version
   ```

3. **homr (Handwritten OMR)**: Default optical music recognition engine
   ```bash
   pip install homr
   homr --version  # Verify installation
   ```
   
   If `homr` is not available via pip or fails to install, refer to the [homr GitHub repository](https://github.com/antoniorv6/homr) for platform-specific installation instructions.

4. **Audiveris (optional alternative engine)**: Java-based OMR engine
   ```bash
   audiveris -version
   ```
   Install from the [Audiveris releases](https://github.com/Audiveris/audiveris/releases) and ensure `audiveris` is in your PATH.

## 🚀 Quick Start

### Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Create a Python virtual environment (recommended):
   ```bash
   python3 -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```

4. Start the FastAPI server:
   ```bash
   python main.py
   ```
   
   The backend will run on **http://localhost:8000**
   
   - Health check: **http://localhost:8000/**
   - API docs: **http://localhost:8000/docs** (Swagger UI)

### Frontend Setup (in a new terminal)

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install npm dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```
   
   The frontend will launch at **http://localhost:5173** and open in your default browser.

### Environment Variables

#### Frontend (`frontend/.env`)

Use [frontend/.env.example](/Users/lawans/Documents/02_Misc/omr_gooferoo/frontend/.env.example) as a template:

```bash
VITE_API_BASE_URL=http://localhost:8000
```

If `VITE_API_BASE_URL` is unset in production builds, the frontend falls back to `https://omr-gooferoo-backend.onrender.com`.

#### Backend

- `CORS_ORIGINS` (optional): comma-separated allowed origins for browser clients.
  - Example: `https://sourslaw.github.io`
- `OMR_CACHE_DIR` (optional): path for cache persistence.
  - Local default: `backend/cache`
  - Render recommended: `/var/data/cache`
- `OMR_ENGINE` (optional): OMR engine selector.
  - `homr` (default)
  - `audiveris`
- `AUDIVERIS_CMD` (optional): Audiveris executable path/command.
  - Default: `audiveris`
  - Example macOS app path: `/Users/<you>/Applications/Audiveris.app/Contents/MacOS/Audiveris`

## 📖 Usage

### Select a Manifest

- Click **Score 1** or **Score 2** to load a preconfigured manifest
- Or paste a custom IIIF v2/v3 manifest URL in the input field and click **Load URL**

### Navigate Pages

- Use the **Page** dropdown to choose the canvas/page you want to transcribe
- The Universal Viewer reloads to that selected page

### Run OMR & Play Audio

1. Click **"Listen to Current Page (Run OMR)"** to transcribe the currently selected page
2. The backend will:
   - Fetch the page image from IIIF Image API
   - Run configured OMR engine (`homr` by default, or `audiveris`)
   - Cache the result for fast future access
3. The recognized MusicXML appears in the right pane with playback controls

### Playback Controls

- **Play**: Synthesize and play the recognized score
- **Pause**: Pause audio playback
- **Stop**: Stop and reset playback
- **Tempo (BPM)**: Adjust playback speed (60–180 BPM)
- **Instrument**: Choose playback preset (including Acoustic Guitar and Ukulele)
- **Download MusicXML**: Export the score for use in DAWs or notation software

## 🏗️ Project Structure

```
omr_gooferoo/
├── backend/
│   ├── main.py                  # FastAPI server & /api/omr endpoint
│   ├── iiif_parser.py           # IIIF manifest parsing & canvas extraction
│   ├── omr_service.py           # OMR execution via homr/audiveris & caching
│   ├── cache/                   # Auto-created: cached MusicXML & image files
│   └── requirements.txt         # Python dependencies
├── frontend/
│   ├── index.html               # HTML entry point
│   ├── package.json             # npm dependencies & scripts
│   ├── vite.config.js           # Vite build configuration
│   └── src/
│       ├── main.jsx             # React app entry point
│       ├── App.jsx              # Main layout & state management
│       ├── App.css              # Global styles
│       └── components/
│           ├── UniversalViewerWrapper.jsx  # IIIF manifest viewer
│           └── ScoreAudioPlayer.jsx        # MusicXML display & Web Audio playback
└── README.md                    # This file
```

## 🔌 API Reference

### Health Check
```
GET /
```
Returns: `{"status": "ok", "service": "IIIF OMR Player Backend"}`

### Run OMR on Canvas
```
POST /api/omr
Content-Type: application/json

{
  "manifest_url": "https://cdm16022.contentdm.oclc.org/iiif/2/p16022coll175:21310/manifest.json",
  "canvas_index": 0
}
```

### Get Manifest Page Metadata
```
GET /api/manifest-info?manifest_url=<manifest-url>
```

Returns page/canvas labels and indices used by the frontend page selector.

**Response:**
```json
{
  "cache_key": "a1b2c3d4e5f6g7h8",
  "image_url": "https://cdm16022.contentdm.oclc.org/iiif/2/p16022coll175:21310/full/2000,/0/default.jpg",
  "musicxml": "<?xml version=\"1.0\" encoding=\"UTF-8\"?>...",
  "cached": false
}
```

## 🛠️ Build for Production

### Frontend
```bash
cd frontend
npm run build
```
Outputs optimized bundle to `frontend/dist/`.

## 🌐 Deployment

### Option A: Recommended (Render backend + GitHub Pages frontend)

#### 1) Deploy backend on Render

This repo includes [render.yaml](/Users/lawans/Documents/02_Misc/omr_gooferoo/render.yaml) for a Render Blueprint web service.

Manual Render settings (equivalent):
- Root directory: `backend`
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Python: 3.10.x
- Disk mount: `/var/data` (1 GB+)
- Env vars:
  - `OMR_CACHE_DIR=/var/data/cache`
  - `CORS_ORIGINS=https://sourslaw.github.io`

#### 2) Deploy frontend on GitHub Pages

This repo includes [deploy-frontend-pages.yml](/Users/lawans/Documents/02_Misc/omr_gooferoo/.github/workflows/deploy-frontend-pages.yml), which deploys `frontend/dist` to GitHub Pages on pushes to `main`.

In GitHub:
1. Go to **Settings → Pages** and set source to **GitHub Actions**.
2. Go to **Settings → Secrets and variables → Actions → Variables**.
3. (Optional) Add repository variable:
   - `VITE_API_BASE_URL` = your Render backend URL (e.g. `https://omr-gooferoo-backend.onrender.com`)
4. Push to `main` and wait for the Pages workflow.

> The Vite config auto-sets the correct base path for GitHub Pages builds.

### Option B: Backend elsewhere

Any Python host works as long as it can run your configured OMR engine (`homr` or `audiveris`) and exposes:
- `GET /`
- `GET /api/manifest-info`
- `POST /api/omr`

Then set frontend `VITE_API_BASE_URL` to that backend URL.

## 🐛 Troubleshooting

### "homr: command not found"
- Ensure `homr` is installed: `pip install homr`
- If installed but not in PATH, reinstall in the same environment as the backend

### "audiveris not installed or not in PATH"
- Install Audiveris and verify `audiveris -version` works in the same environment
- Set `OMR_ENGINE=audiveris` only after Audiveris CLI is available

### "No readable music staff lines were detected on this page"
- The selected image likely has no clear staff notation at usable quality.
- Try another page/canvas from the manifest or a higher-quality source image.
- In `OMR_ENGINE=audiveris` mode, the backend automatically falls back to `homr` before returning this error.

### "CORS error" in browser console
- Verify the FastAPI backend is running
- Check `CORS_ORIGINS` includes your frontend domain (for local dev, defaults already include localhost ports)

### "Failed to load manifest"
- Confirm the IIIF manifest URL is reachable
- Verify it's a valid IIIF v2 or v3 Presentation API manifest
- Check browser network tab for details

### "OMR processing failed" or timeout
- Some complex scores may require 15–30 seconds
- Homr may fail on cover pages or heavily annotated scores
- Check the error message in the browser alert for details

### No audio during playback
- Ensure your browser's audio output is not muted
- Check browser console for Tone.js errors
- Verify synthesizer initialization: `await Tone.start()`

## 📦 Dependencies Summary

### Backend
- **FastAPI**: REST API framework
- **Uvicorn**: ASGI server
- **Requests**: HTTP client for manifest & image fetching
- **homr**: Optical Music Recognition engine
- **Pydantic**: Data validation

### Frontend
- **React 18**: UI framework
- **Vite**: Build tool & dev server
- **Universal Viewer v4**: IIIF manifest viewer
- **OpenSheetMusicDisplay**: MusicXML renderer
- **Tone.js**: Web Audio API wrapper for synthesis

## 📄 License

This project is provided as-is for educational and research purposes.

## 🤝 Contributing

Pull requests and issue reports are welcome! Please ensure code follows the existing style and includes appropriate error handling.

---

**Built with** 🎵 for digitized sheet music discovery and playback.
