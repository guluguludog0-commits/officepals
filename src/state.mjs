// The office's view of every Claude Code session, built from hook events.
// Pure: `apply(state, event, ts)` mutates and returns `state`; nothing here does I/O.
//
// A session (the main agent) and each of its sub-agents are "workers":
//   tool     the tool call in flight (null between calls)
//   label    a short label for it (a file name, a host, a query)
//   cmd      for a shell command, its kind: test, build, install, git or look
//   waiting  null, or { kind: 'permission' | 'question' | 'plan', tool, label, since }
// A session also has a `phase`: 'working' during a turn, 'idle' between turns,
// `title` (the name Claude Code gave the conversation, read from its log by
// the server), `tracked` (its process is being watched; see adopt), `task` (the to-do step in progress, when the session uses the
// task tools) and `lastTurnMs` (how long the turn that just ended took).

/** Tools that are themselves a request for the user's input. */
export const QUESTION_TOOLS = { AskUserQuestion: 'question', ExitPlanMode: 'plan' };

/** Sessions with no events for this long (and not waiting on you) leave the office. */
export const STALE_MS = 30 * 60_000;

export function createState() {
  return { sessions: {} };
}

function worker(extra = {}) {
  return { tool: null, label: null, cmd: null, waiting: null, ...extra };
}

function ensureSession(state, ev, ts) {
  let s = state.sessions[ev.session];
  if (!s) {
    s = state.sessions[ev.session] = {
      id: ev.session,
      project: ev.project ?? null,
      provider: ev.provider ?? 'claude',
      phase: 'idle',
      firstSeen: ts,
      lastSeen: ts,
      title: null,
      task: null,
      tasks: {},
      turnStart: null,
      lastTurnMs: null,
      ...worker(),
      subagents: {},
    };
  }
  s.lastSeen = ts;
  if (ev.project) s.project = ev.project;
  return s;
}

/** The worker an event belongs to: the session itself, or one of its sub-agents. */
function target(s, ev, ts) {
  if (!ev.agent) return s;
  if (!s.subagents[ev.agent]) s.subagents[ev.agent] = worker({ id: ev.agent, type: ev.agentType ?? null, since: ts });
  return s.subagents[ev.agent];
}

/** Anything that shows the agent at work starts a turn if none is running. */
function work(s, ts) {
  if (s.phase !== 'working') {
    s.phase = 'working';
    s.turnStart = ts;
  }
}

const MAX_TASKS = 50;

/** Track the to-do step in progress from whichever task tool the session uses. */
function trackTask(s, ev) {
  if (ev.todo) s.task = ev.todo;
  if (ev.event === 'TaskCreated' && ev.taskId && ev.taskSubject) {
    s.tasks[ev.taskId] = ev.taskSubject;
    const ids = Object.keys(s.tasks);
    if (ids.length > MAX_TASKS) delete s.tasks[ids[0]];
  }
  if (ev.event === 'PreToolUse' && ev.tool === 'TaskUpdate') {
    const subject = ev.taskSubject ?? (ev.taskId ? s.tasks[ev.taskId] : undefined);
    if (ev.taskStatus === 'in_progress' && subject) s.task = subject;
    if (ev.taskStatus === 'completed' && subject && s.task === subject) s.task = null;
  }
  if (ev.event === 'TaskCompleted') {
    const subject = ev.taskSubject ?? (ev.taskId ? s.tasks[ev.taskId] : undefined);
    if (subject && s.task === subject) s.task = null;
  }
}

function wait(w, kind, ev, ts) {
  if (!w.waiting) w.waiting = { kind, tool: ev.tool ?? w.tool, label: ev.label ?? w.label, since: ts };
}

export function apply(state, ev, ts) {
  if (!ev || typeof ev.session !== 'string' || typeof ev.event !== 'string') return state;

  if (ev.event === 'SessionEnd') {
    delete state.sessions[ev.session];
    return state;
  }

  const s = ensureSession(state, ev, ts);
  trackTask(s, ev);
  switch (ev.event) {
    case 'SessionStart':
      s.phase = 'idle';
      break;

    case 'UserPromptSubmit':
      s.phase = 'working';
      s.turnStart = ts;
      s.waiting = null;
      break;

    case 'PreToolUse': {
      const w = target(s, ev, ts);
      w.waiting = null; // moving on means whatever it waited for was answered
      w.tool = ev.tool ?? null;
      w.label = ev.label ?? null;
      w.cmd = ev.cmd ?? null; // the kind of shell command (test, git, …)
      work(s, ts);
      const kind = QUESTION_TOOLS[ev.tool];
      if (kind) wait(w, kind, ev, ts);
      break;
    }

    case 'PermissionRequest':
      wait(target(s, ev, ts), 'permission', ev, ts);
      work(s, ts);
      break;

    case 'Notification':
      // Older CLIs announce permission prompts only as a notification.
      if (ev.notification === 'permission_prompt') wait(target(s, ev, ts), 'permission', ev, ts);
      break;

    case 'PostToolUse':
    case 'PostToolUseFailure': {
      const w = target(s, ev, ts);
      w.waiting = null;
      w.tool = null;
      w.cmd = null;
      break;
    }

    case 'SubagentStart':
      target(s, ev, ts);
      break;

    case 'SubagentStop':
      if (ev.agent) delete s.subagents[ev.agent];
      break;

    case 'Stop':
      s.lastTurnMs = s.turnStart === null ? null : ts - s.turnStart;
      s.turnStart = null;
      s.phase = 'idle';
      s.tool = null;
      s.waiting = null;
      break;

    default:
      break;
  }
  return state;
}

/** Set a session's title (read from its log); true when it changed. */
export function setTitle(state, sessionId, title) {
  const s = state.sessions[sessionId];
  if (!s || !title || s.title === title) return false;
  s.title = title;
  return true;
}

/**
 * A session found running in Claude Code's session list rather than through a
 * hook event (it was open before the office started). Adds it when new and
 * marks it `tracked`: its process is watched, so it stays while that runs,
 * however quiet, and leaves when it stops. True when it was added.
 */
export function adopt(state, { id, project, name, busy, startedAt }, ts) {
  let s = state.sessions[id];
  const added = !s;
  if (added) {
    s = ensureSession(state, { session: id, project, provider: 'claude' }, ts);
    s.firstSeen = Math.min(startedAt ?? ts, ts); // keeps desks in the order sessions opened
    if (busy) {
      s.phase = 'working';
      s.turnStart = ts;
    }
  }
  s.tracked = true;
  if (name && !s.title) s.title = name;
  return added;
}

/** Drop sessions that have gone quiet, unless they are still waiting on you.
 *  Tracked sessions are left alone: their process says when they're gone. */
export function prune(state, now, staleMs = STALE_MS) {
  for (const [id, s] of Object.entries(state.sessions)) {
    if (s.tracked) continue;
    const waiting = s.waiting || Object.values(s.subagents).some((a) => a.waiting);
    if (!waiting && now - s.lastSeen > staleMs) delete state.sessions[id];
  }
  return state;
}
