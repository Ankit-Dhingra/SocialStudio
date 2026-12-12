// Calls to /api/admin with the Clerk session token. Errors carry the server's message and code (e.g. "needs-2fa").
let tokenGetter = null;
export const registerTokenGetter = getter => { tokenGetter = getter; };

export class AdminError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}

export async function adminFetch(path, options = {}) {
  const token = await tokenGetter?.();
  const response = await fetch(`/api/admin${path}`, {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers, Authorization: `Bearer ${token}` },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new AdminError(body.error || 'Something went wrong.', response.status, body.code);
  return body;
}

export const rupees = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const count = value => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const shortDate = value => value
  ? new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
  : '—';

/** Downloads an admin file (e.g. the payments CSV) with the session token, under the server's file name. */
export async function adminDownload(path) {
  const token = await tokenGetter?.();
  const response = await fetch(`/api/admin${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new AdminError((await response.json().catch(() => ({}))).error || 'Download failed.', response.status);
  const name = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') || '')?.[1] || 'download.csv';
  const url = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
