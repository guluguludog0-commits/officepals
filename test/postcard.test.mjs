import assert from 'node:assert/strict';
import { test } from 'node:test';
import { postcardStatus } from '../web/postcard.js';

test('postcard status uses only known activity labels even for unknown tool text', () => {
  const privateText = '/private/project/build --token=example';
  const actor = { name: privateText, status: privateText, activity: privateText };
  assert.equal(postcardStatus(actor, true), '工作中');
  assert.equal(postcardStatus({ ...actor, activity: 'read' }, false), 'Reading');
  assert.equal(postcardStatus({ ...actor, idling: true }, true), '休息中');
});

test('a pending decision takes precedence over idle or work without exposing its detail', () => {
  const actor = { idling: true, activity: 'type', wait: { kind: 'permission', detail: '/private/repo' } };
  assert.equal(postcardStatus(actor, true), '等你批准');
  actor.wait.kind = 'question';
  assert.equal(postcardStatus(actor, false), 'Question');
});
