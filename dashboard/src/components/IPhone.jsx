// An iPhone 15 Pro drawn to its real proportions (screen 393×852 pt, 22 pt border, 55 pt screen corners, Dynamic Island
// 126×37 pt), showing a reel the way a reels app does: status bar, the 9:16 video at full width, the caption and actions
// over it, and the tab bar under it. Every size is in container units, so the phone scales as one piece.
import React, { useEffect, useRef } from 'react';
import { Heart, Home, MessageCircle, MoreHorizontal, Search, Send, SquarePlay, SquarePlus, Volume2, VolumeX } from 'lucide-react';
import '../styles/iphone.css';

function StatusBar() {
  return (
    <div className="iph-status" aria-hidden="true">
      <span className="iph-time">9:41</span>
      <span className="iph-icons">
        <svg viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
        <svg viewBox="0 0 16 12"><path d="M8 2.4c2.3 0 4.4.9 6 2.4l1.2-1.2A10.2 10.2 0 0 0 8 .7 10.2 10.2 0 0 0 .8 3.6L2 4.8a8.5 8.5 0 0 1 6-2.4Zm0 3.4c1.4 0 2.6.5 3.6 1.4l1.2-1.2A6.8 6.8 0 0 0 8 4.1 6.8 6.8 0 0 0 3.2 6l1.2 1.2c1-.9 2.2-1.4 3.6-1.4Zm0 3.4c.5 0 1 .2 1.3.5L8 11 6.7 9.7c.3-.3.8-.5 1.3-.5Z" /></svg>
        <svg viewBox="0 0 27 12"><rect x="0.5" y="0.5" width="23" height="11" rx="3.4" fill="none" stroke="currentColor" opacity=".4" /><rect x="2" y="2" width="20" height="8" rx="2" /><path d="M25 4v4c.8-.3 1.4-1.1 1.4-2S25.8 4.3 25 4Z" opacity=".45" /></svg>
      </span>
    </div>
  );
}

/** demo: { id, handle, caption, likes, comments }. muted and onToggleSound are optional (the hero phone has sound). */
export function IPhone({ demo, muted = true, onToggleSound, className = '', label }) {
  const video = useRef(null);
  useEffect(() => { if (video.current) video.current.muted = muted; }, [muted]);
  return (
    <figure className={`iph ${className}`} aria-label={label}>
      <span className="iph-btn iph-action" /><span className="iph-btn iph-vol-up" /><span className="iph-btn iph-vol-down" /><span className="iph-btn iph-power" />
      <div className="iph-screen">
        <StatusBar />
        <span className="iph-island" aria-hidden="true" />
        <div className="iph-reel">
          <video ref={video} src={`/demos/${demo.id}.mp4`} poster={`/demos/${demo.id}.jpg`} autoPlay muted loop playsInline preload="metadata" />
          <div className="iph-overlay" aria-hidden="true">
            <div className="iph-meta">
              <p className="iph-user"><span className="iph-avatar" />{demo.handle ?? 'yourchannel'}<span className="iph-follow">Follow</span></p>
              <p className="iph-caption">{demo.caption}</p>
            </div>
            <div className="iph-side">
              <span><Heart /><small>{demo.likes ?? '12.4K'}</small></span>
              <span><MessageCircle /><small>{demo.comments ?? '318'}</small></span>
              <span><Send /></span>
              <span><MoreHorizontal /></span>
            </div>
          </div>
          {onToggleSound && (
            <button type="button" className="iph-sound" onClick={onToggleSound} aria-label={muted ? 'Turn sound on' : 'Mute'}>
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
          )}
        </div>
        <nav className="iph-tabs" aria-hidden="true"><Home /><Search /><SquarePlus /><SquarePlay className="is-on" /><span className="iph-me" /></nav>
        <span className="iph-home" aria-hidden="true" />
      </div>
    </figure>
  );
}
