import fs from 'node:fs';
import path from 'node:path';

// Remotion ships ffmpeg and ffprobe for each platform, so a system install should not be needed.
// Verified on Windows; on Linux and macOS check once on the server before relying on it.
const compositors = [
  'compositor-win32-x64-msvc',
  'compositor-linux-x64-gnu',
  'compositor-linux-arm64-gnu',
  'compositor-linux-x64-musl',
  'compositor-linux-arm64-musl',
  'compositor-darwin-x64',
  'compositor-darwin-arm64',
];

/** The bundled `ffmpeg` or `ffprobe` for this machine, or the bare name to use one on PATH. */
export function remotionBinary(name: 'ffmpeg' | 'ffprobe'): string {
  const file = process.platform === 'win32' ? `${name}.exe` : name;
  for (const dir of compositors) {
    const candidate = path.resolve('node_modules/@remotion', dir, file);
    if (!fs.existsSync(candidate)) continue;
    // npm can unpack the binary without its execute bit (Remotion fixes this the same way before each call).
    if (process.platform !== 'win32') {
      try { fs.accessSync(candidate, fs.constants.X_OK); } catch { fs.chmodSync(candidate, 0o755); }
    }
    return candidate;
  }
  return name;
}

/**
 * Environment for running a binary from `remotionBinary`. The bundled builds load their own libraries from the
 * same folder, so that folder goes on the library path (Windows finds them next to the .exe by itself).
 */
export function binaryEnv(binary: string): NodeJS.ProcessEnv {
  if (process.platform === 'win32' || !path.isAbsolute(binary)) return process.env;
  const dir = path.dirname(binary);
  const key = process.platform === 'darwin' ? 'DYLD_LIBRARY_PATH' : 'LD_LIBRARY_PATH';
  return { ...process.env, [key]: [dir, process.env[key]].filter(Boolean).join(path.delimiter) };
}
