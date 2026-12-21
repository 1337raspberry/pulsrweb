#!/usr/bin/env node
// Claude Code Stop hook: runs the full check (`node scripts/check.mjs`: the tests, then a
// build) before a session stops, and sends a failure back so that it is fixed rather than
// left behind.
//
// It does nothing when the work tree is as it was at the last green run (a turn that only
// talked), and gives up after MOST_TRIES failures in a row in one session, so that a test it
// cannot fix does not hold the session forever.
//
// Exit codes, as Claude Code reads them: 0 lets the session stop, 2 sends stderr back to it.

import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MOST_TRIES = 3;
const TAIL_LINES = 80;

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const input = (() => {
  try {
    return JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return {};
  }
})();

const git = (args) => spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

// What the work tree holds now: the status, the diff against HEAD, and the size and time
// of every untracked file (their contents are not in the diff).
function fingerprint() {
  const status = git(['status', '--porcelain=v1', '-uall']);
  if (status.status !== 0) return null;
  const hash = createHash('sha256').update(git(['rev-parse', 'HEAD']).stdout ?? '').update(status.stdout);
  hash.update(git(['diff', 'HEAD', '--no-color']).stdout ?? '');
  for (const line of status.stdout.split('\n')) {
    if (!line.startsWith('?? ')) continue;
    try {
      const { size, mtimeMs } = statSync(join(root, line.slice(3)));
      hash.update(`${line}:${size}:${mtimeMs}`);
    } catch {}
  }
  return hash.digest('hex');
}

// State is kept in this checkout's own git directory (each worktree has its own), never in a
// shared temporary folder. Without a git directory the hook does nothing.
const gitDir = git(['rev-parse', '--absolute-git-dir']);
if (gitDir.status !== 0 || !gitDir.stdout.trim()) process.exit(0);
const place = join(gitDir.stdout.trim(), 'pulsr-stop-check');
mkdirSync(place, { recursive: true });
const greenFile = join(place, 'green');
const triesFile = join(place, `tries-${String(input.session_id ?? 'none').replace(/[^\w-]/g, '')}`);
const read = (file) => {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
};
// Written whole or not at all: a new file of its own (`wx` refuses one that is already
// there), then renamed over the old.
const save = (file, text) => {
  const part = `${file}.${process.pid}.${randomBytes(4).toString('hex')}`;
  writeFileSync(part, text, { flag: 'wx' });
  renameSync(part, file);
};

const now = fingerprint();
if (now === null || now === read(greenFile)) process.exit(0);

const tries = Number(read(triesFile)) || 0;
if (input.stop_hook_active && tries >= MOST_TRIES) {
  save(triesFile, '0');
  process.exit(0);
}

const result = spawnSync(process.execPath, [join(root, 'scripts', 'check.mjs')], {
  cwd: root,
  encoding: 'utf8',
  env: { ...process.env, NO_COLOR: '1' },
  maxBuffer: 64 * 1024 * 1024,
});

if (result.status === 0) {
  save(greenFile, now);
  save(triesFile, '0');
  process.exit(0);
}

save(triesFile, String(tries + 1));
const tail = `${result.stdout ?? ''}${result.stderr ?? ''}`.trimEnd().split('\n').slice(-TAIL_LINES).join('\n');
process.stderr.write(
  `${tail}\n\nThe check fails (node scripts/check.mjs). Fix it before stopping. ` +
    "If a test is wrong or you can't reach something, don't work around it; say what's blocking you.\n",
);
console.log('Checks failed');
process.exit(2);
