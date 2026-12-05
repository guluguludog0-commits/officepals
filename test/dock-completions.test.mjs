import assert from 'node:assert/strict';
import { it } from 'node:test';
import { DockCompletions } from '../web/dock-completions.js';

it('acknowledges the clicked completion without a window title, one at a time', () => {
  const pending = new DockCompletions();
  pending.add('a', 'Terminal');
  pending.add('b', 'Terminal');
  pending.add('c', 'Codex');
  const id = pending.targets().get('Terminal');
  assert.ok(pending.acknowledge(id));
  assert.equal(pending.acknowledge(id), false);
  assert.deepEqual([...pending.keys()], ['b', 'c']);
  pending.acknowledge(pending.targets().get('Terminal'));
  pending.acknowledge(pending.targets().get('Codex'));
  assert.equal(pending.targets().size, 0);
});

it('a late or repeated activation callback cannot consume a newer completion', () => {
  const pending = new DockCompletions();
  pending.add('a', 'Terminal');
  const clicked = pending.targets().get('Terminal');
  pending.add('a', 'Terminal');
  assert.equal(pending.acknowledge(clicked), false);
  assert.ok(pending.has('a'));
});
