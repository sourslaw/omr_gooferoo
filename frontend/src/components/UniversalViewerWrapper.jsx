/**
 * Wrapper for Universal Viewer v4 with IIIF manifest support and canvas tracking.
 */
import React, { useEffect, useRef } from 'react';

export const UniversalViewerWrapper = ({ 
  manifestUrl, 
  onCanvasChange = () => {} 
}) => {
  const containerRef = useRef(null);
  const uvInstanceRef = useRef(null);

  useEffect(() => {
    if (!manifestUrl) return;

    // Dynamically load Universal Viewer if not already loaded
    if (!window.UV) {
      const script = document.createElement('script');
      script.src = 'https://universalviewer.io/uv/uv.js';
      script.async = true;
      script.onload = () => {
        initializeViewer();
      };
      document.head.appendChild(script);
    } else {
      initializeViewer();
    }

    function initializeViewer() {
      if (containerRef.current && window.UV) {
        // Clear previous instance
        if (uvInstanceRef.current) {
          uvInstanceRef.current.destroy?.();
        }
        
        containerRef.current.innerHTML = '';
        
        const config = {
          id: 'uv',
          root: containerRef.current,
          iiifManifestId: manifestUrl,
          canvasIndex: 0,
          config: {},
          persistent: false
        };

        window.UV.init(config).then((instance) => {
          uvInstanceRef.current = instance;
          
          // Subscribe to canvas change events
          if (instance.on) {
            instance.on('canvasIndexChange', (index) => {
              onCanvasChange(index);
            });
          }
        }).catch((err) => {
          console.error('Universal Viewer initialization failed:', err);
        });
      }
    }

    return () => {
      // Cleanup on unmount or manifest change
      if (uvInstanceRef.current?.destroy) {
        uvInstanceRef.current.destroy();
        uvInstanceRef.current = null;
      }
    };
  }, [manifestUrl, onCanvasChange]);

  return (
    <div 
      ref={containerRef} 
      id="uv" 
      style={{ width: '100%', height: '80vh' }}
    />
  );
};

export default UniversalViewerWrapper;
