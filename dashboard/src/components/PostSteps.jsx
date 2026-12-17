import React, { useState } from 'react';
import { Check, Copy, Download, ExternalLink } from 'lucide-react';
import { InstagramIcon } from '../lib/instagram.jsx';

// "Ready to post": the three things a creator does with a finished reel until direct publishing is live
// (save the video, copy the caption, post it in Instagram). Used under a finished reel in Create reel and the Library.

export function PostSteps({ mediaUrl, fileName, caption, versionLabel }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (!caption) return;
    try {
      await navigator.clipboard.writeText(caption);
    } catch {
      // Older iOS: copy through a hidden text area.
      const area = Object.assign(document.createElement('textarea'), { value: caption, readOnly: true });
      area.style.position = 'fixed'; area.style.opacity = '0';
      document.body.appendChild(area); area.select(); document.execCommand('copy'); area.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <ol className="ps-steps" aria-label="Post your reel in 3 steps">
      <li>
        <span className="ps-num">1</span>
        <div className="ps-body">
          <strong>Save the reel</strong>
          <span>MP4, 1080 × 1920{versionLabel ? ` · ${versionLabel}` : ''}</span>
        </div>
        <a className="cr-btn cr-btn-primary ps-action" href={mediaUrl} download={fileName} target="_blank" rel="noreferrer">
          <Download size={14} /><span>Download</span>
        </a>
      </li>
      <li>
        <span className="ps-num">2</span>
        <div className="ps-body">
          <strong>Copy the caption</strong>
          <span>{caption ? 'Caption and hashtags, ready to paste' : 'Write a caption below first'}</span>
        </div>
        <button type="button" className="cr-btn cr-btn-secondary ps-action" onClick={copy} disabled={!caption}>
          {copied ? <Check size={14} /> : <Copy size={14} />}<span>{copied ? 'Copied' : 'Copy caption'}</span>
        </button>
      </li>
      <li>
        <span className="ps-num">3</span>
        <div className="ps-body">
          <strong>Post it on Instagram</strong>
          <span>New post → Reel → pick the video → paste the caption.
            <em className="ig-soon-inline">Direct publishing soon</em></span>
        </div>
        <a className="cr-btn cr-btn-secondary ps-action" href="https://www.instagram.com/" target="_blank" rel="noreferrer">
          <InstagramIcon size={14} /><span>Open Instagram</span><ExternalLink size={12} />
        </a>
      </li>
    </ol>
  );
}
