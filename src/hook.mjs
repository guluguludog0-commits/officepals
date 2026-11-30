#!/usr/bin/env node
// cozy-agents hook relay for Claude Code.
//
// Claude Code runs this for each hook event with the event JSON on stdin. It
// keeps only what the office needs (ids, names, a short label such as a file's
// base name) and forwards that to the local cozy-agents server, then exits.
//
// Rules this script never breaks:
//   - it prints NOTHING (Claude Code reads hook stdout as instructions),
//   - it always exits 0 and never waits long, so it can't slow or block Claude,
//   - prompts, file contents, command lines and tool output never leave it.
//
// Self-contained on purpose: `cozy-agents install` copies it to
// ~/.cozy-agents/hooks/, outside any npx cache that might be cleaned up.
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';

const TIMEOUT_MS = 800;
const MAX_LABEL = 48;

const clip = (s, max = MAX_LABEL) => {
  if (typeof s !== 'string') return undefined;
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > max ? one.slice(0, max - 1) + '…' : one || undefined;
};

/** The step a to-do tool says is in progress (TodoWrite on older setups). */
export function todoInProgress(tool, input) {
  if (tool !== 'TodoWrite' || !input || !Array.isArray(input.todos)) return undefined;
  const item = input.todos.find((t) => t && t.status === 'in_progress');
  return item ? clip(item.activeForm ?? item.content) : undefined;
}
const base = (p) => (typeof p === 'string' && p ? path.basename(p) : undefined);
const host = (u) => {
  try {
    return new URL(u).hostname;
  } catch {
    return undefined;
  }
};

/** A short, harmless label for what a tool call is about. */
export function labelFor(tool, input) {
  if (!input || typeof input !== 'object') return undefined;
  switch (tool) {
    case 'Read':
    case 'Edit':
    case 'Write':
    case 'MultiEdit':
      return base(input.file_path);
    case 'NotebookEdit':
      return base(input.notebook_path);
    case 'Grep':
    case 'Glob':
      return clip(input.pattern);
    case 'Bash':
      // The description Claude writes for the command, else just the program name.
      return clip(input.description) ?? clip(String(input.command ?? '').split(/\s+/)[0]);
    case 'WebFetch':
      return host(input.url);
    case 'WebSearch':
      return clip(input.query);
    case 'Task':
    case 'Agent':
      return clip(input.subagent_type) ?? clip(input.description);
    default:
      return undefined;
  }
}

/** Reduce a raw hook payload to the event the office understands. */
export function toEvent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const session = typeof raw.session_id === 'string' ? raw.session_id : null;
  const event = typeof raw.hook_event_name === 'string' ? raw.hook_event_name : null;
  if (!session || !event) return null;
  const out = { provider: 'claude', session, event };
  if (typeof raw.agent_id === 'string') out.agent = raw.agent_id;
  if (typeof raw.agent_type === 'string') out.agentType = clip(raw.agent_type);
  if (typeof raw.tool_name === 'string') out.tool = raw.tool_name;
  if (typeof raw.tool_use_id === 'string') out.toolUseId = raw.tool_use_id;
  if (typeof raw.notification_type === 'string') out.notification = raw.notification_type;
  if (typeof raw.source === 'string') out.source = raw.source;
  const project = base(raw.cwd);
  if (project) out.project = project;
  const label = labelFor(raw.tool_name, raw.tool_input);
  if (label) out.label = label;
  // The session's own log, so the office can read the title Claude Code gave
  // the conversation. Only the path is sent; the server reads it locally.
  if (typeof raw.transcript_path === 'string' && raw.transcript_path.endsWith('.jsonl')) out.transcript = raw.transcript_path;
  // To-do steps (only when the session has the task tools): what it's on now.
  const todo = todoInProgress(raw.tool_name, raw.tool_input);
  if (todo) out.todo = todo;
  if (typeof raw.task_id === 'string') out.taskId = raw.task_id;
  if (typeof raw.task_subject === 'string') out.taskSubject = clip(raw.task_subject);
  const input = raw.tool_input && typeof raw.tool_input === 'object' ? raw.tool_input : null;
  if (raw.tool_name === 'TaskUpdate' && input) {
    const id = input.taskId ?? input.task_id ?? input.id;
    if (typeof id === 'string' || typeof id === 'number') out.taskId = String(id);
    if (typeof input.status === 'string') out.taskStatus = input.status;
    const subject = clip(input.activeForm ?? input.subject);
    if (subject) out.taskSubject = subject;
  }
  return out;
}

function readServer() {
  const home = process.env.COZY_AGENTS_HOME || path.join(os.homedir(), '.cozy-agents');
  try {
    const s = JSON.parse(fs.readFileSync(path.join(home, 'server.json'), 'utf-8'));
    return Number.isInteger(s.port) && typeof s.token === 'string' ? s : null;
  } catch {
    return null;
  }
}

function post(server, body) {
  return new Promise((resolve) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port: server.port,
        path: '/hooks',
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-cozy-token': server.token },
        timeout: TIMEOUT_MS,
      },
      (res) => {
        res.resume();
        res.on('end', resolve);
      },
    );
    req.on('timeout', () => req.destroy());
    req.on('error', resolve);
    req.end(body);
  });
}

async function main() {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  const event = toEvent(JSON.parse(input));
  const server = event && readServer();
  if (server) await post(server, JSON.stringify(event));
}

// Run only when executed as a script (tests import labelFor/toEvent).
const script = process.argv[1];
if (script && (import.meta.url === pathToFileURL(script).href || script.endsWith('claude-hook.mjs'))) {
  main()
    .catch(() => {})
    .finally(() => process.exit(0));
}
