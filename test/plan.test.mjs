import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { planOf, toEvent } from '../src/hook.mjs';
import { apply, createState } from '../src/state.mjs';

const ev = (extra) => ({ provider: 'claude', session: 's', event: 'PreToolUse', ...extra });
const run = (events) => {
  const st = createState();
  events.forEach((e, i) => apply(st, e, i + 1));
  return st.sessions.s;
};
const items = (...statuses) => statuses.map((s, i) => ({ t: `step ${i + 1}`, s }));

describe('to-do lists: relay', () => {
  it('reads the Claude app task list: whole lists and changes', () => {
    assert.deepEqual(planOf('mcp__ccd_turn__update_plan', { items: [{ content: 'Write tests', status: 'in_progress' }, { content: 'Ship', status: 'pending' }] }),
      { plan: [{ t: 'Write tests', s: 'in_progress' }, { t: 'Ship', s: 'pending' }] });
    assert.deepEqual(planOf('mcp__ccd_turn__update_plan', { advance: true }), { planStep: { advance: true } });
    assert.deepEqual(planOf('mcp__ccd_turn__update_plan', { done: [2, 'x'], start: 4 }), { planStep: { done: [2], start: 4 } });
    assert.deepEqual(planOf('mcp__ccd_turn__wrap_up', { recap: 'done' }), { planStep: { finish: true } });
  });

  it('reads TodoWrite and clips long steps', () => {
    const p = planOf('TodoWrite', { todos: [{ content: 'x'.repeat(100), status: 'weird' }] }).plan;
    assert.equal(p[0].t.length, 40);
    assert.equal(p[0].s, 'pending');
  });

  it('forwards the list only when it changes (PreToolUse)', () => {
    const raw = { session_id: 's', tool_name: 'mcp__ccd_turn__update_plan', tool_input: { advance: true } };
    assert.deepEqual(toEvent({ ...raw, hook_event_name: 'PreToolUse' }).planStep, { advance: true });
    assert.equal(toEvent({ ...raw, hook_event_name: 'PostToolUse' }).planStep, undefined);
  });
});

describe('to-do lists: state', () => {
  it('follows a list being ticked off, and shows the step in progress', () => {
    const s = run([
      ev({ plan: items('in_progress', 'pending', 'pending') }),
      ev({ planStep: { advance: true } }),
    ]);
    assert.deepEqual(s.steps, ['completed', 'in_progress', 'pending']);
    assert.equal(s.task, 'step 2');
  });

  it('marks steps done and starts another', () => {
    const s = run([ev({ plan: items('completed', 'in_progress', 'pending', 'pending') }), ev({ planStep: { done: [2], start: 4 } })]);
    assert.deepEqual(s.steps, ['completed', 'completed', 'pending', 'in_progress']);
  });

  it('ticks everything off at the wrap-up, and clears it at the next request', () => {
    const s = run([ev({ plan: items('in_progress', 'pending') }), ev({ planStep: { finish: true } })]);
    assert.deepEqual(s.steps, ['completed', 'completed']);
    assert.equal(s.task, null);
    const st = createState();
    apply(st, ev({ plan: items('in_progress') }), 1);
    apply(st, ev({ planStep: { finish: true } }), 2);
    apply(st, { session: 's', event: 'UserPromptSubmit' }, 3);
    assert.deepEqual(st.sessions.s.steps, []);
  });

  it('keeps an unfinished list across requests', () => {
    const st = createState();
    apply(st, ev({ plan: items('completed', 'in_progress') }), 1);
    apply(st, { session: 's', event: 'UserPromptSubmit' }, 2);
    assert.deepEqual(st.sessions.s.steps, ['completed', 'in_progress']);
  });

  it('builds the board from the task tools too', () => {
    const s = run([
      { session: 's', event: 'TaskCreated', taskId: '1', taskSubject: 'A' },
      { session: 's', event: 'TaskCreated', taskId: '2', taskSubject: 'B' },
      ev({ tool: 'TaskUpdate', taskId: '1', taskStatus: 'in_progress' }),
      { session: 's', event: 'TaskCompleted', taskId: '1', taskSubject: 'A' },
    ]);
    assert.deepEqual(s.steps, ['completed', 'pending']);
  });
});
