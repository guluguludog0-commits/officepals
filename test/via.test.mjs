import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { toEvent } from '../src/hook.mjs';
import { apply, createState } from '../src/state.mjs';

// Where a Claude Code session runs (terminal, IDE, desktop app): the office stays
// quiet for apps that alert you themselves.
describe('where a session runs', () => {
  const before = process.env.CLAUDE_CODE_ENTRYPOINT;
  afterEach(() => {
    if (before === undefined) delete process.env.CLAUDE_CODE_ENTRYPOINT;
    else process.env.CLAUDE_CODE_ENTRYPOINT = before;
  });
  const raw = { session_id: 's', cwd: '/me/app', hook_event_name: 'SessionStart' };

  it("passes Claude Code's entrypoint on", () => {
    process.env.CLAUDE_CODE_ENTRYPOINT = 'claude-desktop';
    assert.equal(toEvent(raw).via, 'claude-desktop');
    process.env.CLAUDE_CODE_ENTRYPOINT = 'cli';
    assert.equal(toEvent(raw).via, 'cli');
  });

  it('leaves it out when unknown, odd, or for Codex', () => {
    delete process.env.CLAUDE_CODE_ENTRYPOINT;
    assert.equal(toEvent(raw).via, undefined);
    process.env.CLAUDE_CODE_ENTRYPOINT = 'not ok; rm -rf';
    assert.equal(toEvent(raw).via, undefined);
    process.env.CLAUDE_CODE_ENTRYPOINT = 'cli';
    assert.equal(toEvent({ ...raw, hook_event_name: 'SessionStart' }, 'codex').via, undefined);
  });

  it('is kept on the session', () => {
    const st = createState();
    apply(st, { session: 's', event: 'SessionStart', via: 'cli' }, 0);
    apply(st, { session: 's', event: 'UserPromptSubmit' }, 1);
    assert.equal(st.sessions.s.via, 'cli');
  });
});
