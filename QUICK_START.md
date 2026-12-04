# Quick Start Guide

## 1-Minute Setup

### Prerequisites
```bash
# Check Python
python3 --version        # Requires 3.8+

# Check Node.js
node --version          # Requires 16+
npm --version

# Install homr for OMR
pip install homr
homr --version
```

### Start Backend (Terminal 1)
```bash
cd backend
pip install -r requirements.txt
python main.py
```
✅ Backend runs on **http://localhost:8000**

### Start Frontend (Terminal 2)
```bash
cd frontend
npm install
npm run dev
```
✅ Frontend opens at **http://localhost:5173**

## Usage Flow

1. **Select Manifest**: Click a score preset or paste a custom IIIF v2 URL
2. **Browse Pages**: Use Universal Viewer to navigate the manuscript
3. **Run OMR**: Click "Listen to Current Page (Run OMR)"
4. **Play Score**: Use playback controls in the right pane
   - Play/Pause/Stop
   - Adjust Tempo (BPM)
   - Download MusicXML

## Example Manifests (Already Preconfigured)
- **Score 1**: "Hail! Minnesota" - University of Minnesota's anthem
- **Score 2**: "Andante Misterioso No. 6" - Silent film music (1917)

## Keyboard Shortcuts
- (Coming soon in future versions)

## Troubleshooting

| Issue | Solution |
|-------|----------|
| "homr: command not found" | `pip install homr` and ensure it's in PATH |
| CORS errors | Backend must run on `http://localhost:8000` |
| No audio | Check browser's audio settings; click to unmute |
| Slow OMR | First run on a page takes 5–15s; subsequent runs use cache |

## Next Steps
- Customize manifest selector in `frontend/src/App.jsx`
- Modify OMR image resolution in `backend/iiif_parser.py`
- Extend playback with live cursor tracking in `frontend/src/components/ScoreAudioPlayer.jsx`

For detailed documentation, see [README.md](README.md).
