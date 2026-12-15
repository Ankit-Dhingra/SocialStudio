// npm run all: starts everything for local development in one terminal, Ctrl+C stops it all.
// MongoDB (one-node replica set rs0, needed for credit transactions) → API, studio and admin together.
// A MongoDB that is already running is reused and left running; one started here is shut down cleanly on exit.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { envFile } from './src/bootstrap/env-file.mjs';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: envFile(rootDir), quiet: true });

const colors = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  magenta: '\x1b[35m',
  red: '\x1b[31m',
};

const mongoExe = path.join(rootDir, 'backups', 'saas-tooling', 'mongod.exe');
const mongoDbPath = path.join(rootDir, 'backups', 'saas-tooling', 'mongodb-data');
const mongoLogPath = path.join(rootDir, 'backups', 'saas-tooling', 'mongodb.log');
const mongoPort = parseMongoPort(process.env.MONGODB_URI) ?? 27029;
const apiPort = Number(process.env.PORT || process.env.API_PORT || 4000);
const frontendUrl = process.env.FRONTEND_URL || 'http://127.0.0.1:5173';
const webPort = Number(new URL(frontendUrl).port || 5173);
const adminPort = Number(process.env.ADMIN_DEV_PORT || 5180);

const children = [];
let mongod = null; // set only when this script started MongoDB
let shuttingDown = false;

function parseMongoPort(uri) {
  if (!uri) return null;
  const match = uri.match(/mongodb:\/\/(?:127\.0\.0\.1|localhost):(\d+)/i);
  return match ? Number(match[1]) : null;
}

function log(label, color, message) {
  process.stdout.write(`${color}[${label}]${colors.reset} ${message}\n`);
}

function pipePrefixed(stream, label, color, target = process.stdout) {
  let buffer = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.length > 0) {
        target.write(`${color}[${label}]${colors.reset} ${line}\n`);
      }
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      target.write(`${color}[${label}]${colors.reset} ${buffer}\n`);
      buffer = '';
    }
  });
}

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host });
    const done = (result) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(400);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

async function waitForPort(port, label, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (shuttingDown) return false;
    if (await isPortOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`${label} did not start listening on port ${port} within ${timeoutMs / 1000}s`);
}

function killTree(child) {
  return new Promise((resolve) => {
    if (!child?.pid || child.exitCode !== null) {
      resolve();
      return;
    }
    if (process.platform === 'win32') {
      const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      killer.once('exit', () => resolve());
      killer.once('error', () => resolve());
    } else {
      child.once('exit', () => resolve());
      child.kill('SIGTERM');
    }
  });
}

/** Asks MongoDB to shut down cleanly (a forced kill makes it recover its journal on the next start). */
async function stopMongo() {
  if (!mongod || mongod.exitCode !== null) return;
  const exited = new Promise((resolve) => mongod.once('exit', resolve));
  try {
    const client = new mongoose.mongo.MongoClient(`mongodb://127.0.0.1:${mongoPort}/admin`, { directConnection: true, serverSelectionTimeoutMS: 3000 });
    await client.connect();
    // force only skips waiting for secondaries (there are none); the shutdown itself is clean.
    await client.db('admin').command({ shutdown: 1, force: true }).catch(() => {}); // the connection drops as it stops
    await client.close().catch(() => {});
  } catch { /* not reachable: fall through to the kill below */ }
  const done = await Promise.race([exited.then(() => true), new Promise((r) => setTimeout(() => r(false), 15000))]);
  if (!done) await killTree(mongod);
}

async function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  log('run-all', colors.dim, 'Stopping all services...');
  await Promise.all(children.filter((c) => c !== mongod).map((c) => killTree(c)));
  await stopMongo();
  process.exit(exitCode);
}

function registerChild(child, label, color) {
  children.push(child);
  if (child.stdout) pipePrefixed(child.stdout, label, color, process.stdout);
  if (child.stderr) pipePrefixed(child.stderr, label, color, process.stderr);
  child.once('exit', (code, signal) => {
    if (shuttingDown) return;
    log('run-all', colors.red, `${label} exited unexpectedly (code=${code ?? 'null'}, signal=${signal ?? 'none'}).`);
    void shutdown(1);
  });
  return child;
}

function spawnNpm(label, color, scriptName) {
  const cmd = process.platform === 'win32' ? 'cmd.exe' : 'npm';
  const args = process.platform === 'win32'
    ? ['/d', '/s', '/c', 'npm', 'run', scriptName]
    : ['run', scriptName];
  const child = spawn(cmd, args, {
    cwd: rootDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  return registerChild(child, label, color);
}

async function ensureMongo() {
  if (await isPortOpen(mongoPort)) {
    await ensureReplicaPrimary();
    log('mongo', colors.green, `Already running (rs0 primary) on port ${mongoPort}; reusing existing instance.`);
    return;
  }

  if (!fs.existsSync(mongoExe)) {
    throw new Error(`MongoDB binary not found at ${mongoExe}`);
  }
  if (!fs.existsSync(mongoDbPath)) {
    throw new Error(`MongoDB replica data directory not found at ${mongoDbPath}`);
  }

  log('mongo', colors.green, `Starting mongod (rs0) on port ${mongoPort}; its log goes to backups/saas-tooling/mongodb.log...`);
  // The log goes to a file: mongod writes a lot, and an unread stdout pipe would eventually fill up and freeze it.
  mongod = spawn(
    mongoExe,
    ['--dbpath', mongoDbPath, '--port', String(mongoPort), '--bind_ip', '127.0.0.1', '--replSet', 'rs0', '--logpath', mongoLogPath, '--logappend'],
    { cwd: rootDir, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true },
  );
  registerChild(mongod, 'mongo', colors.green);

  await waitForPort(mongoPort, 'MongoDB', 20000);
  await ensureReplicaPrimary();
  log('mongo', colors.green, `Ready (rs0 primary) on port ${mongoPort}.`);
}

async function ensureReplicaPrimary() {
  const uri = `mongodb://127.0.0.1:${mongoPort}/admin`;
  const connectClient = async () => {
    const c = new mongoose.mongo.MongoClient(uri, {
      directConnection: true,
      serverSelectionTimeoutMS: 5000,
    });
    await c.connect();
    return c;
  };

  let client = await connectClient();
  try {
    let info = await client.db('admin').command({ hello: 1 });
    if (info.isWritablePrimary) return;

    if (!info.setName) {
      log('mongo', colors.green, 'Initializing replica set rs0...');
      try {
        await client.db('admin').command({
          replSetInitiate: {
            _id: 'rs0',
            members: [{ _id: 0, host: `127.0.0.1:${mongoPort}` }],
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient = err?.code === 23 || /closed|ECONNRESET|socket/i.test(msg);
        if (!isTransient) throw err;
      }
    }

    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      try {
        info = await client.db('admin').command({ hello: 1 });
        if (info.isWritablePrimary) return;
      } catch {
        // mongod closes existing connections during replica set transition; reconnect.
        await client.close().catch(() => {});
        client = await connectClient();
      }
      await new Promise((r) => setTimeout(r, 300));
    }
    throw new Error('MongoDB replica set rs0 did not become primary within 20s.');
  } finally {
    await client.close().catch(() => {});
  }
}

async function assertAppPortsFree() {
  const checks = [
    { port: apiPort, name: 'API' },
    { port: webPort, name: 'Dashboard' },
    { port: adminPort, name: 'Admin' },
  ];
  const busy = [];
  for (const item of checks) {
    if (await isPortOpen(item.port)) {
      busy.push(`${item.name} (port ${item.port})`);
    }
  }
  if (busy.length > 0) {
    throw new Error(
      `Already in use: ${busy.join(', ')}. Stop the existing server(s) first, then run "npm run all" again.`,
    );
  }
}

async function main() {
  process.on('SIGINT', () => { void shutdown(0); });
  process.on('SIGTERM', () => { void shutdown(0); });

  await assertAppPortsFree();
  await ensureMongo();

  // The studio and admin dev servers only forward /api calls, so they can start alongside the API.
  log('run-all', colors.dim, `Starting API (port ${apiPort}), studio (port ${webPort}) and admin (port ${adminPort})...`);
  spawnNpm('api', colors.cyan, 'api');
  spawnNpm('web', colors.yellow, 'dev:dashboard');
  spawnNpm('admin', colors.magenta, 'dev:admin');

  await Promise.all([
    waitForPort(apiPort, 'API', 60000),
    waitForPort(webPort, 'Dashboard', 30000),
    waitForPort(adminPort, 'Admin', 30000),
  ]);

  if (!shuttingDown) {
    console.log('');
    log('run-all', colors.green, 'All services are running:');
    log('run-all', colors.green, `  Studio & Landing : ${frontendUrl}`);
    log('run-all', colors.green, `  Admin Panel      : ${frontendUrl.replace(/\/$/, '')}/admin`);
    log('run-all', colors.green, `  API Server       : http://127.0.0.1:${apiPort}`);
    log('run-all', colors.dim, 'Press Ctrl+C to stop all services.');
    console.log('');
  }
}

main().catch((err) => {
  log('run-all', colors.red, err instanceof Error ? err.message : String(err));
  void shutdown(1);
});
