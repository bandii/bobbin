'use strict';
// Reads the stories of a change's tasks.md. Each `##` group is one story; the plain lines
// `Story:`, `Paths:`, `Depends:` and `Acceptance:` under the heading describe it and the
// checkbox lines are its work. This reports what it finds and does not judge it: the story
// validator, the conductor and the hooks apply the rules on top of this one reader.

const KEY_LINE = /^(Story|Paths|Depends|Acceptance):\s*(.*)$/i;
const HEADING = /^##\s+(.*?)\s*$/;
const CHECKBOX = /^\s*[-*+]\s+\[([^\]]*)\]\s?(.*)$/;
const TASK_NUMBER = /^(\d+(?:\.\d+)*)\.?\s+(.*)$/;
const GROUP_NUMBER = /^(\d+)\.?\s+(.*)$/;

function splitList(value) {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseCheckbox(line, lineNo) {
  const m = CHECKBOX.exec(line);
  if (!m) return null;
  const text = m[2].trim();
  const num = TASK_NUMBER.exec(text);
  return {
    line: lineNo,
    done: m[1].trim().toLowerCase() === 'x',
    number: num ? num[1] : null,
    text: num ? num[2] : text,
  };
}

function parseStories(changeName, markdown) {
  const lines = String(markdown).split(/\r?\n/);
  const groups = [];
  const outside = [];
  let fence = false;
  let group = null;

  lines.forEach((raw, i) => {
    const lineNo = i + 1;
    if (/^\s*(```|~~~)/.test(raw)) fence = !fence;
    if (fence) return;

    const h = HEADING.exec(raw);
    if (h) {
      const num = GROUP_NUMBER.exec(h[1]);
      group = {
        heading: h[1],
        number: num ? num[1] : null,
        title: num ? num[2] : h[1],
        line: lineNo,
        key: null,
        paths: null,
        depends: [],
        acceptance: null,
        tasks: [],
        unknownLines: [],
      };
      groups.push(group);
      return;
    }
    if (/^#\s/.test(raw)) {
      group = null; // a new top-level heading ends the current group
      return;
    }

    const box = parseCheckbox(raw, lineNo);
    if (box) {
      if (group) group.tasks.push(box);
      else outside.push(box);
      return;
    }

    if (!group || group.tasks.length) return;
    const k = KEY_LINE.exec(raw.trim());
    if (!k) {
      if (raw.trim()) group.unknownLines.push({ line: lineNo, text: raw.trim() });
      return;
    }
    const name = k[1].toLowerCase();
    const value = k[2].trim();
    if (name === 'story') group.key = value;
    else if (name === 'paths') group.paths = splitList(value);
    else if (name === 'depends') group.depends = splitList(value);
    else if (name === 'acceptance') group.acceptance = value;
  });

  const single = groups.length === 1;
  for (const g of groups) {
    if (g.key) g.id = `${changeName}.${g.key}`;
    else g.id = single ? changeName : null;
  }
  return { change: changeName, stories: groups, outside };
}

module.exports = { parseStories };
