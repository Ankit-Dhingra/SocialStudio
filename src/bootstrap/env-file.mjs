// Which settings file this machine uses: env.dev when it exists (local development), otherwise .env.
// Production reads only real environment variables or .env, and env.live is never loaded: it is a private copy of the hosted values.
import fs from 'node:fs';
import path from 'node:path';

export function envFile(root = process.cwd()) {
  const dev = path.join(root, 'env.dev');
  return process.env.NODE_ENV !== 'production' && fs.existsSync(dev) ? dev : path.join(root, '.env');
}
