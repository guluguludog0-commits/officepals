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

  it('passes on the Mac app it runs in, when it looks like a bundle id', () => {
    const was = process.env.__CFBundleIdentifier;
    try {
      process.env.__CFBundleIdentifier = 'com.apple.Terminal';
      assert.equal(toEvent(raw).app, 'com.apple.Terminal');
      assert.equal(toEvent(raw, 'codex').app, 'com.apple.Terminal');
      process.env.__CFBundleIdentifier = 'x; rm -rf /';
      assert.equal(toEvent(raw).app, undefined);
      delete process.env.__CFBundleIdentifier;
      assert.equal(toEvent(raw).app, undefined);
    } finally {
      if (was === undefined) delete process.env.__CFBundleIdentifier;
      else process.env.__CFBundleIdentifier = was;
    }
  });

  it('keeps the app on the session', () => {
    const st = createState();
    apply(st, { session: 's', event: 'SessionStart', app: 'com.openai.codex' }, 0);
    apply(st, { session: 's', event: 'Stop' }, 1);
    assert.equal(st.sessions.s.app, 'com.openai.codex');
  });

  it('is kept on the session', () => {
    const st = createState();
    apply(st, { session: 's', event: 'SessionStart', via: 'cli' }, 0);
    apply(st, { session: 's', event: 'UserPromptSubmit' }, 1);
    assert.equal(st.sessions.s.via, 'cli');
  });
});
