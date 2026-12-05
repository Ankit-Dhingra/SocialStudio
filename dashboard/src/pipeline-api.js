let getSessionToken;

export function registerPipelineTokenGetter(getToken) {
  getSessionToken = getToken;
  return () => { if (getSessionToken === getToken) getSessionToken = undefined; };
}

export async function pipelineFetch(url, options = {}) {
  const target = new URL(url, window.location.origin);
  if (target.origin !== window.location.origin) throw new Error('Invalid Studio API origin.');
  const token = await getSessionToken?.();
  if (!token) throw new Error('Sign in to continue.');
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return fetch(target, { ...options, headers, redirect: 'error' });
}
