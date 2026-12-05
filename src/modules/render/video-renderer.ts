// Shared render helpers for the scene-kit renderer (src/modules/kit/session-kit.ts).
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import type { VideoTimeline } from '../video/timeline.js';

export interface RenderResult {
  outputFilePath: string;
  fileSizeBytes: number;
  durationSec: number;
  totalFrames: number;
  sha256: string;
  renderTimeMs: number;
}

function getChromeExecutable(): string | undefined {
  const envPath = process.env.CHROME_EXECUTABLE;
  if (envPath && fs.existsSync(envPath)) {
    return envPath;
  }
  return undefined;
}

function findFfprobe(): string {
  const candidates = [
    path.resolve('node_modules/@remotion/compositor-win32-x64-msvc/ffprobe.exe'),
    path.resolve('node_modules/@remotion/compositor-linux-x64-gnu/ffprobe'),
    path.resolve('node_modules/@remotion/compositor-darwin-x64/ffprobe'),
    path.resolve('node_modules/@remotion/compositor-darwin-arm64/ffprobe'),
    'ffprobe',
  ];
  for (const c of candidates) {
    if (c === 'ffprobe' || fs.existsSync(c)) {
      return c;
    }
  }
  return 'ffprobe';
}

export function getRenderingConfig() {
  const numCpus = os.cpus()?.length || 4;

  // Concurrency: Use env if provided. On Windows, cap at 2-3 to avoid GPU/DirectX memory crashes under ANGLE.
  const envConcurrency = process.env.REMOTION_CONCURRENCY ? Number(process.env.REMOTION_CONCURRENCY) : undefined;
  const defaultConcurrency = os.platform() === 'win32' ? 2 : Math.max(2, Math.min(6, Math.floor(numCpus * 0.5)));
  const concurrency = envConcurrency && !Number.isNaN(envConcurrency) && envConcurrency > 0
    ? envConcurrency
    : defaultConcurrency;

  // FFmpeg threads for video stitcher
  const ffmpegThreads = Math.max(2, Math.min(8, Math.floor(numCpus * 0.5)));

  // OpenGL backend: 'angle' hardware acceleration on Windows, 'swangle' for headless Linux
  const gl = (process.env.REMOTION_GL as any) || (os.platform() === 'win32' ? 'angle' : 'swangle');

  const browserExecutable = getChromeExecutable();

  return { concurrency, ffmpegThreads, gl, browserExecutable };
}

export function stageRunAudio(location: string, timeline: VideoTimeline) {
  // A development bundle snapshots public/. Later jobs introduce new run-specific assets.
  for (const {audioSrc} of timeline.segments) {
    if (!/^audio\/runs\/[\w./-]+$/.test(audioSrc) || audioSrc.split('/').includes('..')) continue;
    const target = path.join(location, 'public', audioSrc);
    fs.mkdirSync(path.dirname(target), {recursive:true});
    fs.copyFileSync(path.resolve('remotion/public', audioSrc), target);
  }
}

export function inspectReelOutput(outputFilePath: string, scale = 1): RenderResult {
  if (!fs.existsSync(outputFilePath)) {
    throw new Error(`Render failed: Output file was not created at ${outputFilePath}`);
  }

  const ffprobeBin = findFfprobe();
  const probe = JSON.parse(execFileSync(ffprobeBin, ['-v', 'error', '-show_entries',
    'format=duration:stream=codec_type,codec_name,width,height,duration,nb_frames', '-of', 'json', outputFilePath], {encoding: 'utf8'}));
  const video = probe.streams.find((stream: {codec_type: string}) => stream.codec_type === 'video');
  const audio = probe.streams.find((stream: {codec_type: string}) => stream.codec_type === 'audio');
  if (video?.width !== 1080 * scale || video?.height !== 1920 * scale || video.codec_name !== 'h264' || audio?.codec_name !== 'aac') {
    throw new Error(`Render must contain ${1080 * scale}x${1920 * scale} H.264 video and AAC audio.`);
  }
  const stats = fs.statSync(outputFilePath);
  const fileBuffer = fs.readFileSync(outputFilePath);
  const hash = crypto.createHash('sha256').update(fileBuffer).digest('hex');

  return {
    outputFilePath,
    fileSizeBytes: stats.size,
    durationSec: Number(video.duration || probe.format.duration),
    totalFrames: Number(video.nb_frames) || 0,
    sha256: hash,
    renderTimeMs: 0,
  };
}
