#!/usr/bin/env node
// officepals hook relay for Claude Code.
//
// Claude Code runs this for each hook event with the event JSON on stdin. It
// keeps only what the office needs (ids, names, a short label such as a file's
// base name) and forwards that to the local officepals server, then exits.
//
// Rules this script never breaks:
//   - it prints NOTHING (Claude Code reads hook stdout as instructions),
//   - it always exits 0 and never waits long, so it can't slow or block Claude,
//   - prompts, file contents, command lines and tool output never leave it.
//
// Self-contained on purpose: `officepals install` copies it to
// ~/.officepals/hooks/, outside any npx cache that might be cleaned up.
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

const MAX_STEPS = 30;
const STEP_STATUS = new Set(['pending', 'in_progress', 'completed']);
const steps = (list, text) =>
  list.slice(0, MAX_STEPS).filter((x) => x && typeof x === 'object').map((x) => ({
    t: clip(text(x), 40) ?? '',
    s: STEP_STATUS.has(x.status) ? x.status : 'pending',
  }));

/**
 * A to-do list being written or ticked off, from whichever tool the session
 * keeps it with: the whole list ({ plan }) or a change to it ({ planStep }).
 *   TodoWrite                  { todos: [{ content, status }] }
 *   …__update_plan (Claude app) { items: [{ content, status }] } | { advance } | { done: [n], start: n }
 *   …__wrap_up (Claude app)     ticks the whole list off
 */
export function planOf(tool, input) {
  if (typeof tool !== 'string' || !input || typeof input !== 'object') return undefined;
  if (tool === 'TodoWrite' && Array.isArray(input.todos)) return { plan: steps(input.todos, (x) => x.content ?? x.activeForm) };
  if (tool.startsWith('mcp__') && tool.endsWith('__update_plan')) {
    if (Array.isArray(input.items)) return { plan: steps(input.items, (x) => x.content) };
    const step = {};
    if (input.advance === true) step.advance = true;
    if (Array.isArray(input.done)) step.done = input.done.filter(Number.isInteger).slice(0, MAX_STEPS);
    if (Number.isInteger(input.start)) step.start = input.start;
    return Object.keys(step).length ? { planStep: step } : undefined;
  }
  if (tool.startsWith('mcp__') && tool.endsWith('__wrap_up')) return { planStep: { finish: true } };
  return undefined;
}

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

// What kind of shell command it is: only the kind leaves the relay, never the command.
const RUNNERS = new Set(['npm', 'pnpm', 'yarn', 'bun']);
const TEST_TOOLS = new Set(['jest', 'vitest', 'mocha', 'pytest', 'py.test', 'rspec', 'phpunit', 'ava', 'tap', 'karma', 'cypress',
  'eslint', 'prettier', 'ruff', 'mypy', 'flake8', 'pylint', 'rubocop', 'golangci-lint', 'shellcheck', 'stylelint', 'biome']);
const BUILD_TOOLS = new Set(['make', 'cmake', 'ninja', 'tsc', 'webpack', 'rollup', 'esbuild', 'xcodebuild', 'gradle', 'gradlew', 'mvn', 'msbuild']);
const LOOK_TOOLS = new Set(['ls', 'cat', 'head', 'tail', 'less', 'more', 'grep', 'rg', 'ag', 'find', 'fd', 'tree', 'wc', 'file', 'stat',
  'du', 'df', 'pwd', 'which', 'whereis', 'awk', 'jq', 'diff', 'cmp', 'readlink', 'realpath', 'basename', 'dirname', 'nl', 'sort', 'uniq']);
const INSTALL_SUBS = new Set(['install', 'i', 'ci', 'add', 'remove', 'rm', 'uninstall', 'un', 'update', 'up', 'upgrade']);
const KIND_ORDER = ['test', 'build', 'install', 'git', 'look']; // when a line does several things

function kindOfWords(w) {
  const base = (x) => (x ?? '').split('/').pop();
  let [p, a, b] = [base(w[0]), w[1] ?? '', w[2] ?? ''];
  if (['npx', 'bunx'].includes(p) || ((p === 'pnpm' || p === 'yarn') && a === 'dlx')) {
    const rest = w.slice(p === 'npx' || p === 'bunx' ? 1 : 2).filter((x) => !x.startsWith('-'));
    return rest.length ? kindOfWords(rest) : undefined;
  }
  if (RUNNERS.has(p)) {
    const script = a === 'run' || a === 'run-script' ? b : a;
    if (/^(test|t)\b|^test[:-]|^(lint|typecheck|check|e2e)\b/.test(script)) return 'test';
    if (/^(build|compile|bundle|dist)\b/.test(script)) return 'build';
    if (INSTALL_SUBS.has(a) || (p === 'yarn' && !a)) return 'install';
    return undefined;
  }
  if (p === 'git' || p === 'gh') return 'git';
  if (TEST_TOOLS.has(p) || (p === 'playwright' && a === 'test')) return 'test';
  if (p === 'node' && w.includes('--test')) return 'test';
  if (/^python3?$/.test(p) && a === '-m' && ['pytest', 'unittest'].includes(b)) return 'test';
  if (['go', 'cargo', 'swift', 'make', 'dotnet', 'deno', 'mix'].includes(p) && /^(test|check)$/.test(a)) return 'test';
  if (['cargo', 'go', 'swift', 'dotnet', 'docker', 'next', 'vite', 'astro', 'nuxt'].includes(p) && a === 'build') return 'build';
  if (BUILD_TOOLS.has(p)) return 'build';
  if (/^pip3?$/.test(p) || (/^python3?$/.test(p) && a === '-m' && b === 'pip')) return w.includes('install') || w.includes('uninstall') ? 'install' : undefined;
  if (p === 'uv' && ['add', 'remove', 'sync', 'pip'].includes(a)) return 'install';
  if (['brew', 'apt', 'apt-get', 'port', 'gem', 'pod', 'bundle', 'poetry', 'composer'].includes(p) && /^(install|add|upgrade|update|require|remove)$/.test(a || 'install')) return 'install';
  if (p === 'cargo' && ['add', 'install'].includes(a)) return 'install';
  if (p === 'go' && (a === 'get' || (a === 'mod' && b === 'tidy'))) return 'install';
  if (p === 'sed') return w.some((x) => /^-i/.test(x)) ? undefined : 'look';
  if (LOOK_TOOLS.has(p)) return 'look';
  return undefined;
}

/** The kind of a shell command: test, build, install, git or look (else undefined). */
export function commandKind(command) {
  if (typeof command !== 'string' || !command.trim()) return undefined;
  const kinds = new Set();
  for (const part of command.split(/&&|\|\||;|\||\n/)) {
    let w = part.trim().split(/\s+/).filter(Boolean);
    while (w.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0]) || ['sudo', 'time', 'env', 'exec', 'command', 'nohup'].includes(w[0]))) w = w.slice(1);
    if (!w.length || w[0] === 'cd' || w[0] === 'echo' || w[0] === '(' || w[0].startsWith('#')) continue;
    const k = kindOfWords(w.map((x) => x.replace(/^["'(]+|["')]+$/g, '')));
    if (k) kinds.add(k);
  }
  return KIND_ORDER.find((k) => kinds.has(k));
}

// How risky a permission request is, judged here so the command itself never
// has to leave: only { level: 'high' | 'medium' | 'low', why } does.
const SENSITIVE_FILE = /(^|[\\/])(\.env(\.[\w.-]+)?$|\.ssh[\\/]|id_(rsa|ed25519|ecdsa|dsa)\b|\.aws[\\/]|\.npmrc$|\.netrc$|\.pypirc$|\.git-credentials$|[^\\/]*(credential|secret)[^\\/]*$|[^\\/]+\.(pem|key|p12|pfx)$|\.(zsh|bash)rc$|\.(bash_)?profile$|\.claude[\\/]settings[^\\/]*\.json$)/i;
const BASH_RISKS = [
  [/\bsudo\b/, 'high', 'sudo'],
  [/\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z)?sh\b/, 'high', 'pipe-shell'],
  [/\brm\s+(-[a-zA-Z]*[rRf][a-zA-Z]*\s+)+/, 'high', 'delete'],
  [/\bgit\s+push\b[^;&|]*(--force\b|--force-with-lease\b|\s-f\b)/, 'high', 'force-push'],
  [/\bgit\s+(reset\s+--hard|clean\s+-[a-zA-Z]*f|checkout\s+--\s|restore\s+(\.|--staged\s+\.|--worktree))/, 'high', 'discard'],
  [/\b(npm|yarn|pnpm|bun)\s+publish\b|\bcargo\s+publish\b|\btwine\s+upload\b|\bgh\s+release\s+create\b|\bgem\s+push\b/, 'high', 'publish'],
  [/\b(drop\s+(table|database|schema)|truncate\s+table)\b/i, 'high', 'db-drop'],
  [/\bterraform\s+(apply|destroy)\b|\bkubectl\s+(apply|delete)\b|\bvercel\b[^;&|]*--prod\b|\bfly(ctl)?\s+deploy\b|\bfirebase\s+deploy\b|\bnetlify\s+deploy\b[^;&|]*--prod\b/, 'high', 'deploy'],
  [/\bgit\s+push\b/, 'medium', 'push'],
  [/\b(chmod|chown)\b/, 'medium', 'perms'],
  [/\b(kill|pkill|killall)\b/, 'medium', 'kill'],
  [/\brm\b/, 'medium', 'delete'],
  [/\b(curl|wget|ssh|scp|rsync|nc)\b/, 'medium', 'network'],
];
const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);

/** Is `file` inside the project folder `cwd`? (Unknown: assume so.) */
function insideProject(file, cwd) {
  if (typeof cwd !== 'string' || !cwd) return true;
  const rel = path.relative(cwd, path.resolve(cwd, file));
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}

export function riskOf(tool, input, cwd) {
  if (!input || typeof input !== 'object') return undefined;
  if (tool === 'Bash') {
    const line = String(input.command ?? '');
    for (const [re, level, why] of BASH_RISKS) if (re.test(line)) return { level, why };
    const kind = commandKind(line);
    if (kind === 'install') return { level: 'medium', why: 'install' };
    if (kind === 'look') return { level: 'low', why: 'read-only' };
    if (kind === 'git') return { level: 'low', why: 'git' };
    if (kind === 'test' || kind === 'build') return { level: 'low', why: 'runs-code' };
    return undefined;
  }
  const writes = WRITE_TOOLS.has(tool);
  if (writes || tool === 'Read') {
    const file = input.file_path ?? input.notebook_path;
    if (typeof file !== 'string' || !file) return undefined;
    if (SENSITIVE_FILE.test(file)) return { level: 'high', why: writes ? 'sensitive-write' : 'sensitive-read' };
    if (!insideProject(file, cwd)) return { level: 'medium', why: writes ? 'outside-write' : 'outside-read' };
    return { level: 'low', why: writes ? 'edit' : 'read' };
  }
  if (tool === 'WebFetch' || tool === 'WebSearch') return { level: 'low', why: 'web' };
  return undefined;
}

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
    case 'AskUserQuestion':
      // What it wants to know (Claude's own words, clipped).
      return clip(Array.isArray(input.questions) ? input.questions[0]?.question : input.question, 60);
    case 'ExitPlanMode': {
      // The plan's title: its first line.
      const first = String(input.plan ?? '').split('\n').find((l) => l.trim());
      return clip(first?.replace(/^[#>*\-\s]+/, ''), 60);
    }
    default:
      return undefined;
  }
}

// ── Codex ──────────────────────────────────────────────────────
// Codex's hooks send the same events as Claude Code's, with a few tools of
// its own; they're renamed to the ones the office knows.

/** The files an apply_patch touches ("*** Update File: src/a.ts"). */
export function patchFiles(patch) {
  if (typeof patch !== 'string') return [];
  return [...patch.matchAll(/^\*\*\* (Add|Update|Delete) File: (.+)$/gm)].map((m) => ({ op: m[1], path: m[2].trim() }));
}

/** A shell command as one line (Codex may pass ["bash", "-lc", "…"]). */
function commandLine(cmd) {
  if (typeof cmd === 'string') return cmd;
  if (!Array.isArray(cmd)) return '';
  const parts = cmd.map(String);
  if (/^(ba|z)?sh$/.test(path.basename(parts[0] ?? '')) && /^-\w*c$/.test(parts[1] ?? '')) return parts.slice(2).join(' ');
  return parts.join(' ');
}

/** A Codex payload in Claude Code's terms: tool names and inputs the office knows. */
export function fromCodex(raw) {
  const out = { ...raw };
  const input = raw.tool_input && typeof raw.tool_input === 'object' ? raw.tool_input : {};
  switch (raw.tool_name) {
    case 'Bash':
    case 'exec_command':
    case 'shell':
      out.tool_name = 'Bash';
      out.tool_input = { ...input, command: commandLine(input.command ?? input.cmd) };
      break;
    case 'apply_patch': {
      const files = patchFiles(input.command ?? input.input ?? input.patch);
      out.tool_name = files.length && files.every((f) => f.op === 'Add') ? 'Write' : 'Edit';
      out.tool_input = files.length ? { file_path: files[0].path } : {};
      out.extraFiles = Math.max(0, files.length - 1);
      break;
    }
    case 'update_plan':
      out.tool_name = 'TodoWrite';
      out.tool_input = Array.isArray(input.plan) ? { todos: input.plan.map((p) => ({ content: p?.step, status: p?.status })) } : {};
      break;
    case 'spawn_agent':
      out.tool_name = 'Agent';
      out.tool_input = { subagent_type: input.agent_type ?? input.name, description: input.description };
      break;
    case 'view_image':
      out.tool_name = 'Read';
      out.tool_input = { file_path: input.path };
      break;
    default:
      break;
  }
  return out;
}

/** Reduce a raw hook payload to the event the office understands. */
export function toEvent(raw, provider = 'claude') {
  if (provider === 'codex' && raw && typeof raw === 'object') raw = fromCodex(raw);
  if (!raw || typeof raw !== 'object') return null;
  const session = typeof raw.session_id === 'string' ? raw.session_id : null;
  const event = typeof raw.hook_event_name === 'string' ? raw.hook_event_name : null;
  if (!session || !event) return null;
  const out = { provider, session, event };
  // Where Claude Code runs (the terminal, an IDE, the desktop app): the office stays
  // quiet for apps that alert you themselves. Codex says nothing here: assume its app.
  const via = provider === 'claude' ? process.env.CLAUDE_CODE_ENTRYPOINT : null;
  if (typeof via === 'string' && /^[a-z0-9-]{1,40}$/.test(via)) out.via = via;
  // The Mac app it runs in (Terminal, the Claude app, Codex's…), as macOS tells its
  // children: the office's Dock icon can take you there, and knows when you've been.
  const app = process.env.__CFBundleIdentifier;
  if (typeof app === 'string' && /^[A-Za-z0-9][A-Za-z0-9.-]{0,99}$/.test(app)) out.app = app;
  if (typeof raw.agent_id === 'string') out.agent = raw.agent_id;
  if (typeof raw.agent_type === 'string') out.agentType = clip(raw.agent_type);
  if (typeof raw.tool_name === 'string') out.tool = raw.tool_name;
  if (typeof raw.tool_use_id === 'string') out.toolUseId = raw.tool_use_id;
  if (provider === 'claude' && (event === 'PostToolUse' || event === 'PostToolUseFailure') &&
      Number.isFinite(raw.duration_ms) && raw.duration_ms >= 0) out.executionMs = raw.duration_ms;
  if (typeof raw.notification_type === 'string') out.notification = raw.notification_type;
  if (typeof raw.source === 'string') out.source = raw.source;
  const project = base(raw.cwd);
  if (project) out.project = project;
  let label = labelFor(raw.tool_name, raw.tool_input);
  if (label && raw.extraFiles) label = `${label} +${raw.extraFiles}`; // a patch over several files
  if (label) out.label = label;
  if (raw.tool_name === 'Bash') {
    const kind = commandKind(raw.tool_input?.command);
    if (kind) out.cmd = kind;
  }
  if (event === 'PermissionRequest') {
    const risk = riskOf(raw.tool_name, raw.tool_input, raw.cwd);
    if (risk) out.risk = risk;
  }
  // The session's own log, so the office can read the title Claude Code gave
  // the conversation. Only the path is sent; the server reads it locally.
  // (Codex's log format isn't stable: its titles come from its session index instead.)
  if (provider === 'claude' && typeof raw.transcript_path === 'string' && raw.transcript_path.endsWith('.jsonl')) out.transcript = raw.transcript_path;
  // To-do steps (only when the session has the task tools): what it's on now.
  const todo = todoInProgress(raw.tool_name, raw.tool_input);
  if (todo) out.todo = todo;
  // The whole to-do list, so the office's whiteboard can show it (PreToolUse only:
  // that's when it changes).
  if (event === 'PreToolUse') Object.assign(out, planOf(raw.tool_name, raw.tool_input));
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
  const home = process.env.OFFICEPALS_HOME || path.join(os.homedir(), '.officepals');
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
        headers: { 'content-type': 'application/json', 'x-officepals-token': server.token },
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
  // `node relay.mjs codex` is how Codex runs it.
  const event = toEvent(JSON.parse(input), process.argv[2] === 'codex' ? 'codex' : 'claude');
  const server = event && readServer();
  if (server) await post(server, JSON.stringify(event));
}

// Run only when executed as a script (tests import labelFor/toEvent).
const script = process.argv[1];
if (script && (import.meta.url === pathToFileURL(script).href || script.endsWith('relay.mjs'))) {
  main()
    .catch(() => {})
    .finally(() => process.exit(0));
}
