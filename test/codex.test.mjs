import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';

import { patchFiles, toEvent } from '../src/hook.mjs';
import { areHooksInstalled, CODEX_EVENTS, installHooks, launcherFor, uninstallHooks } from '../src/install.mjs';
import { readCodexTitle } from '../src/title.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cozy-codex-'));
const codex = (extra) => toEvent({ session_id: 'c1', cwd: '/me/app', hook_event_name: 'PreToolUse', ...extra }, 'codex');

describe('Codex events', () => {
  it('turns a patch into an edit of its first file', () => {
    const patch = '*** Begin Patch\n*** Update File: src/app.ts\n@@\n-a\n+b\n*** Add File: src/new.ts\n+x\n*** End Patch';
    assert.deepEqual(patchFiles(patch).map((f) => f.path), ['src/app.ts', 'src/new.ts']);
    const e = codex({ tool_name: 'apply_patch', tool_input: { command: patch } });
    assert.equal(e.provider, 'codex');
    assert.equal(e.tool, 'Edit');
    assert.equal(e.label, 'app.ts +1');
    assert.ok(!JSON.stringify(e).includes('+b'), 'never the patch itself');
    assert.equal(codex({ tool_name: 'apply_patch', tool_input: { command: '*** Add File: a.md\n+hi' } }).tool, 'Write');
  });

  it('reads shell commands, also as ["bash", "-lc", …], by kind only', () => {
    const e = codex({ tool_name: 'Bash', tool_input: { command: ['bash', '-lc', 'npm test -- --token=SECRET'] } });
    assert.equal(e.cmd, 'test');
    assert.ok(!JSON.stringify(e).includes('SECRET'));
    assert.deepEqual(codex({ hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'rm -rf build' } }).risk, { level: 'high', why: 'delete' });
  });

  it("puts Codex's plan on the whiteboard", () => {
    const e = codex({ tool_name: 'update_plan', tool_input: { plan: [{ step: 'Read', status: 'completed' }, { step: 'Fix', status: 'in_progress' }] } });
    assert.equal(e.tool, 'TodoWrite');
    assert.equal(e.todo, 'Fix');
    assert.deepEqual(e.plan, [{ t: 'Read', s: 'completed' }, { t: 'Fix', s: 'in_progress' }]);
  });

  it('sends no log path (its format is not stable)', () => {
    assert.equal(codex({ transcript_path: '/me/.codex/sessions/x.jsonl', tool_name: 'Bash', tool_input: { command: 'ls' } }).transcript, undefined);
  });
});

describe('Codex hooks: install', () => {
  it("adds Codex's events to hooks.json, keeps the user's, and leaves Claude's entries alone", () => {
    const dir = tmp();
    const file = path.join(dir, 'hooks.json');
    const script = path.join(dir, 'hooks', 'relay.mjs');
    const mine = { type: 'command', command: 'python3 greet.py', timeout: 20 };
    fs.writeFileSync(file, JSON.stringify({ hooks: { SessionStart: [{ matcher: 'startup|resume', hooks: [mine] }] } }));
    assert.equal(installHooks({ provider: 'codex', file, script }).added, CODEX_EVENTS.length);
    const data = JSON.parse(fs.readFileSync(file, 'utf-8'));
    assert.deepEqual(Object.keys(data.hooks).sort(), [...CODEX_EVENTS].sort());
    assert.equal(data.hooks.SessionStart[1].hooks[0].command, `"${launcherFor(script)}" codex`);
    assert.equal(areHooksInstalled(file, script, 'codex'), true);
    assert.equal(areHooksInstalled(file, script, 'claude'), false, 'a Codex entry is not a Claude one');
    assert.equal(uninstallHooks({ provider: 'claude', file, script }).removed, 0);
    assert.equal(uninstallHooks({ provider: 'codex', file, script }).removed, CODEX_EVENTS.length);
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf-8')), { hooks: { SessionStart: [{ matcher: 'startup|resume', hooks: [mine] }] } });
  });
});

describe('Codex titles', () => {
  it('reads the newest thread name for a session from the index', async () => {
    const file = path.join(tmp(), 'session_index.jsonl');
    fs.writeFileSync(file, [
      JSON.stringify({ id: 'c1', thread_name: 'Old name', updated_at: '1' }),
      JSON.stringify({ id: 'c2', thread_name: 'Other', updated_at: '2' }),
      JSON.stringify({ id: 'c1', thread_name: 'Fix the  login bug', updated_at: '3' }),
    ].join('\n') + '\n');
    assert.equal(await readCodexTitle('c1', file), 'Fix the login bug');
    assert.equal(await readCodexTitle('nope', file), null);
    assert.equal(await readCodexTitle('c1', path.join(tmp(), 'missing.jsonl')), null);
  });
});
