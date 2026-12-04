/**
 * Score Audio Player: Renders MusicXML via OSMD with real-time Web Audio playback.
 * Uses SoundFont sampled instruments for more realistic timbre.
 */
import React, { useEffect, useRef, useState } from 'react';
import * as OpenSheetMusicDisplay from 'opensheetmusicdisplay';
import Soundfont from 'soundfont-player';

const INSTRUMENT_PRESETS = {
  piano: {
    label: 'Piano',
    soundfont: 'acoustic_grand_piano',
    gain: 0.9
  },
  acousticGuitar: {
    label: 'Acoustic Guitar',
    soundfont: 'acoustic_guitar_nylon',
    gain: 0.95
  },
  ukulele: {
    label: 'Ukulele',
    soundfont: 'acoustic_guitar_nylon',
    gain: 0.78
  },
  violin: {
    label: 'Violin',
    soundfont: 'violin',
    gain: 0.85
  },
  flute: {
    label: 'Flute',
    soundfont: 'flute',
    gain: 0.85
  },
  organ: {
    label: 'Organ',
    soundfont: 'drawbar_organ',
    gain: 0.9
  }
};

export const ScoreAudioPlayer = ({ musicxml, isLoading = false }) => {
  const containerRef = useRef(null);
  const osmdRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [tempo, setTempo] = useState(120);
  const [instrument, setInstrument] = useState('piano');
  const [isInstrumentLoading, setIsInstrumentLoading] = useState(false);
  const playbackStateRef = useRef({ isPlaying: false });
  const scheduledTimeoutsRef = useRef([]);
  const audioContextRef = useRef(null);
  const playerRef = useRef(null);
  const activeNodesRef = useRef([]);

  const getAudioContext = () => {
    if (!audioContextRef.current) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      audioContextRef.current = new Ctor();
    }
    return audioContextRef.current;
  };

  const stopActiveNodes = () => {
    activeNodesRef.current.forEach((node) => {
      if (node?.stop) {
        try {
          node.stop();
        } catch (_error) {
          // no-op
        }
      }
    });
    activeNodesRef.current = [];
  };

  const clearScheduledPlayback = () => {
    scheduledTimeoutsRef.current.forEach((timeoutId) => clearTimeout(timeoutId));
    scheduledTimeoutsRef.current = [];
  };

  const loadInstrument = async (instrumentKey) => {
    const preset = INSTRUMENT_PRESETS[instrumentKey] || INSTRUMENT_PRESETS.piano;
    setIsInstrumentLoading(true);
    try {
      const context = getAudioContext();
      playerRef.current = await Soundfont.instrument(context, preset.soundfont, { gain: preset.gain });
    } finally {
      setIsInstrumentLoading(false);
    }
  };

  // Initialize OSMD when musicxml changes
  useEffect(() => {
    if (!musicxml || isLoading) return;

    const initOSMD = async () => {
      try {
        if (containerRef.current) {
          containerRef.current.innerHTML = '';
        }

        const osmd = new OpenSheetMusicDisplay.OpenSheetMusicDisplay(
          containerRef.current,
          {
            autoResize: true,
            followCursor: true
          }
        );

        await osmd.load(musicxml);
        osmd.render();
        osmdRef.current = osmd;
      } catch (error) {
        console.error('OSMD initialization failed:', error);
      }
    };

    initOSMD();

    return () => {
      playbackStateRef.current.isPlaying = false;
      clearScheduledPlayback();
      stopActiveNodes();
      osmdRef.current = null;
    };
  }, [musicxml, isLoading]);

  useEffect(() => {
    loadInstrument(instrument).catch((error) => {
      console.error('Instrument load failed:', error);
    });
  }, [instrument]);

  useEffect(() => {
    return () => {
      clearScheduledPlayback();
      stopActiveNodes();
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => undefined);
        audioContextRef.current = null;
      }
    };
  }, []);

  const handlePlay = async () => {
    if (!osmdRef.current || !musicxml) return;

    clearScheduledPlayback();
    stopActiveNodes();
    setIsPlaying(true);
    playbackStateRef.current.isPlaying = true;

    try {
      const context = getAudioContext();
      if (context.state === 'suspended') {
        await context.resume();
      }

      if (!playerRef.current) {
        await loadInstrument(instrument);
      }
      if (!playerRef.current) {
        throw new Error('No soundfont instrument loaded');
      }

      const notes = extractNotesFromMusicXML(musicxml, tempo);
      if (notes.length === 0) {
        setIsPlaying(false);
        playbackStateRef.current.isPlaying = false;
        return;
      }

      let elapsed = 0;
      const startAt = context.currentTime + 0.04;
      const preset = INSTRUMENT_PRESETS[instrument] || INSTRUMENT_PRESETS.piano;

      notes.forEach((note) => {
        const node = playerRef.current.play(
          note.pitch,
          startAt + elapsed,
          { duration: note.durationSeconds, gain: preset.gain }
        );
        activeNodesRef.current.push(node);
        elapsed += note.durationSeconds;
      });

      const doneTimeoutId = setTimeout(() => {
        setIsPlaying(false);
        playbackStateRef.current.isPlaying = false;
        activeNodesRef.current = [];
        scheduledTimeoutsRef.current = [];
      }, (elapsed + 0.05) * 1000);
      scheduledTimeoutsRef.current.push(doneTimeoutId);
    } catch (error) {
      console.error('Playback error:', error);
      setIsPlaying(false);
      playbackStateRef.current.isPlaying = false;
      clearScheduledPlayback();
      stopActiveNodes();
    }
  };

  const handlePause = () => {
    clearScheduledPlayback();
    stopActiveNodes();
    setIsPlaying(false);
    playbackStateRef.current.isPlaying = false;
  };

  const handleStop = () => {
    clearScheduledPlayback();
    stopActiveNodes();
    setIsPlaying(false);
    playbackStateRef.current.isPlaying = false;
  };

  const handleTempoChange = (e) => {
    setTempo(parseInt(e.target.value, 10));
  };

  const handleInstrumentChange = (e) => {
    const nextInstrument = e.target.value;
    if (playbackStateRef.current.isPlaying) {
      clearScheduledPlayback();
      stopActiveNodes();
      setIsPlaying(false);
      playbackStateRef.current.isPlaying = false;
    }
    setInstrument(nextInstrument);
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
        <button onClick={handlePlay} disabled={isPlaying || !musicxml || isInstrumentLoading}>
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
