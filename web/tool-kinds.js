// What a tool call is for, by its name: the office uses the kind to pick a
// label and a place. Shared by the page and the tests.
//
// MCP tools arrive as mcp__<server>__<tool>; they're matched on "server tool",
// first hit wins. Built-in tools the page doesn't already know are listed.

/** Built-in tools by kind. */
export const BUILTIN_KIND = {
  TodoWrite: 'note', TaskCreate: 'note', TaskUpdate: 'note', TaskList: 'note', TaskGet: 'note', EnterPlanMode: 'note',
  CronCreate: 'note', CronDelete: 'note', ScheduleWakeup: 'note', SendMessage: 'msg', SendUserFile: 'file',
  Skill: 'skill', ToolSearch: 'skill', TaskStop: 'stop', KillShell: 'stop', KillBash: 'stop', Monitor: 'watch',
};

export const MCP_KINDS = [
  [/wrap_?up|summar/, 'sum'],
  [/update_plan|todo|task|plan\b|chapter|schedul|cron|reminder/, 'note'],
  [/screenshot/, 'shot'],
  [/browser|playwright|puppeteer|preview|chrome|webpage|navigate/, 'browse'],
  [/sentry|bugsnag|rollbar|datadog|crash/, 'bugs'],
  [/github|gitlab|bitbucket|pull_?request|issue/, 'repo'],
  [/postgres|mysql|sqlite|\bsql|supabase|database|\bdb\b|mongo|redis|bigquery|snowflake|clickhouse/, 'db'],
  [/slack|discord|telegram|gmail|email|\bmail|message|notify/, 'msg'],
  [/terminal|shell|\bexec|command|bash/, 'term'],
  [/figma|sketch|canva|design/, 'design'],
  [/context7|docs|documentation|search|fetch|\bweb|exa\b|tavily|brave|perplexity|wiki/, 'docs'],
  [/notion|linear|jira|asana|trello|calendar/, 'note'],
  [/memory|knowledge|filesystem|\bfile/, 'files'],
  [/view|window|pane|layout|editor|reveal|directory|sidebar/, 'ui'],
  [/session/, 'session'],
];

/** Quick bookkeeping: changes the label only, nobody walks anywhere. */
export const STAY_KINDS = new Set(['note', 'sum', 'ui', 'session']);

/** The kind of a tool: listed built-ins and every MCP tool ('other' when
 *  nothing matches); null for the core tools the page handles itself. */
export function kindOfTool(tool) {
  if (BUILTIN_KIND[tool]) return BUILTIN_KIND[tool];
  if (typeof tool !== 'string' || !tool.startsWith('mcp__')) return null;
  const [, server = '', name = ''] = tool.split('__');
  const hay = `${server} ${name}`.toLowerCase();
  return MCP_KINDS.find(([re]) => re.test(hay))?.[1] ?? 'other';
}
