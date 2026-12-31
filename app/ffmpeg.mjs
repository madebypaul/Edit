// Finds ffmpeg, checks what it can do, and runs it.
import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';

// An error whose message is written for the person using the tool.
export class UserError extends Error {}

export function run(cmd, args, { cwd, onStdout, signal } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], signal });
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8').on('data', (d) => (onStdout ? onStdout(d) : (stdout += d)));
    child.stderr.setEncoding('utf8').on('data', (d) => { stderr += d; if (stderr.length > 4e6) stderr = stderr.slice(-2e6); });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

function candidates() {
  const exe = process.platform === 'win32' ? '.exe' : '';
  const dirs = ['/opt/homebrew/opt/ffmpeg-full/bin', '/usr/local/opt/ffmpeg-full/bin', '/opt/homebrew/bin', '/usr/local/bin'];
  if (process.env.LOCALAPPDATA) dirs.push(path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links'));
  const list = ['ffmpeg', ...dirs.map((d) => path.join(d, 'ffmpeg' + exe))];
  return process.env.EDIT_FFMPEG ? [process.env.EDIT_FFMPEG] : list;
}

async function inspect(bin) {
  try {
    const version = (await run(bin, ['-version'])).stdout;
    if (!version.startsWith('ffmpeg version')) return null;
    const probe = bin === 'ffmpeg' ? 'ffprobe' : path.join(path.dirname(bin), path.basename(bin).replace('ffmpeg', 'ffprobe'));
    if (!(await run(probe, ['-version'])).stdout.startsWith('ffprobe version')) return null;
    const filters = (await run(bin, ['-hide_banner', '-filters'])).stdout;
    const encoders = (await run(bin, ['-hide_banner', '-encoders'])).stdout;
    const has = (text, name) => new RegExp(`^\\s*\\S+\\s+${name}\\s`, 'm').test(text);
    const number = version.match(/^ffmpeg version n?(\d+)\./);
    return {
      bin, probe,
      version: version.split('\n')[0].split(' ')[2],
      major: number ? Number(number[1]) : 99, // unnumbered builds are recent development builds
      text: has(filters, 'drawtext'),
      video: has(encoders, 'libx264') && has(encoders, 'aac'),
      webp: has(encoders, 'libwebp'),
      hdr: has(filters, 'zscale') && has(filters, 'tonemap'),
    };
  } catch { return null; }
}

let cached = null;
export async function findFfmpeg() {
  if (cached) return cached;
  let best = null;
  const score = (t) => (t ? 1 + t.text * 4 + t.video * 4 + t.webp + t.hdr : 0);
  for (const bin of candidates()) {
    const tool = await inspect(bin);
    if (score(tool) > score(best)) best = tool;
    if (score(best) === 11) break;
  }
  // Only remember a complete one, so an install done while the page is open is noticed.
  if (score(best) === 11) cached = best;
  return best;
}

export async function needFfmpeg() {
  const tool = await findFfmpeg();
  if (!tool) throw new UserError('ffmpeg is not installed on this computer. It does the actual editing, so it has to be installed first.');
  return tool;
}

export function installHint() {
  return {
    darwin: 'brew install ffmpeg-full',
    win32: 'winget install --id Gyan.FFmpeg -e',
    linux: 'sudo apt install ffmpeg',
  }[os.platform()] ?? 'See https://ffmpeg.org/download.html';
}
