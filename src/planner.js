import { parseMeetingNotes } from './parser.js';
import { inspectSafety, hasBlockers } from './safety.js';

export function createFollowupPlan(text, options = {}) {
  const meeting = parseMeetingNotes(text, { vocabulary: options.vocabulary });
  const safety = inspectSafety(meeting, text);
  return {
    title: meeting.title,
    generatedAt: options.now || new Date().toISOString(),
    status: hasBlockers(safety) ? 'blocked' : 'draft',
    meeting,
    followup: buildFollowup(meeting),
    crmNote: buildCrmNote(meeting, options.crmTemplate),
    checklist: buildChecklist(meeting, safety),
    safety
  };
}

function buildFollowup(meeting) {
  const greeting = meeting.attendees.length ? `Hi ${meeting.attendees.join(', ')},` : 'Hi team,';
  const decisions = meeting.decisions.length ? meeting.decisions.map(item => `- ${item}`).join('\n') : '- No explicit decisions captured.';
  const actions = meeting.actions.length ? meeting.actions.map(action => `- ${action.owner || 'Unassigned'}: ${action.task}${action.due ? ` (due ${action.due})` : ''}`).join('\n') : '- No action items captured.';
  return `${greeting}\n\nThanks for the discussion. Here is my draft recap.\n\nDecisions:\n${decisions}\n\nActions:\n${actions}\n\nPlease reply with corrections before this is sent or logged.`;
}

const crmTemplates = new Set(['compact', 'standard']);

function buildCrmNote(meeting, template = 'standard') {
  if (!crmTemplates.has(template)) {
    throw new Error(`Unsupported CRM template: ${template}. Expected compact or standard.`);
  }
  if (template === 'compact') {
    return [
      `Meeting: ${escapeMarkdown(meeting.title)} — ${meeting.attendees.map(escapeMarkdown).join(', ') || 'Not captured'}`,
      `Decisions: ${meeting.decisions.map(escapeMarkdown).join('; ') || 'None captured'}`,
      `Actions: ${meeting.actions.map(action => `${escapeMarkdown(action.task)} (owner: ${escapeMarkdown(action.owner || 'unassigned')}; due: ${escapeMarkdown(action.due || 'unscheduled')})`).join('; ') || 'None captured'}`
    ].join('\n');
  }
  return [
    `Meeting: ${escapeMarkdown(meeting.title)}`,
    `Attendees: ${meeting.attendees.map(escapeMarkdown).join(', ') || 'Not captured'}`,
    `Decisions: ${meeting.decisions.map(escapeMarkdown).join('; ') || 'None captured'}`,
    ...(meeting.actions.length ? [`Actions: ${meeting.actions.map(action => `${escapeMarkdown(action.task)} (owner: ${escapeMarkdown(action.owner || 'unassigned')}; due: ${escapeMarkdown(action.due || 'unscheduled')})`).join('; ')}`] : []),
    `Risks: ${meeting.risks.map(escapeMarkdown).join('; ') || 'None captured'}`,
    `Open questions: ${meeting.questions.map(escapeMarkdown).join('; ') || 'None captured'}`
  ].join('\n');
}

function escapeMarkdown(value) {
  return String(value).replace(/([\\`*_{}[\]()#+.!|>-])/g, '\\$1');
}

function buildChecklist(meeting, safety) {
  return [
    { item: 'Confirm attendee list', done: meeting.attendees.length > 0 },
    { item: 'Confirm decisions are accurate', done: meeting.decisions.length > 0 },
    { item: 'Assign every action item to an owner', done: meeting.actions.length > 0 && meeting.actions.every(action => action.owner) },
    { item: 'Confirm due dates for action items', done: meeting.actions.length > 0 && meeting.actions.every(action => action.due) },
    { item: 'Get approval before external sends or CRM writes', done: !safety.some(f => f.level === 'approval') }
  ];
}
