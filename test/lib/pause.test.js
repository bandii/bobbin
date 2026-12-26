'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {KEEP, pauseLine, isPauseLine} = require('../../plugin/lib/pause.js');

const PLAN = 'Safe to compact: the plan is written. Continue with /bobbin:go add-upload';
const REVIEW = 'Safe to compact: the epic is ready for review. Continue with /bobbin:go add-upload';

test('@compact-between-steps each step has its line', () => {
  assert.equal(pauseLine('commit', 'add-upload', true), PLAN);
  assert.equal(pauseLine('review', 'add-upload', true), REVIEW);
  assert.equal(pauseLine('commit', 'add-upload'), PLAN);
  for (const other of ['propose', 'config', 'stories', 'run', 'archive', 'archive-blocked', 'toString', null]) {
    assert.equal(pauseLine(other, 'add-upload', true), null, String(other));
  }
  assert.ok(isPauseLine(PLAN));
  assert.ok(isPauseLine(REVIEW));
});

test('@compact-between-steps only the last line counts', () => {
  assert.ok(isPauseLine(`The diff is above.\n\n${PLAN}`));
  assert.equal(isPauseLine(`The line is:\n${PLAN}\nIt comes at the end.`), false);
  assert.equal(isPauseLine(`The line "${PLAN}" comes at the end.`), false);
  assert.equal(isPauseLine(`${PLAN} after the commit.`), false);
  assert.equal(isPauseLine(''), false);
  assert.equal(isPauseLine(undefined), false);
  // empty lines after it
  assert.ok(isPauseLine(`${PLAN}\n\n  \n`));
  assert.ok(isPauseLine(`Done.\r\n${REVIEW}\r\n\r\n`));
  // Markdown marks around it
  const command = '/bobbin:go add-upload';
  for (const marked of [
    `**${PLAN}**`,
    `_${PLAN}_`,
    `\`${PLAN}\``,
    `> ${PLAN}`,
    `- ${PLAN}`,
    `### ${PLAN}`,
    PLAN.replace(command, `\`${command}\``),
    `\`\`\`text\n${PLAN}\n\`\`\`\n`,
    `${PLAN}\n\n---`,
  ]) {
    assert.ok(isPauseLine(marked), marked);
  }
});

test('@compact-between-steps the short line asks for no compaction', () => {
  for (const s of ['commit', 'review']) {
    const line = pauseLine(s, 'add-upload', false);
    assert.equal(line, 'Continue with /bobbin:go add-upload');
    assert.equal(isPauseLine(line), false);
  }
});

test('@compact-between-steps the list of what to keep names what git does not record', () => {
  for (const part of ['change name', 'attempts', 'failure notes', 'held stories', 'worker limit', 'locked', 'fix counter', 'next command']) {
    assert.ok(KEEP.includes(part), part);
  }
});
