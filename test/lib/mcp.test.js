'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseToolName, isAllowed, formatEntries, permissionRules } = require('../../plugin/lib/mcp.js');

test('@worker-mcp.config server entry allows every tool of that server', () => {
  const entries = [{ server: 'context7', tool: null }];
  assert.equal(isAllowed(entries, 'mcp__context7__query-docs'), true);
  assert.equal(isAllowed(entries, 'mcp__context7__resolve-library-id'), true);
  assert.equal(isAllowed(entries, 'mcp__github__get_issue'), false);
});

test('@worker-mcp.config tool entry allows exactly that tool', () => {
  const entries = [{ server: 'github', tool: 'get_file_contents' }];
  assert.equal(isAllowed(entries, 'mcp__github__get_file_contents'), true);
  assert.equal(isAllowed(entries, 'mcp__github__get_issue'), false);
});

test('@worker-mcp.config no entries blocks every MCP call', () => {
  assert.equal(isAllowed([], 'mcp__context7__query-docs'), false);
  assert.equal(isAllowed(undefined, 'mcp__context7__query-docs'), false);
});

test('@worker-mcp.config non-MCP names are not allowed and do not parse', () => {
  const entries = [{ server: 'Read', tool: null }];
  assert.equal(parseToolName('Read'), null);
  assert.equal(parseToolName('mcp__'), null);
  assert.equal(parseToolName('mcp__server'), null);
  assert.equal(isAllowed(entries, 'Read'), false);
});

test('@worker-mcp.config server names with _ and - parse at the first double underscore', () => {
  assert.deepEqual(parseToolName('mcp__plugin_playwright_playwright__browser_click'), { server: 'plugin_playwright_playwright', tool: 'browser_click' });
  assert.deepEqual(parseToolName('mcp__my-docs__search-pages'), { server: 'my-docs', tool: 'search-pages' });
  const entries = [{ server: 'plugin_playwright_playwright', tool: null }, { server: 'my-docs', tool: 'search-pages' }];
  assert.equal(isAllowed(entries, 'mcp__plugin_playwright_playwright__browser_click'), true);
  assert.equal(isAllowed(entries, 'mcp__my-docs__search-pages'), true);
  assert.equal(isAllowed(entries, 'mcp__my-docs__other'), false);
  assert.equal(isAllowed(entries, 'mcp__plugin_playwright__browser_click'), false);
});

test('@worker-mcp.config formatEntries and permissionRules', () => {
  const entries = [{ server: 'context7', tool: null }, { server: 'github', tool: 'get_file_contents' }];
  assert.deepEqual(formatEntries(entries), ['context7', 'github/get_file_contents']);
  assert.deepEqual(permissionRules(entries), ['mcp__context7', 'mcp__github__get_file_contents']);
  assert.deepEqual(formatEntries([]), []);
  assert.deepEqual(permissionRules([]), []);
});
