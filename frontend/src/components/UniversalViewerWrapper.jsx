/**
 * Wrapper for Universal Viewer v4 with IIIF manifest support.
 */
import React, { useEffect, useMemo } from 'react';

export const UniversalViewerWrapper = ({ 
  manifestUrl, 
  canvasIndex = 0,
  onCanvasChange = () => {} 
}) => {
  const viewerSrc = useMemo(() => {
    if (!manifestUrl) return '';
    const encodedManifest = encodeURIComponent(manifestUrl);
    const safeCanvasIndex = Number.isInteger(canvasIndex) && canvasIndex >= 0 ? canvasIndex : 0;
    // Keep manifest in hash for UV parsing, and in query to force full iframe reload on change.
    return `https://uv-v4.netlify.app/uv.html?manifestReload=${encodedManifest}&canvasReload=${safeCanvasIndex}#?manifest=${encodedManifest}&cv=${safeCanvasIndex}`;
  }, [manifestUrl, canvasIndex]);

  useEffect(() => {
    // Reset to first canvas when manifest changes.
    onCanvasChange(0);
  }, [manifestUrl, onCanvasChange]);

  if (!viewerSrc) {
    return null;
  }

  return (
    <iframe
      key={viewerSrc}
      title="Universal Viewer"
      src={viewerSrc}
      style={{ width: '100%', height: '80vh', border: '0' }}
      allow="fullscreen"
    />
  );
};

export default UniversalViewerWrapper;
