/**
 * Main App Component: Layout and state management for IIIF OMR Player
 */
import React, { useState, useRef } from 'react';
import axios from 'axios';
import UniversalViewerWrapper from './components/UniversalViewerWrapper';
import ScoreAudioPlayer from './components/ScoreAudioPlayer';
import './App.css';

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
  const [musicxml, setMusicxml] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [customManifestUrl, setCustomManifestUrl] = useState('');
  const alertTimeoutRef = useRef(null);

  const selectedManifest = MANIFESTS.find(m => m.id === selectedManifestId);
  const manifestUrl = customManifestUrl || selectedManifest.url;

  const handleManifestChange = (id) => {
    setSelectedManifestId(id);
    setCustomManifestUrl('');
    setMusicxml(null);
    setError(null);
  };

  const handleCanvasChange = (index) => {
    setCurrentCanvasIndex(index);
    setMusicxml(null);
  };

  const handleRunOMR = async () => {
    setIsLoading(true);
    setError(null);
    setMusicxml(null);

    try {
      const response = await axios.post('http://localhost:8000/api/omr', {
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
              placeholder="Or paste a custom IIIF v2 manifest URL..."
              value={customManifestUrl}
              onChange={(e) => setCustomManifestUrl(e.target.value)}
              className="manifest-url-input"
            />
            {customManifestUrl && (
              <button 
                className="clear-btn"
                onClick={() => {
                  setCustomManifestUrl('');
                  setSelectedManifestId('coll175');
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
          <button 
            className="action-btn"
            onClick={handleRunOMR}
            disabled={isLoading || !manifestUrl}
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
