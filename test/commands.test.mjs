import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { commandKind, toEvent } from '../src/hook.mjs';
import { apply, createState } from '../src/state.mjs';

describe('shell command kinds', () => {
  const cases = {
    test: ['npm test', 'cd app && npm run test:unit', 'npx vitest run', 'node --test test/', 'python3 -m pytest -q',
      'go test ./...', 'FOO=1 npm test', 'npm run lint', 'cargo test', 'npm run build && npm test'],
    git: ['git commit -m "x"', 'git status && git diff', 'gh pr create --fill'],
    install: ['npm install three', 'npm ci', 'yarn', 'pnpm add -D vite', 'pip install -r requirements.txt', 'brew install jq', 'go mod tidy'],
    build: ['npm run build', 'cargo build --release', 'tsc -p .', 'make', 'xcodebuild -scheme App'],
    look: ['ls -la', 'cat a.txt | grep b', 'sed -n 1,20p x.js', 'find . -name "*.ts"', 'git log | head'.replace('git log | ', '')],
  };
  for (const [kind, list] of Object.entries(cases)) {
    it(`knows ${kind}`, () => {
      for (const c of list) assert.equal(commandKind(c), kind, c);
    });
  }

  it('leaves everything else alone (the terminal)', () => {
    for (const c of ['npm run dev', 'rm -rf dist', 'curl https://example.com', "sed -i '' s/a/b/ x", 'echo hi', '', undefined]) {
      assert.equal(commandKind(c), undefined, String(c));
    }
  });

  it('sends only the kind, never the command', () => {
    const e = toEvent({ session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'npm test -- --token=SECRET', description: 'Run tests' } });
    assert.equal(e.cmd, 'test');
    assert.ok(!JSON.stringify(e).includes('SECRET'));
  });

  it('remembers the kind while the command runs', () => {
    const st = createState();
    apply(st, { session: 's', event: 'PreToolUse', tool: 'Bash', cmd: 'git' }, 1);
    assert.equal(st.sessions.s.cmd, 'git');
    apply(st, { session: 's', event: 'PostToolUse', tool: 'Bash', cmd: 'git' }, 2);
    assert.equal(st.sessions.s.cmd, null);
  });
});
