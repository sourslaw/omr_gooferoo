/**
 * Main App Component: Layout and state management for IIIF OMR Player
 */
import React, { useCallback, useState, useRef } from 'react';
import axios from 'axios';
import UniversalViewerWrapper from './components/UniversalViewerWrapper';
import ScoreAudioPlayer from './components/ScoreAudioPlayer';
import './App.css';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL
  || (import.meta.env.PROD ? 'https://omr-gooferoo-backend.onrender.com' : 'http://localhost:8000')
).replace(/\/+$/, '');

// Preconfigured IIIF manifests
const MANIFESTS = [
  {
    id: 'coll175',
    label: 'Score 1: "Hail! Minnesota"',
    url: 'https://cdm16022.contentdm.oclc.org/iiif/2/p16022coll175:21310/manifest.json'
  },
  {
    id: 'coll406',
    label: 'Score 2: Andante Misterioso No. 6',
    url: 'https://cdm16022.contentdm.oclc.org/iiif/2/p16022coll406:253/manifest.json'
  }
];

function App() {
  const [selectedManifestId, setSelectedManifestId] = useState('coll175');
  const [currentCanvasIndex, setCurrentCanvasIndex] = useState(0);
  const [manifestPages, setManifestPages] = useState([]);
  const [isManifestLoading, setIsManifestLoading] = useState(false);
  const [musicxml, setMusicxml] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [customManifestInput, setCustomManifestInput] = useState('');
  const [customManifestUrl, setCustomManifestUrl] = useState('');
  const alertTimeoutRef = useRef(null);

  const selectedManifest = MANIFESTS.find(m => m.id === selectedManifestId);
  const normalizedCustomManifestUrl = customManifestUrl.trim();
  const manifestUrl = normalizedCustomManifestUrl || selectedManifest.url;

  React.useEffect(() => {
    let cancelled = false;
    const fetchManifestInfo = async () => {
      if (!manifestUrl) return;
      setIsManifestLoading(true);
      try {
        const response = await axios.get(`${API_BASE_URL}/api/manifest-info`, {
          params: { manifest_url: manifestUrl }
        });
        if (cancelled) return;
        const pages = Array.isArray(response.data?.pages) ? response.data.pages : [];
        setManifestPages(pages);
        setCurrentCanvasIndex((prev) => (prev < pages.length ? prev : 0));
      } catch (err) {
        if (!cancelled) {
          setManifestPages([]);
          setCurrentCanvasIndex(0);
          setError('✗ Could not load manifest pages. Check backend status and manifest URL.');
          console.error('Manifest info request failed:', err);
        }
      } finally {
        if (!cancelled) {
          setIsManifestLoading(false);
        }
      }
    };

    fetchManifestInfo();

    return () => {
      cancelled = true;
    };
  }, [manifestUrl]);

  const handleManifestChange = (id) => {
    setSelectedManifestId(id);
    setCustomManifestInput('');
    setCustomManifestUrl('');
    setCurrentCanvasIndex(0);
    setMusicxml(null);
    setError(null);
  };

  const applyCustomManifestUrl = (rawUrl) => {
    const nextUrl = rawUrl.trim();
    setCustomManifestInput(nextUrl);
    setCustomManifestUrl(nextUrl);
    setCurrentCanvasIndex(0);
    setMusicxml(null);
    setError(null);
  };

  const handleCanvasChange = useCallback((index) => {
    setCurrentCanvasIndex(index);
    setMusicxml(null);
  }, []);

  const handleRunOMR = async () => {
    if (manifestPages.length === 0) {
      showAlert('✗ No pages are available for this manifest yet.', 'error');
      return;
    }

    setIsLoading(true);
    setError(null);
    setMusicxml(null);

    try {
      const response = await axios.post(`${API_BASE_URL}/api/omr`, {
        manifest_url: manifestUrl,
        canvas_index: currentCanvasIndex
      });

      setMusicxml(response.data.musicxml);
      
      // Show cache status
      if (response.data.cached) {
        showAlert('✓ Loaded from cache (instant)', 'success');
      } else {
        showAlert('✓ OMR completed successfully', 'success');
      }
    } catch (err) {
      const errorMsg = err.response?.data?.detail || err.message || 'Unknown error';
      setError(errorMsg);
      showAlert(`✗ Error: ${errorMsg}`, 'error');
      console.error('OMR request failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const showAlert = (message, type) => {
    setError(message);
    if (alertTimeoutRef.current) {
      clearTimeout(alertTimeoutRef.current);
    }
    alertTimeoutRef.current = setTimeout(() => {
      setError(null);
    }, 4000);
  };

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <h1>🎵 IIIF Sheet Music OMR Player</h1>
        
        {/* Manifest Selector */}
        <div className="manifest-selector">
          <div className="preset-buttons">
            {MANIFESTS.map((manifest) => (
              <button
                key={manifest.id}
                className={`manifest-btn ${selectedManifestId === manifest.id && !customManifestUrl ? 'active' : ''}`}
                onClick={() => handleManifestChange(manifest.id)}
              >
                {manifest.label}
              </button>
            ))}
          </div>

          {/* Custom Manifest URL Input */}
          <div className="custom-manifest-input">
            <input
              type="text"
              placeholder="Or paste a custom IIIF manifest URL (v2/v3)..."
              value={customManifestInput}
              onChange={(e) => setCustomManifestInput(e.target.value)}
              onPaste={(e) => {
                const pastedText = e.clipboardData?.getData('text') || '';
                if (!pastedText) return;
                e.preventDefault();
                applyCustomManifestUrl(pastedText);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  applyCustomManifestUrl(customManifestInput);
                }
              }}
              className="manifest-url-input"
            />
            <button
              className="clear-btn"
              onClick={() => applyCustomManifestUrl(customManifestInput)}
              disabled={!customManifestInput.trim()}
            >
              Load URL
            </button>
            {customManifestInput && (
              <button 
                className="clear-btn"
                onClick={() => {
                  setCustomManifestInput('');
                  setCustomManifestUrl('');
                  setSelectedManifestId('coll175');
                  setCurrentCanvasIndex(0);
                  setMusicxml(null);
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Primary Action */}
        <div className="action-bar">
          <div className="page-selector">
            <label htmlFor="page-select">Page:</label>
            <select
              id="page-select"
              value={currentCanvasIndex}
              onChange={(e) => {
                setCurrentCanvasIndex(parseInt(e.target.value, 10));
                setMusicxml(null);
                setError(null);
              }}
              disabled={isLoading || isManifestLoading || manifestPages.length === 0}
            >
              {(manifestPages.length ? manifestPages : [{ index: 0, label: 'Page 1' }]).map((page) => (
                <option key={page.index} value={page.index}>
                  {page.label || `Page ${page.index + 1}`}
                </option>
              ))}
            </select>
          </div>
          <button 
            className="action-btn"
            onClick={handleRunOMR}
            disabled={isLoading || isManifestLoading || !manifestUrl || manifestPages.length === 0}
          >
            {isLoading ? '🔄 Processing...' : '🎯 Listen to Current Page (Run OMR)'}
          </button>
        </div>

        {/* Error/Success Alert */}
        {error && (
          <div className={`alert ${error.startsWith('✗') ? 'alert-error' : 'alert-success'}`}>
            {error}
          </div>
        )}
      </header>

      {/* Main Workspace: 2-Column Split View */}
      <div className="workspace">
        {/* Left Pane: Universal Viewer */}
        <div className="pane left-pane">
          <div className="pane-label">📖 Original Scan</div>
          <UniversalViewerWrapper 
            manifestUrl={manifestUrl}
            canvasIndex={currentCanvasIndex}
            onCanvasChange={handleCanvasChange}
          />
        </div>

        {/* Right Pane: Score Audio Player */}
        <div className="pane right-pane">
          <div className="pane-label">🎼 Recognized Score & Playback</div>
          <ScoreAudioPlayer 
            musicxml={musicxml}
            isLoading={isLoading}
          />
        </div>
      </div>
    </div>
  );
}

export default App;
