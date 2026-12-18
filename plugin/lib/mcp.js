'use strict';
// MCP allow-list helpers for workers. Entries come from the validated `mcp` setting of
// bobbin.yaml as [{ server, tool }]; `tool` is null for a server entry (every tool of it).
// Claude Code names MCP tools `mcp__<server>__<tool>`.

const PREFIX = 'mcp__';

// { server, tool } for an MCP tool name, or null for any other name. The server name ends at
// the first "__"; it may hold single "_" and "-", and so may the tool name.
function parseToolName(name) {
  if (typeof name !== 'string' || !name.startsWith(PREFIX)) return null;
  const rest = name.slice(PREFIX.length);
  const at = rest.indexOf('__');
  if (at <= 0 || at + 2 >= rest.length) return null;
  return { server: rest.slice(0, at), tool: rest.slice(at + 2) };
}

// True when an entry allows the MCP tool. Non-MCP names are never allowed here.
function isAllowed(entries, toolName) {
  const parsed = parseToolName(toolName);
  if (!parsed || !Array.isArray(entries)) return false;
  return entries.some((e) => e.server === parsed.server && (e.tool === null || e.tool === parsed.tool));
}

// Entries in the form written in bobbin.yaml: "context7", "github/get_file_contents".
function formatEntries(entries) {
  return (entries || []).map((e) => (e.tool === null ? e.server : `${e.server}/${e.tool}`));
}

// Claude Code permission rules: "mcp__<server>" or "mcp__<server>__<tool>".
function permissionRules(entries) {
  return (entries || []).map((e) => (e.tool === null ? `${PREFIX}${e.server}` : `${PREFIX}${e.server}__${e.tool}`));
}

module.exports = { parseToolName, isAllowed, formatEntries, permissionRules };
