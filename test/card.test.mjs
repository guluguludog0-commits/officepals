import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { apply, createState } from '../src/state.mjs';

const ev = (event, extra = {}) => ({ session: 's', event, ...extra });

describe('state: what the coworker card shows', () => {
  it('counts tool calls this turn (shell commands by kind) and starts over each request', () => {
    const st = createState();
    apply(st, ev('UserPromptSubmit'), 1);
    apply(st, ev('PreToolUse', { tool: 'Read' }), 2);
    apply(st, ev('PreToolUse', { tool: 'Read' }), 3);
    apply(st, ev('PreToolUse', { tool: 'Bash', cmd: 'test' }), 4);
    apply(st, ev('PreToolUse', { tool: 'Bash' }), 5);
    assert.deepEqual(st.sessions.s.turnTools, { Read: 2, 'Bash:test': 1, Bash: 1 });
    apply(st, ev('UserPromptSubmit'), 6);
    assert.deepEqual(st.sessions.s.turnTools, {});
  });

  it('tallies how often and how long it waited on you', () => {
    const st = createState();
    apply(st, ev('PermissionRequest', { tool: 'Bash' }), 1000);
    apply(st, ev('PostToolUse', { tool: 'Bash', executionMs: 0 }), 31_000);           // approved after 30 s
    apply(st, ev('PreToolUse', { tool: 'AskUserQuestion' }), 40_000);
    apply(st, ev('UserPromptSubmit'), 50_000);                        // you typed instead: still a wait
    assert.deepEqual(st.sessions.s.waits, { count: 2, ms: 40_000 });
  });

  it("counts a helper's waits for its session", () => {
    const st = createState();
    apply(st, ev('PermissionRequest', { agent: 'h1', tool: 'Bash' }), 0);
    apply(st, ev('PreToolUse', { agent: 'h1', tool: 'Read' }), 5000);
    assert.deepEqual(st.sessions.s.waits, { count: 1, ms: 0 });
  });
});
