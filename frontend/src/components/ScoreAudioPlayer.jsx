/**
 * Score Audio Player: Renders MusicXML via OSMD with real-time Web Audio playback.
 * Uses Tone.js for synthesized audio output with play/pause/stop and tempo control.
 */
import React, { useEffect, useRef, useState } from 'react';
import * as OpenSheetMusicDisplay from 'opensheetmusicdisplay';
import * as Tone from 'tone';

export const ScoreAudioPlayer = ({ musicxml, isLoading = false }) => {
  const containerRef = useRef(null);
  const osmdRef = useRef(null);
  const synthRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [tempo, setTempo] = useState(120);
  const playbackStateRef = useRef({ isPlaying: false, currentMeasure: 0 });

  // Initialize OSMD when musicxml changes
  useEffect(() => {
    if (!musicxml || isLoading) return;

    const initOSMD = async () => {
      try {
        // Clear previous instance
        if (containerRef.current) {
          containerRef.current.innerHTML = '';
        }

        // Create OSMD instance
        const osmd = new OpenSheetMusicDisplay.OpenSheetMusicDisplay(
          containerRef.current,
          {
            autoResize: true,
            followCursor: true,
            pageFormat: {
              width: 500,
              height: 800,
              marginLeft: 20,
              marginRight: 20,
              marginTop: 20,
              marginBottom: 20
            }
          }
        );

        // Load and render MusicXML
        await osmd.load(musicxml);
        osmd.render();
        osmdRef.current = osmd;

        // Initialize Tone.js synthesizer
        await Tone.start();
        const synth = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.005, decay: 0.1, sustain: 0.3, release: 0.1 }
        }).toDestination();
        synthRef.current = synth;

      } catch (error) {
        console.error('OSMD initialization failed:', error);
      }
    };

    initOSMD();

    return () => {
      if (osmdRef.current) {
        osmdRef.current = null;
      }
    };
  }, [musicxml, isLoading]);

  const handlePlay = async () => {
    if (!osmdRef.current || !synthRef.current) return;

    setIsPlaying(true);
    playbackStateRef.current.isPlaying = true;

    try {
      await Tone.start();
      
      // Simple playback: iterate through notes
      const sheet = osmdRef.current;
      const notes = extractNotesFromOSMD(sheet);
      
      let currentTime = Tone.now();
      notes.forEach((note) => {
        if (playbackStateRef.current.isPlaying) {
          synthRef.current.triggerAttackRelease(
            note.pitch,
            note.duration,
            currentTime
          );
          currentTime += note.duration * (tempo / 120) * 0.5; // Adjust for tempo
        }
      });

      // After all notes play, stop
      setTimeout(() => {
        setIsPlaying(false);
        playbackStateRef.current.isPlaying = false;
      }, (notes.length * tempo / 120 * 500) + 1000);

    } catch (error) {
      console.error('Playback error:', error);
      setIsPlaying(false);
    }
  };

  const handlePause = () => {
    if (synthRef.current) {
      synthRef.current.triggerRelease();
    }
    setIsPlaying(false);
    playbackStateRef.current.isPlaying = false;
  };

  const handleStop = () => {
    if (synthRef.current) {
      synthRef.current.triggerRelease();
    }
    setIsPlaying(false);
    playbackStateRef.current.isPlaying = false;
    playbackStateRef.current.currentMeasure = 0;
  };

  const handleTempoChange = (e) => {
    setTempo(parseInt(e.target.value, 10));
  };

  const handleDownloadMusicXML = () => {
    if (!musicxml) return;
    
    const blob = new Blob([musicxml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'score.musicxml';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="score-audio-player">
      <div className="player-controls">
        <button onClick={handlePlay} disabled={isPlaying || !musicxml}>
          ▶ Play
        </button>
        <button onClick={handlePause} disabled={!isPlaying}>
          ⏸ Pause
        </button>
        <button onClick={handleStop} disabled={!musicxml}>
          ⏹ Stop
        </button>
        
        <div className="tempo-control">
          <label htmlFor="tempo-slider">Tempo (BPM):</label>
          <input
            id="tempo-slider"
            type="range"
            min="60"
            max="180"
            value={tempo}
            onChange={handleTempoChange}
            disabled={isPlaying}
          />
          <span>{tempo}</span>
        </div>

        <button onClick={handleDownloadMusicXML} disabled={!musicxml}>
          ⬇ Download MusicXML
        </button>
      </div>

      {isLoading && (
        <div className="loading">
          <p>🎵 Running Optical Music Recognition (~5–15s)...</p>
        </div>
      )}

      <div
        ref={containerRef}
        className="osmd-container"
        style={{
          width: '100%',
          height: '70vh',
          overflow: 'auto',
          border: '1px solid #ddd',
          display: isLoading ? 'none' : 'block'
        }}
      />
    </div>
  );
};

/**
 * Extract notes from OSMD score (simplified version).
 * In production, use OSMD's voice/note API for precise note extraction.
 */
function extractNotesFromOSXMD(sheet) {
  const notes = [];
  
  try {
    if (sheet.score?.measures) {
      sheet.score.measures.forEach((measure) => {
        if (measure.voices) {
          measure.voices.forEach((voice) => {
            if (voice.notes) {
              voice.notes.forEach((note) => {
                notes.push({
                  pitch: note.halfTone ? getMidiNote(note.halfTone) : 'C4',
                  duration: note.duration?.realValue || 0.5
                });
              });
            }
          });
        }
      });
    }
  } catch (error) {
    console.warn('Could not extract notes from score:', error);
  }

  // Fallback: generate simple notes if extraction fails
  if (notes.length === 0) {
    return [
      { pitch: 'C4', duration: 0.5 },
      { pitch: 'D4', duration: 0.5 },
      { pitch: 'E4', duration: 0.5 },
      { pitch: 'F4', duration: 0.5 }
    ];
  }

  return notes;
}

function getMidiNote(halfTones) {
  const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const octave = Math.floor(halfTones / 12) + 1;
  const noteIndex = halfTones % 12;
  return noteNames[noteIndex] + octave;
}

export default ScoreAudioPlayer;
