import React from 'react';
import { pipelineFetch } from './pipeline-api.js';

/** Calls /api/instagram…; throws the server's message (with its code) when it refuses. */
export async function igApi(path, { method = 'GET', body } = {}) {
  const response = await pipelineFetch(`/api/instagram${path}`, {
    method, headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { code: data.code, status: response.status });
  return data;
}

/** The Instagram glyph (lucide has none in this version). */
export function InstagramIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

export const timeZoneName = (() => {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone === 'Asia/Calcutta' || zone === 'Asia/Kolkata' ? 'India time (IST)' : zone.replace(/_/g, ' ');
  } catch { return 'your time zone'; }
})();

export const showTime = value => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

/** A Date as the value of <input type="datetime-local"> (local time, minutes). */
export function toLocalInput(date) {
  const d = new Date(date);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const captionCount = text => ({ chars: text.length, tags: (text.match(/#[\p{L}\p{N}_]+/gu) ?? []).length });
export const captionTooLong = text => { const { chars, tags } = captionCount(text); return chars > 2200 || tags > 30; };

export const statusLabels = {
  scheduled: 'Scheduled', processing: 'Posting…', published: 'Posted', failed: 'Failed', cancelled: 'Cancelled',
};

// Instagram's login comes back to /?instagram=callback&code=…&state=…: read it once when the app loads and clear it
// from the address bar; the Instagram page finishes the connection while signed in.
let loginReturn = null;
if (typeof window !== 'undefined') {
  const query = new URLSearchParams(window.location.search);
  if (query.get('instagram') === 'callback') {
    loginReturn = { code: query.get('code'), state: query.get('state'), error: query.get('error') };
    window.history.replaceState(null, '', window.location.pathname);
  }
}
export const instagramLoginWaiting = () => Boolean(loginReturn);
export function takeInstagramLogin() { const result = loginReturn; loginReturn = null; return result; }
