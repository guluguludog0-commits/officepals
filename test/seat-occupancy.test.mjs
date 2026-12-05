import assert from 'node:assert/strict';
import { test } from 'node:test';
import { occupiesSpot } from '../web/seat-occupancy.js';

const point = (x, z) => ({ x, z, distanceTo(p) { return Math.hypot(x - p.x, z - p.z); } });
const sofa = point(6.55, -0.45);
const desk = point(0, 1);
const board = point(-6.45, -1.35);

test('a sofa assigned as a home stays reserved while its owner works elsewhere', () => {
  const owner = { side: 0, home: sofa, pos: board, claim: board };
  assert.equal(occupiesSpot([owner], sofa, 0), true);
  assert.equal(occupiesSpot([owner], sofa, 1), false);
  assert.equal(occupiesSpot([owner], sofa, 0, owner), false);
});

test('a visitor reserves the sofa before arrival and until they physically leave', () => {
  const visitor = { side: 0, home: desk, pos: desk, claim: sofa };
  assert.equal(occupiesSpot([visitor], sofa, 0), true);
  Object.assign(visitor, { path: [point(6.55, -0.45)], claim: board });
  assert.equal(occupiesSpot([visitor], sofa, 0), true);
  Object.assign(visitor, { path: [board], pos: sofa });
  assert.equal(occupiesSpot([visitor], sofa, 0), true);
  visitor.pos = board;
  assert.equal(occupiesSpot([visitor], sofa, 0), false);
});

test('a departing coworker releases the sofa once clear of it', () => {
  const owner = { side: 0, home: sofa, pos: sofa, exiting: true, path: [desk] };
  assert.equal(occupiesSpot([owner], sofa, 0), true);
  owner.pos = desk;
  assert.equal(occupiesSpot([owner], sofa, 0), false);
});
