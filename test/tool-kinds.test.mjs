import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { kindOfTool, STAY_KINDS } from '../web/tool-kinds.js';

describe('tool kinds', () => {
  const cases = {
    // seen in real sessions
    mcp__ccd_turn__update_plan: 'note', mcp__ccd_turn__wrap_up: 'sum', mcp__Claude_Browser__preview_eval: 'browse',
    mcp__Claude_Browser__preview_screenshot: 'shot', mcp__Claude_Browser__preview_click: 'browse', mcp__ccd_view__show_pane: 'ui',
    mcp__terminal__run_in_terminal: 'term', mcp__ccd_directory__change_directory: 'ui', mcp__ccd_session_mgmt__list_sessions: 'session',
    SendUserFile: 'file', Skill: 'skill', TaskStop: 'stop', Monitor: 'watch', SendMessage: 'msg', TodoWrite: 'note',
    // common MCP servers
    mcp__github__create_pull_request: 'repo', mcp__postgres__query: 'db', mcp__slack__post_message: 'msg',
    'mcp__context7__get-library-docs': 'docs', mcp__filesystem__read_file: 'files', mcp__sentry__get_issue: 'bugs',
    mcp__figma__get_code: 'design', mcp__playwright__browser_navigate: 'browse', mcp__weird__frobnicate: 'other',
  };
  for (const [tool, kind] of Object.entries(cases)) {
    it(`${tool} → ${kind}`, () => assert.equal(kindOfTool(tool), kind));
  }

  it('leaves the core tools to the page', () => {
    for (const t of ['Read', 'Edit', 'Bash', 'WebSearch', 'Agent', undefined]) assert.equal(kindOfTool(t), null);
  });

  it('keeps bookkeeping in place', () => {
    assert.ok(STAY_KINDS.has(kindOfTool('mcp__ccd_turn__update_plan')));
    assert.ok(!STAY_KINDS.has(kindOfTool('mcp__Claude_Browser__preview_screenshot')));
  });
});
