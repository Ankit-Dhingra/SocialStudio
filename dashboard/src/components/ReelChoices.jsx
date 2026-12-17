import React, { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play } from 'lucide-react';

// The reel choices shared by Preferences and Create reel: look (with real stills), language, voice (with a sample) and speed.
// Every picker is a radio group: arrow keys move, the selected card is marked with a tick, and each works at phone width.

/** Look cards: a real still of the same reel in each look; the dots (or hover) show other scenes. */
export function LookPicker({ themes = [], value, onChange, compact = false }) {
  return (
    <div className={`rc-looks ${compact ? 'compact' : ''}`} role="radiogroup" aria-label="Look">
      {themes.map(theme => <LookCard key={theme.id} theme={theme} selected={value === theme.id} onSelect={() => onChange(theme.id)} />)}
    </div>
  );
}

function LookCard({ theme, selected, onSelect }) {
  const stills = theme.stills?.length ? theme.stills : [];
  const [shown, setShown] = useState(0);
  const [broken, setBroken] = useState(false);
  const pictures = stills.length > 0 && !broken;
  return (
    <div className={`rc-look ${selected ? 'on' : ''}`} onMouseLeave={() => setShown(0)}>
      <div className="rc-look-media">
        <button type="button" role="radio" aria-checked={selected} className="rc-look-pick" onClick={onSelect}
          aria-label={`${theme.label}: ${theme.description}`}>
          <span className="rc-look-frame" style={{ background: theme.preview?.canvas }}>
            {pictures
              ? <img src={stills[shown]} alt="" loading="lazy" onError={() => setBroken(true)} />
              : <span className="rc-look-fallback" style={{ color: theme.preview?.ink, fontFamily: theme.preview?.font }}>Aa<i style={{ background: theme.preview?.accent }} /></span>}
            {selected && <span className="rc-look-tick"><Check size={13} strokeWidth={3} /></span>}
          </span>
        </button>
        {pictures && stills.length > 1 && (
          <span className="rc-look-dots">
            {stills.map((still, index) => (
              <button key={still} type="button" className={index === shown ? 'on' : ''} aria-label={`Show ${theme.label}, scene ${index + 1}`}
                onMouseEnter={() => setShown(index)} onFocus={() => setShown(index)} onClick={() => setShown(index)} />
            ))}
          </span>
        )}
      </div>
      <button type="button" tabIndex={-1} className="rc-look-text" onClick={onSelect}>
        <strong>{theme.label}</strong>
        <span>{theme.description}</span>
      </button>
    </div>
  );
}

/** A row of 2–3 equal options (language, speed). */
export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="rc-seg" role="radiogroup" aria-label={label}>
      {options.map(option => (
        <button key={option.id} type="button" role="radio" aria-checked={value === option.id} className={value === option.id ? 'on' : ''}
          onClick={() => onChange(option.id)}>
          <strong>{option.label}</strong>
          {option.description && <span>{option.description}</span>}
        </button>
      ))}
    </div>
  );
}

export const speedLabel = speed => ({ calm: 'Calm', normal: 'Normal', fast: 'Fast' })[speed] ?? speed;
const speedHint = { calm: 'Slower, clear', normal: 'Reels pace', fast: 'Quick, punchy' };
export function SpeedPicker({ speeds = [], value, onChange }) {
  return <Segmented label="Speed" value={value} onChange={onChange}
    options={speeds.map(speed => ({ id: speed.id, label: speed.label, description: speedHint[speed.id] }))} />;
}

export function LanguagePicker({ languages = [], value, onChange }) {
  return <Segmented label="Language" value={value} onChange={onChange} options={languages} />;
}

// One sample plays at a time across the page.
let playing = null;

/** Voice cards for one language, each with a play button for its sample. */
export function VoicePicker({ voices = [], language, value, onChange }) {
  const list = voices.filter(voice => voice.language === language);
  return (
    <div className="rc-voices" role="radiogroup" aria-label="Voice">
      {list.map(voice => (
        <div key={voice.id} className={`rc-voice ${value === voice.id ? 'on' : ''}`}>
          <SampleButton voice={voice} />
          <button type="button" role="radio" aria-checked={value === voice.id} className="rc-voice-pick" onClick={() => onChange(voice.id)}>
            <strong>{voice.label}</strong>
            <span>{voice.style}</span>
          </button>
          {value === voice.id && <Check size={14} strokeWidth={3} className="rc-voice-tick" aria-hidden="true" />}
        </div>
      ))}
    </div>
  );
}

function SampleButton({ voice }) {
  const audio = useRef(null);
  const [state, setState] = useState('idle'); // idle | playing | missing
  useEffect(() => () => { audio.current?.pause(); }, []);
  function toggle() {
    if (!audio.current) {
      audio.current = new Audio(voice.sample);
      audio.current.onended = () => setState('idle');
      audio.current.onpause = () => setState(current => (current === 'playing' ? 'idle' : current));
      audio.current.onerror = () => setState('missing');
    }
    if (state === 'playing') { audio.current.pause(); return; }
    if (playing && playing !== audio.current) playing.pause();
    playing = audio.current;
    audio.current.currentTime = 0;
    audio.current.play().then(() => setState('playing')).catch(() => setState('missing'));
  }
  return (
    <button type="button" className={`rc-sample ${state}`} onClick={toggle} disabled={state === 'missing'}
      title={state === 'missing' ? 'Sample not available yet' : state === 'playing' ? 'Stop' : `Play ${voice.label}`}
      aria-label={state === 'playing' ? `Stop ${voice.label}` : `Play a sample of ${voice.label}`}>
      {state === 'playing' ? <Pause size={13} /> : <Play size={13} />}
    </button>
  );
}

/** The voice's name for summaries ("Sunny · Normal"). */
export function voiceSummary(options, voiceId, speed) {
  const voice = options?.voices?.find(item => item.id === voiceId);
  return `${voice?.label ?? 'Default voice'} · ${speedLabel(speed)}`;
}
