// The office's view of every Claude Code session, built from hook events.
// Pure: `apply(state, event, ts)` mutates and returns `state`; nothing here does I/O.
//
// A session (the main agent) and each of its sub-agents are "workers":
//   tool     the tool call in flight (null between calls)
//   label    a short label for it (a file name, a host, a query)
//   cmd      for a shell command, its kind: test, build, install, git or look
//   waiting  null, or { kind: 'permission' | 'question' | 'plan', tool, label, since }
// A session also has a `phase`: 'working' during a turn, 'idle' between turns,
// `turnTools` (tool calls this turn, by tool), `waits` (how often and how long
// it has waited on you), `title` (the name Claude Code gave the conversation, read from its log by
// the server), `tracked` (its process is being watched; see adopt), `plan`
// and `steps` (its to-do list, and each step's status for the whiteboard), `task` (the to-do step in progress, when the session uses the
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
      taskStates: {},
      plan: null,
      steps: [],
      turnStart: null,
      lastTurnMs: null,
      turnTools: {},
      waits: { count: 0, ms: 0 },
      ...worker(),
      subagents: {},
    };
  }
  s.lastSeen = ts;
  if (ev.project) s.project = ev.project;
  if (ev.via) s.via = ev.via;
  if (ev.app) s.app = ev.app;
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

const STEP_STATUS = new Set(['pending', 'in_progress', 'completed']);

/** Apply a change to the to-do list: next step, some done / one started, or all done. */
function stepPlan(plan, { advance, done, start, finish }) {
  if (finish) for (const p of plan) p.s = 'completed';
  if (advance) {
    const cur = plan.find((p) => p.s === 'in_progress');
    if (cur) cur.s = 'completed';
    const next = plan.find((p) => p.s === 'pending');
    if (next) next.s = 'in_progress';
  }
  if (Array.isArray(done)) for (const n of done) if (plan[n - 1]) plan[n - 1].s = 'completed';
  if (Number.isInteger(start) && plan[start - 1]) {
    for (const p of plan) if (p.s === 'in_progress') p.s = 'pending';
    plan[start - 1].s = 'in_progress';
  }
}

/** Track the to-do list (and the step in progress) from whichever task tool the session uses. */
function trackTask(s, ev) {
  if (ev.todo) s.task = ev.todo;
  // A whole list (TodoWrite, the Claude app's task list), or a change to it.
  if (Array.isArray(ev.plan)) {
    s.plan = ev.plan.slice(0, MAX_TASKS).map((p) => ({ t: typeof p?.t === 'string' ? p.t : '', s: STEP_STATUS.has(p?.s) ? p.s : 'pending' }));
  } else if (ev.planStep && s.plan) {
    stepPlan(s.plan, ev.planStep);
  }
  if (ev.plan || ev.planStep) {
    const cur = s.plan?.find((p) => p.s === 'in_progress');
    if (!ev.todo) s.task = cur?.t || null;
  }
  // Task tools: created, started, completed one at a time.
  if (ev.event === 'TaskCreated' && ev.taskId && ev.taskSubject) {
    s.tasks[ev.taskId] = ev.taskSubject;
    s.taskStates[ev.taskId] ??= 'pending';
    const ids = Object.keys(s.tasks);
    if (ids.length > MAX_TASKS) {
      delete s.tasks[ids[0]];
      delete s.taskStates[ids[0]];
    }
  }
  if (ev.event === 'PreToolUse' && ev.tool === 'TaskUpdate') {
    const subject = ev.taskSubject ?? (ev.taskId ? s.tasks[ev.taskId] : undefined);
    if (ev.taskId && STEP_STATUS.has(ev.taskStatus)) s.taskStates[ev.taskId] = ev.taskStatus;
    if (ev.taskStatus === 'in_progress' && subject) s.task = subject;
    if (ev.taskStatus === 'completed' && subject && s.task === subject) s.task = null;
  }
  if (ev.event === 'TaskCompleted') {
    const subject = ev.taskSubject ?? (ev.taskId ? s.tasks[ev.taskId] : undefined);
    if (ev.taskId) s.taskStates[ev.taskId] = 'completed';
    if (subject && s.task === subject) s.task = null;
  }
  // What the whiteboard shows: each step's status, from the list or the task tools.
  s.steps = s.plan ? s.plan.map((p) => p.s) : Object.values(s.taskStates);
}

const MAX_TOOL_KINDS = 40;

/** Count a tool call in this turn (shell commands by kind: "Bash:test"). */
function countTool(s, ev) {
  if (!ev.tool) return;
  const key = ev.tool === 'Bash' && ev.cmd ? `Bash:${ev.cmd}` : ev.tool;
  if (key in s.turnTools || Object.keys(s.turnTools).length < MAX_TOOL_KINDS) s.turnTools[key] = (s.turnTools[key] ?? 0) + 1;
}

// Facts for the daily stats (see apply's `facts`).
let facts = null;

/** A tool result can arrive long after approval. Only subtract a known runtime;
 * an unresolved prompt at shutdown has its own observed interval. */
function endWait(s, w, ts, { closed = false, executionMs } = {}) {
  if (!w?.waiting) return;
  const { since, kind } = w.waiting;
  const elapsed = Math.max(0, ts - since);
  let ms = elapsed;
  if (!closed && kind === 'permission') {
    ms = Number.isFinite(executionMs) && executionMs >= 0 ? Math.max(0, elapsed - executionMs) : null;
  }
  s.waits.count++;
  if (!closed && ms !== null) s.waits.ms += ms;
  facts?.push({ type: 'wait', ms, since, closed, project: s.project ?? null });
  w.waiting = null;
}

function wait(w, kind, ev, ts) {
  if (!w.waiting) {
    w.waiting = { kind, tool: ev.tool ?? w.tool, label: ev.label ?? w.label, cmd: ev.cmd ?? null, risk: ev.risk ?? null, since: ts };
    if (ev.toolUseId) w.waiting.toolUseId = ev.toolUseId;
  }
}

/**
 * Apply a hook event. `out`, when given, collects facts for the daily stats:
 * { type: 'wait', ms, project } when a wait on you ends, { type: 'turn', ms } when a turn does.
 */
export function apply(state, ev, ts, out = null) {
  facts = out;
  try {
    return applyEvent(state, ev, ts);
  } finally {
    facts = null;
  }
}

function applyEvent(state, ev, ts) {
  if (!ev || typeof ev.session !== 'string' || typeof ev.event !== 'string') return state;

  if (ev.event === 'SessionEnd') {
    const s = state.sessions[ev.session];
    if (s) {
      for (const w of [s, ...Object.values(s.subagents)]) endWait(s, w, ts, { closed: true });
      delete state.sessions[ev.session];
    }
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
      endWait(s, s, ts);
      s.turnTools = {};
      // A finished list comes off the whiteboard when the next request starts.
      if (s.steps.length && s.steps.every((x) => x === 'completed')) {
        s.plan = null;
        s.taskStates = {};
        s.steps = [];
      }
      break;

    case 'PreToolUse': {
      const w = target(s, ev, ts);
      if (!w.waiting?.toolUseId || !ev.toolUseId || w.waiting.toolUseId === ev.toolUseId) endWait(s, w, ts);
      countTool(s, ev);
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
      if (w.waiting?.toolUseId && ev.toolUseId && w.waiting.toolUseId !== ev.toolUseId) break;
      if (w.waiting?.tool && ev.tool && w.waiting.tool !== ev.tool) break;
      endWait(s, w, ts, ev);
      w.tool = null;
      w.cmd = null;
      break;
    }

    case 'SubagentStart':
      target(s, ev, ts);
      break;

    case 'SubagentStop':
      if (ev.agent) {
        endWait(s, s.subagents[ev.agent], ts, { closed: true });
        delete s.subagents[ev.agent];
      }
      break;

    case 'Stop':
      s.lastTurnMs = s.turnStart === null ? null : ts - s.turnStart;
      if (s.lastTurnMs !== null) facts?.push({ type: 'turn', ms: s.lastTurnMs });
      s.turnStart = null;
      s.phase = 'idle';
      s.tool = null;
      endWait(s, s, ts);
      break;

    default:
      break;
  }
  markIdle(s, ts);
  return state;
}

/** `idleSince`: when the session last finished working (null while it works),
 *  so every page shows the same: someone idle for long is on its phone. */
function markIdle(s, ts) {
  s.idleSince = s.phase === 'idle' ? (s.idleSince ?? ts) : null;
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
    markIdle(s, ts);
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
