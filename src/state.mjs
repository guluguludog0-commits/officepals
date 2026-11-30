// The office's view of every Claude Code session, built from hook events.
// Pure: `apply(state, event, ts)` mutates and returns `state`; nothing here does I/O.
//
// A session (the main agent) and each of its sub-agents are "workers":
//   tool     the tool call in flight (null between calls)
//   label    a short label for it (a file name, a host, a query)
//   waiting  null, or { kind: 'permission' | 'question' | 'plan', tool, label, since }
// A session also has a `phase`: 'working' during a turn, 'idle' between turns.

/** Tools that are themselves a request for the user's input. */
export const QUESTION_TOOLS = { AskUserQuestion: 'question', ExitPlanMode: 'plan' };

/** Sessions with no events for this long (and not waiting on you) leave the office. */
export const STALE_MS = 30 * 60_000;

export function createState() {
  return { sessions: {} };
}

function worker(extra = {}) {
  return { tool: null, label: null, waiting: null, ...extra };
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
  switch (ev.event) {
    case 'SessionStart':
      s.phase = 'idle';
      break;

    case 'UserPromptSubmit':
      s.phase = 'working';
      s.waiting = null;
      break;

    case 'PreToolUse': {
      const w = target(s, ev, ts);
      w.waiting = null; // moving on means whatever it waited for was answered
      w.tool = ev.tool ?? null;
      w.label = ev.label ?? null;
      s.phase = 'working';
      const kind = QUESTION_TOOLS[ev.tool];
      if (kind) wait(w, kind, ev, ts);
      break;
    }

    case 'PermissionRequest':
      wait(target(s, ev, ts), 'permission', ev, ts);
      s.phase = 'working';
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
      break;
    }

    case 'SubagentStart':
      target(s, ev, ts);
      break;

    case 'SubagentStop':
      if (ev.agent) delete s.subagents[ev.agent];
      break;

    case 'Stop':
      s.phase = 'idle';
      s.tool = null;
      s.waiting = null;
      break;

    default:
      break;
  }
  return state;
}

/** Drop sessions that have gone quiet, unless they are still waiting on you. */
export function prune(state, now, staleMs = STALE_MS) {
  for (const [id, s] of Object.entries(state.sessions)) {
    const waiting = s.waiting || Object.values(s.subagents).some((a) => a.waiting);
    if (!waiting && now - s.lastSeen > staleMs) delete state.sessions[id];
  }
  return state;
}
