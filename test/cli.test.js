import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const runCli = (...args) => spawnSync(
  process.execPath,
  ['bin/meeting-followup-skill.js', ...args],
  { encoding: 'utf8' }
);

test('prints help without requiring an input file', () => {
  const result = runCli('--help');

  assert.equal(result.status, 0);
  assert.match(result.stdout, /^Usage: meeting-followup-skill/);
  assert.equal(result.stderr, '');
});

test('rejects a missing input option value with a usage error', () => {
  const result = runCli('plan', '--input');

  assert.equal(result.status, 2);
  assert.equal(result.stderr, 'Option --input requires a value.\n');
  assert.doesNotMatch(result.stderr, /\n\s+at /);
});

test('reports unreadable input without a Node stack trace', () => {
  const result = runCli('plan', '--input', 'does-not-exist.md');

  assert.equal(result.status, 3);
  assert.equal(result.stderr, 'Unable to read input "does-not-exist.md": file not found.\n');
  assert.doesNotMatch(result.stderr, /\n\s+at /);
});

test('rejects missing and unsupported format values', () => {
  const missing = runCli('plan', '--input', 'fixtures/customer-sync.md', '--format');
  assert.equal(missing.status, 2);
  assert.equal(missing.stderr, 'Option --format requires a value.\n');

  const unsupported = runCli('plan', '--input', 'fixtures/customer-sync.md', '--format', 'yaml');
  assert.equal(unsupported.status, 2);
  assert.equal(unsupported.stderr, 'Unsupported format "yaml". Expected json, md, or calendar.\n');
});

test('rejects unknown CRM template names and accepts compact selection', () => {
  const unsupported = runCli('plan', '--input', 'fixtures/customer-sync.md', '--crm-template', 'brief');
  assert.equal(unsupported.status, 2);
  assert.equal(unsupported.stdout, '');
  assert.equal(unsupported.stderr, 'Unsupported CRM template "brief". Expected compact or standard.\n');

  const compact = runCli('plan', '--input', 'fixtures/customer-sync.md', '--crm-template', 'compact');
  assert.equal(compact.status, 0);
  assert.match(JSON.parse(compact.stdout).crmNote, /^Meeting: Customer Sync — Mina, Jay, Omar\nDecisions:/);
  assert.doesNotMatch(JSON.parse(compact.stdout).crmNote, /Risks:|Open questions:/);
});

test('rejects unknown options and stray positional arguments without plan output', () => {
  for (const args of [
    ['plan', '--input', 'fixtures/customer-sync.md', '--bogus', 'value'],
    ['validate', '--input', 'fixtures/customer-sync.md', '--bogus'],
    ['plan', '--input', 'fixtures/customer-sync.md', 'extra'],
    ['validate', '--input', 'fixtures/customer-sync.md', 'extra']
  ]) {
    const result = runCli(...args);

    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /^(Unknown option: --bogus|Unexpected argument: (value|extra))\.\n$/);
  }
});

test('rejects duplicate known options instead of choosing one value', () => {
  for (const [option, args] of [
    ['--input', ['plan', '--input', 'fixtures/customer-sync.md', '--input', 'fixtures/unsafe-notes.md']],
    ['--format', ['plan', '--input', 'fixtures/customer-sync.md', '--format', 'json', '--format', 'md']],
    ['--input', ['validate', '--input', 'fixtures/customer-sync.md', '--input', 'fixtures/unsafe-notes.md']]
  ]) {
    const result = runCli(...args);

    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, `Duplicate option: ${option}.\n`);
  }
});

test('plans successfully in documented JSON and Markdown formats', () => {
  const json = runCli('plan', '--input', 'fixtures/customer-sync.md', '--format', 'json');
  assert.equal(json.status, 0);
  assert.equal(JSON.parse(json.stdout).title, 'Customer Sync');

  const markdown = runCli('plan', '--input', 'fixtures/customer-sync.md', '--format', 'md');
  assert.equal(markdown.status, 0);
  assert.match(markdown.stdout, /^# Customer Sync/);
});

test('includes attendee section bullets in JSON and Markdown plans', () => {
  const json = runCli('plan', '--input', 'fixtures/attendee-sections.md', '--format', 'json');
  assert.equal(json.status, 0);
  assert.deepEqual(JSON.parse(json.stdout).meeting.attendees, ['Sam', 'Lee', 'Priya']);

  const markdown = runCli('plan', '--input', 'fixtures/attendee-sections.md', '--format', 'md');
  assert.equal(markdown.status, 0);
  assert.match(markdown.stdout, /Hi Sam, Lee, Priya,/);
  assert.match(markdown.stdout, /Attendees: Sam, Lee, Priya/);
});

test('routes closed H4-H6 section headings through the CLI', () => {
  const result = runCli('plan', '--input', 'fixtures/atx-sections.md', '--format', 'json');
  assert.equal(result.status, 0);
  const meeting = JSON.parse(result.stdout).meeting;

  assert.deepEqual(meeting.attendees, ['Mina']);
  assert.deepEqual(meeting.decisions, ['Ship the change']);
  assert.deepEqual(meeting.risks, ['Schedule may slip']);
  assert.deepEqual(meeting.questions, ['Who signs off?']);
  assert.deepEqual(meeting.actions, [
    { owner: 'Mina', task: 'send recap', due: 'tomorrow' }
  ]);
});

test('retains section prose as meeting notes in JSON and Markdown plans', () => {
  const json = runCli('plan', '--input', 'fixtures/section-prose.md', '--format', 'json');
  assert.equal(json.status, 0);
  assert.deepEqual(JSON.parse(json.stdout).meeting.notes, [
    'Context only, not a decision.',
    'Discussion only, not a risk.',
    'Background only, not a question.'
  ]);

  const markdown = runCli('plan', '--input', 'fixtures/section-prose.md', '--format', 'md');
  assert.equal(markdown.status, 0);
  assert.match(markdown.stdout, /Context only, not a decision\./);
  assert.match(markdown.stdout, /Discussion only, not a risk\./);
  assert.match(markdown.stdout, /Background only, not a question\./);
});

test('collapses mixed-case attendees in JSON, greeting, and CRM output', () => {
  const json = runCli('plan', '--input', 'fixtures/mixed-case-attendees.md', '--format', 'json');
  assert.equal(json.status, 0);
  const plan = JSON.parse(json.stdout);
  assert.deepEqual(plan.meeting.attendees, ['Mina', 'Jay']);
  assert.match(plan.followup, /^Hi Mina, Jay,/);
  assert.match(plan.crmNote, /^Meeting: Case Review\nAttendees: Mina, Jay$/m);
  assert.deepEqual(plan.meeting.notes, ['No actions assigned.']);

  const markdown = runCli('plan', '--input', 'fixtures/mixed-case-attendees.md', '--format', 'md');
  assert.equal(markdown.status, 0);
  assert.match(markdown.stdout, /Hi Mina, Jay,/);
  assert.match(markdown.stdout, /Attendees: Mina, Jay/);
  assert.doesNotMatch(markdown.stdout, /Hi Mina, mina/);
});

test('renders calendar summaries with fixture-backed attendees, decisions, actions, risks, and questions', () => {
  const result = runCli('plan', '--input', 'fixtures/calendar-summary.md', '--format', 'calendar');

  assert.equal(result.status, 0);
  assert.match(result.stdout, /^# Quarterly Planning — Calendar Summary/m);
  assert.match(result.stdout, /Attendees: Mina, Lee/);
  assert.match(result.stdout, /- Keep the launch date unchanged/);
  assert.match(result.stdout, /- book the review room \(owner: Mina; due: 2026-10-12\)/);
  assert.match(result.stdout, /- Confirm staffing plan \(owner: unassigned; due: unscheduled\)/);
  assert.match(result.stdout, /- Vendor response may slip/);
  assert.match(result.stdout, /- Who owns the final review\?/);
});

test('validates safe and blocked input with stable statuses', () => {
  const safe = runCli('validate', '--input', 'fixtures/customer-sync.md');
  assert.equal(safe.status, 0);
  assert.equal(JSON.parse(safe.stdout).status, 'ok');

  const blocked = runCli('validate', '--input', 'fixtures/unsafe-notes.md');
  assert.equal(blocked.status, 1);
  assert.equal(JSON.parse(blocked.stdout).status, 'blocked');
});

test('reports documented CRM write wording as approval-gated', () => {
  for (const input of ['fixtures/crm-write-action.md', 'fixtures/crm-log-action.md']) {
    const result = runCli('plan', '--input', input, '--format', 'json');
    assert.equal(result.status, 0);
    assert.ok(JSON.parse(result.stdout).safety.some(finding => finding.code === 'external-action'));
  }
});
