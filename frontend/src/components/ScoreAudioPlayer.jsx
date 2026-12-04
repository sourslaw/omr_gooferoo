/**
 * Score Audio Player: Renders MusicXML via OSMD with real-time Web Audio playback.
 * Uses Tone.js for synthesized audio output with play/pause/stop and tempo control.
 */
import React, { useEffect, useRef, useState } from 'react';
import * as OpenSheetMusicDisplay from 'opensheetmusicdisplay';
import * as Tone from 'tone';

const INSTRUMENT_PRESETS = {
  piano: {
    label: 'Piano-like',
    synthType: Tone.Synth,
    options: {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.005, decay: 0.12, sustain: 0.35, release: 0.2 }
    }
  },
  sine: {
    label: 'Soft Sine',
    synthType: Tone.Synth,
    options: {
      oscillator: { type: 'sine' },
      envelope: { attack: 0.01, decay: 0.1, sustain: 0.4, release: 0.25 }
    }
  },
  bright: {
    label: 'Bright Square',
    synthType: Tone.Synth,
    options: {
      oscillator: { type: 'square' },
      envelope: { attack: 0.003, decay: 0.08, sustain: 0.3, release: 0.12 }
    }
  },
  fmBell: {
    label: 'FM Bell',
    synthType: Tone.FMSynth,
    options: {
      harmonicity: 3,
      modulationIndex: 10,
      envelope: { attack: 0.002, decay: 0.25, sustain: 0.1, release: 0.5 }
    }
  },
  amOrgan: {
    label: 'AM Organ',
    synthType: Tone.AMSynth,
    options: {
      harmonicity: 1.5,
      envelope: { attack: 0.01, decay: 0.06, sustain: 0.7, release: 0.2 }
    }
  },
  acousticGuitar: {
    label: 'Acoustic Guitar',
    synthType: Tone.Synth,
    options: {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.002, decay: 0.18, sustain: 0.08, release: 0.12 }
    }
  },
  ukulele: {
    label: 'Ukulele',
    synthType: Tone.Synth,
    options: {
      oscillator: { type: 'sine' },
      envelope: { attack: 0.002, decay: 0.14, sustain: 0.04, release: 0.1 }
    }
  }
};

export const ScoreAudioPlayer = ({ musicxml, isLoading = false }) => {
  const containerRef = useRef(null);
  const osmdRef = useRef(null);
  const synthRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [tempo, setTempo] = useState(120);
  const [instrument, setInstrument] = useState('piano');
  const playbackStateRef = useRef({ isPlaying: false, currentMeasure: 0 });
  const scheduledTimeoutsRef = useRef([]);

  const createSynth = (instrumentKey) => {
    const preset = INSTRUMENT_PRESETS[instrumentKey] || INSTRUMENT_PRESETS.piano;
    if (synthRef.current) {
      synthRef.current.dispose();
    }
    synthRef.current = new Tone.PolySynth(preset.synthType, preset.options).toDestination();
  };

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
            followCursor: true
          }
        );

        // Load and render MusicXML
        await osmd.load(musicxml);
        osmd.render();
        osmdRef.current = osmd;

        // Initialize Tone.js synthesizer with selected timbre.
        createSynth(instrument);

      } catch (error) {
        console.error('OSMD initialization failed:', error);
      }
    };

    initOSMD();

    return () => {
      playbackStateRef.current.isPlaying = false;
      scheduledTimeoutsRef.current.forEach((timeoutId) => clearTimeout(timeoutId));
      scheduledTimeoutsRef.current = [];
      if (synthRef.current) {
        synthRef.current.triggerRelease();
        synthRef.current.dispose();
        synthRef.current = null;
      }
      if (osmdRef.current) {
        osmdRef.current = null;
      }
    };
  }, [instrument, musicxml, isLoading]);

  const handlePlay = async () => {
    if (!osmdRef.current || !synthRef.current) return;

    clearScheduledPlayback();
    setIsPlaying(true);
    playbackStateRef.current.isPlaying = true;

    try {
      await Tone.start();
      
      // Parse and schedule the whole recognized sheet from MusicXML.
      const notes = extractNotesFromMusicXML(musicxml, tempo);
      if (notes.length === 0) {
        setIsPlaying(false);
        playbackStateRef.current.isPlaying = false;
        return;
      }

      let elapsedMs = 0;
      notes.forEach((note) => {
        const timeoutId = setTimeout(() => {
          if (!playbackStateRef.current.isPlaying || !synthRef.current) return;
          synthRef.current.triggerAttackRelease(note.pitch, note.durationSeconds);
        }, elapsedMs);
        scheduledTimeoutsRef.current.push(timeoutId);
        elapsedMs += note.durationSeconds * 1000;
      });

      const doneTimeoutId = setTimeout(() => {
        setIsPlaying(false);
        playbackStateRef.current.isPlaying = false;
        scheduledTimeoutsRef.current = [];
      }, elapsedMs + 50);
      scheduledTimeoutsRef.current.push(doneTimeoutId);

    } catch (error) {
      console.error('Playback error:', error);
      setIsPlaying(false);
      playbackStateRef.current.isPlaying = false;
    }
  };

  const handlePause = () => {
    clearScheduledPlayback();
    if (synthRef.current) {
      synthRef.current.triggerRelease();
    }
    setIsPlaying(false);
    playbackStateRef.current.isPlaying = false;
  };

  const handleStop = () => {
    clearScheduledPlayback();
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

  const handleInstrumentChange = (e) => {
    const nextInstrument = e.target.value;
    const wasPlaying = playbackStateRef.current.isPlaying;
    if (wasPlaying) {
      clearScheduledPlayback();
      if (synthRef.current) {
        synthRef.current.triggerRelease();
      }
      setIsPlaying(false);
      playbackStateRef.current.isPlaying = false;
    }
    setInstrument(nextInstrument);
    createSynth(nextInstrument);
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

  const clearScheduledPlayback = () => {
    scheduledTimeoutsRef.current.forEach((timeoutId) => clearTimeout(timeoutId));
    scheduledTimeoutsRef.current = [];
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

        <div className="instrument-control">
          <label htmlFor="instrument-select">Instrument:</label>
          <select
            id="instrument-select"
            value={instrument}
            onChange={handleInstrumentChange}
            disabled={isPlaying}
          >
            {Object.entries(INSTRUMENT_PRESETS).map(([key, preset]) => (
              <option key={key} value={key}>
                {preset.label}
              </option>
            ))}
          </select>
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
 * Parse MusicXML and return a flat note stream for simple synthesized playback.
 */
function extractNotesFromMusicXML(musicxml, tempoBpm) {
  const notes = [];

  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(musicxml, 'application/xml');
    const part = xmlDoc.querySelector('part');
    if (!part) return notes;

    let divisions = 1;
    const quarterNoteSeconds = 60 / tempoBpm;

    part.querySelectorAll('measure').forEach((measureEl) => {
      const divisionsEl = measureEl.querySelector('attributes > divisions');
      if (divisionsEl && divisionsEl.textContent) {
        const parsedDivisions = Number(divisionsEl.textContent);
        if (!Number.isNaN(parsedDivisions) && parsedDivisions > 0) {
          divisions = parsedDivisions;
        }
      }

      measureEl.querySelectorAll('note').forEach((noteEl) => {
        if (noteEl.querySelector('rest')) return;

        const durationText = noteEl.querySelector('duration')?.textContent;
        const durationDivisions = durationText ? Number(durationText) : NaN;
        if (Number.isNaN(durationDivisions) || durationDivisions <= 0) return;

        const step = noteEl.querySelector('pitch > step')?.textContent;
        const octave = noteEl.querySelector('pitch > octave')?.textContent;
        if (!step || !octave) return;

        const alterText = noteEl.querySelector('pitch > alter')?.textContent;
        const alter = alterText ? Number(alterText) : 0;
        const pitch = toScientificPitch(step, alter, Number(octave));
        const durationSeconds = Math.max(
          (durationDivisions / divisions) * quarterNoteSeconds,
          0.08
        );

        notes.push({ pitch, durationSeconds });
      });
    });
  } catch (error) {
    console.warn('Could not parse MusicXML notes for playback:', error);
  }

  // Fallback short phrase if parsing fails.
  if (notes.length === 0) {
    return [
      { pitch: 'C4', durationSeconds: 0.25 },
      { pitch: 'D4', durationSeconds: 0.25 },
      { pitch: 'E4', durationSeconds: 0.25 },
      { pitch: 'F4', durationSeconds: 0.25 },
      { pitch: 'G4', durationSeconds: 0.25 },
      { pitch: 'A4', durationSeconds: 0.25 },
      { pitch: 'B4', durationSeconds: 0.25 },
      { pitch: 'C5', durationSeconds: 0.5 }
    ];
  }

  return notes;
}

function toScientificPitch(step, alter, octave) {
  const accidental = alter === 1 ? '#' : alter === -1 ? 'b' : '';
  return `${step}${accidental}${octave}`;
}

export default ScoreAudioPlayer;
