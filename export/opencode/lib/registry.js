'use strict';
// Registers the Bobbin commands, skills and worker with OpenCode. The prompts are the markdown files
// of this package. Nothing here selects an agent or a model: the session keeps its own.
const fs = require('fs');
const path = require('path');
const yaml = require('../generated/lib/vendor/js-yaml.js');

const ROOT = path.join(__dirname, '..');

// A prompt file's frontmatter and body, with {{BOBBIN_ROOT}} as the folder of the package. Forward
// slashes work in every shell, also on Windows.
function readPrompt(root, file) {
  const absolute = root.split(path.sep).join('/');
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
    .split('{{BOBBIN_ROOT}}').join(absolute);
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!match) throw new Error(`no frontmatter in ${file}`);
  return {meta: yaml.load(match[1]), body: match[2].trim()};
}

function markdown(dir) {
  return fs.readdirSync(dir).filter((name) => name.endsWith('.md')).sort();
}

function readCommands(root) {
  return markdown(path.join(root, 'commands')).map((file) => {
    const {meta, body} = readPrompt(root, path.join(root, 'commands', file));
    return {name: `bobbin:${path.basename(file, '.md')}`, description: meta.description, template: body};
  });
}

const fill = (template, args) => template.replaceAll('$ARGUMENTS', () => args.trim());

// The prompt of a Bobbin command that arrives as plain text, or null. `opencode run "/bobbin:run x"`
// sends its message as text and does not run the command.
function expandTyped(text, root = ROOT) {
  const typed = /^\s*\/(bobbin:[a-z]+)(?:\s+([\s\S]*))?$/.exec(text ?? '');
  const command = typed && readCommands(root).find(({name}) => name === typed[1]);
  return command ? fill(command.template, typed[2] ?? '') : null;
}

function inventory(root) {
  const commands = readCommands(root);
  const skills = fs.readdirSync(path.join(root, 'skills')).sort().map((folder) => {
    const file = path.join(root, 'skills', folder, 'SKILL.md');
    const {meta, body} = readPrompt(root, file);
    return {id: meta.name, name: meta.name, description: meta.description, path: file, content: body};
  });
  const agents = markdown(path.join(root, 'agents')).map((file) => {
    const {meta, body} = readPrompt(root, path.join(root, 'agents', file));
    return {id: meta.name, description: meta.description, mode: meta.mode, permissions: meta.permissions, system: body};
  });
  return {commands, skills, agents};
}

async function register(ctx, root = ROOT) {
  const {commands, skills, agents} = inventory(root);

  await ctx.command.transform((draft) => {
    for (const {name, description, template} of commands) {
      draft.add({
        name,
        description,
        // A command of a plugin has no template: it sends its prompt to the session itself.
        execute: ({sessionID, prompt, delivery}) => ctx.session.prompt({
          ...prompt,
          sessionID,
          text: fill(template, prompt.text),
          delivery,
        }),
      });
    }
  });

  await ctx.skill.transform((draft) => {
    for (const skill of skills) draft.add({...skill});
  });

  await ctx.agent.transform((draft) => {
    for (const {id, description, mode, permissions, system} of agents) {
      draft.update(id, (agent) => {
        agent.description = description;
        agent.mode = mode;
        agent.system = system;
        // The last matching rule wins, so these go after the defaults.
        agent.permissions.push(...permissions.map((rule) => ({...rule})));
      });
    }
  });
}

module.exports = {register, expandTyped};
