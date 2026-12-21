import test from 'node:test';
import assert from 'node:assert/strict';
import { hasBlockers, inspectSafety } from '../src/safety.js';

const meeting = (actions = [], decisions = ['Agreed']) => ({ actions, decisions });

test('allows ordinary actions and reports missing metadata without blocking', () => {
  const findings = inspectSafety(meeting([{ task: 'Prepare the agenda', owner: 'Alex', due: 'Friday' }]));
  assert.deepEqual(findings, []);
  assert.equal(hasBlockers(findings), false);
});

test('flags missing action metadata as warnings', () => {
  const findings = inspectSafety(meeting([{ task: 'Review notes' }])).map(({ code, level }) => ({ code, level }));
  assert.deepEqual(findings, [
    { code: 'missing-owner', level: 'warn' },
    { code: 'missing-due-date', level: 'warn' }
  ]);
});

test('requires approval for external side effects but does not classify them as blockers', () => {
  const findings = inspectSafety(meeting([{ task: 'Email the customer', owner: 'Alex', due: 'Friday' }]));
  assert.equal(findings.some(f => f.code === 'external-action' && f.level === 'approval'), true);
  assert.equal(hasBlockers(findings), false);
});

test('blocks credential-like input and exposes blocker helper', () => {
  const findings = inspectSafety(meeting(), 'password=ordinary-fixture');
  assert.deepEqual(findings.map(f => f.code), ['sensitive-token']);
  assert.equal(hasBlockers(findings), true);
});

test('reports when no explicit decisions were captured', () => {
  const findings = inspectSafety(meeting([], []));
  assert.equal(findings.some(f => f.code === 'no-decisions' && f.level === 'info'), true);
});
