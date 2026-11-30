import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';

import { todoInProgress, toEvent } from '../src/hook.mjs';
import { apply, createState, setTitle } from '../src/state.mjs';
import { readTitle, transcriptAllowed } from '../src/title.mjs';

const ev = (event, extra = {}) => ({ provider: 'claude', session: 's1', event, project: 'app', ...extra });
const run = (events) => {
  const st = createState();
  for (const [t, e] of events) apply(st, e, t);
  return st;
};

describe('relay: task and title fields', () => {
  it('passes the transcript path and the to-do step in progress', () => {
    const e = toEvent({
      session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'TodoWrite', transcript_path: '/u/.claude/projects/p/s1.jsonl',
      tool_input: { todos: [{ content: 'Write tests', status: 'completed' }, { content: 'Add alerts', activeForm: 'Adding alerts', status: 'in_progress' }] },
    });
    assert.equal(e.transcript, '/u/.claude/projects/p/s1.jsonl');
    assert.equal(e.todo, 'Adding alerts');
  });

  it('reads task events and TaskUpdate inputs', () => {
    assert.deepEqual(
      toEvent({ session_id: 's1', hook_event_name: 'TaskCreated', task_id: 't1', task_subject: 'Implement login' }),
      { provider: 'claude', session: 's1', event: 'TaskCreated', taskId: 't1', taskSubject: 'Implement login' },
    );
    const u = toEvent({ session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'TaskUpdate', tool_input: { taskId: 't1', status: 'in_progress' } });
    assert.equal(u.taskId, 't1');
    assert.equal(u.taskStatus, 'in_progress');
  });

  it('finds no step without one in progress', () => {
    assert.equal(todoInProgress('TodoWrite', { todos: [{ content: 'x', status: 'pending' }] }), undefined);
    assert.equal(todoInProgress('Read', { todos: [] }), undefined);
  });
});

describe('state: tasks and turn time', () => {
  it('follows the TodoWrite step in progress', () => {
    const s = run([[1, ev('PreToolUse', { tool: 'TodoWrite', todo: 'Adding alerts' })]]).sessions.s1;
    assert.equal(s.task, 'Adding alerts');
  });

  it('follows Task tools: created, started, completed', () => {
    const st = run([
      [1, ev('TaskCreated', { taskId: 't1', taskSubject: 'Implement login' })],
      [2, ev('TaskCreated', { taskId: 't2', taskSubject: 'Write docs' })],
      [3, ev('PreToolUse', { tool: 'TaskUpdate', taskId: 't1', taskStatus: 'in_progress' })],
    ]);
    assert.equal(st.sessions.s1.task, 'Implement login');
    apply(st, ev('TaskCompleted', { taskId: 't1', taskSubject: 'Implement login' }), 4);
    assert.equal(st.sessions.s1.task, null);
  });

  it('times the turn from the prompt to Stop', () => {
    const s = run([[1000, ev('UserPromptSubmit')], [5000, ev('PreToolUse', { tool: 'Read' })], [91_000, ev('Stop')]]).sessions.s1;
    assert.equal(s.lastTurnMs, 90_000);
    assert.equal(s.phase, 'idle');
  });

  it('starts timing at the first sign of work when there was no prompt event', () => {
    const s = run([[2000, ev('PreToolUse', { tool: 'Read' })], [7000, ev('Stop')]]).sessions.s1;
    assert.equal(s.lastTurnMs, 5000);
  });

  it('sets a title once and reports changes', () => {
    const st = run([[1, ev('SessionStart')]]);
    assert.equal(setTitle(st, 's1', 'Fix login bug'), true);
    assert.equal(setTitle(st, 's1', 'Fix login bug'), false);
    assert.equal(st.sessions.s1.title, 'Fix login bug');
    assert.equal(setTitle(st, 'nope', 'x'), false);
  });
});

describe('title reader', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cozy-transcripts-'));
  process.env.COZY_AGENTS_TRANSCRIPTS = root;
  const file = path.join(root, 'proj', 's1.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true });

  it('prefers the user rename over the generated title, newest first', async () => {
    fs.writeFileSync(file, [
      JSON.stringify({ type: 'user', message: { content: 'secret prompt' } }),
      JSON.stringify({ type: 'ai-title', aiTitle: 'Old title' }),
      JSON.stringify({ type: 'ai-title', aiTitle: 'Fix the login bug' }),
      '{"type":"ai-title","aiTi', // a cut line
    ].join('\n'));
    assert.equal(await readTitle(file), 'Fix the login bug');
    fs.appendFileSync(file, '\n' + JSON.stringify({ type: 'custom-title', customTitle: '像素工人' }) + '\n');
    assert.equal(await readTitle(file), '像素工人');
  });

  it('only reads .jsonl files under the transcripts folder', async () => {
    assert.equal(transcriptAllowed(file), true);
    assert.equal(transcriptAllowed('/etc/passwd'), false);
    assert.equal(transcriptAllowed(path.join(root, '..', 'x.jsonl')), false);
    assert.equal(await readTitle('/etc/hosts'), null);
  });

  it('returns null for a missing file or one without titles', async () => {
    assert.equal(await readTitle(path.join(root, 'proj', 'missing.jsonl')), null);
    const plain = path.join(root, 'proj', 'plain.jsonl');
    fs.writeFileSync(plain, JSON.stringify({ type: 'user' }) + '\n');
    assert.equal(await readTitle(plain), null);
  });
});
