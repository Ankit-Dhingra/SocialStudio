// A plan picked on the landing page before sign-in, kept until the studio opens (sign-up can leave the tab for a moment).
const KEY = 'socialstudio_pending_plan';
const MAX_AGE_MS = 60 * 60 * 1000;

export function rememberPendingPlan(planId) {
  try { localStorage.setItem(KEY, JSON.stringify({ planId, at: Date.now() })); } catch { /* private mode: the user picks again */ }
}

/** Returns the remembered plan id (or null) and forgets it. */
export function takePendingPlan() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    localStorage.removeItem(KEY);
    return saved?.planId && Date.now() - saved.at < MAX_AGE_MS ? saved.planId : null;
  } catch { return null; }
}

/** The remembered plan without forgetting it (for the sign-up page's heading). */
export function peekPendingPlan() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null')?.planId ?? null; } catch { return null; }
}
