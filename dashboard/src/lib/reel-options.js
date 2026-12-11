import { pipelineFetch } from './pipeline-api.js';

// Genres (with example topics) and looks (with preview colours) for the preference pickers; loaded once.
let cachedOptions;
export async function loadReelOptions() {
  if (cachedOptions) return cachedOptions;
  const res = await pipelineFetch('/api/pipeline/reel-options');
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not load genres and looks.');
  cachedOptions = data;
  return data;
}
