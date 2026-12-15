// Loaded first by every process (API and render worker): environment, temp folder and Remotion's ffmpeg on PATH.
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { envFile } from './env-file.mjs';

dotenv.config({ path: envFile(), quiet: true });

// Temporary files go to disk (media/tmp), not to a RAM-backed /tmp in containers.
const diskTmpDir = path.resolve('media/tmp');
fs.mkdirSync(diskTmpDir, { recursive: true });
process.env.TMPDIR = diskTmpDir;
process.env.TEMP = diskTmpDir;
process.env.TMP = diskTmpDir;

// Remotion ships ffmpeg and ffprobe with its compositor package for each platform.
for (const name of ['win32-x64-msvc', 'linux-x64-gnu', 'linux-arm64-gnu', 'darwin-x64', 'darwin-arm64']) {
  const binDir = path.resolve(`node_modules/@remotion/compositor-${name}`);
  if (fs.existsSync(binDir) && !process.env.PATH?.includes(binDir)) {
    process.env.PATH = `${binDir}${path.delimiter}${process.env.PATH}`;
  }
}
