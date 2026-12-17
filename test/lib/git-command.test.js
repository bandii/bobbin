'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { findBlockedGit, parseCommands } = require('../../plugin/lib/git-command.js');

const blocked = (cmd) => {
  const r = findBlockedGit(cmd);
  return r && r.subcommand;
};

test('@hooks.worker-guard Worker commits: a commit inside cd && add && commit is found', () => {
  assert.equal(blocked('cd /repo/.bobbin/worktrees/a.b && git add -A && git commit -m x'), 'commit');
});

test('@hooks.worker-guard Read-only git is allowed', () => {
  for (const c of ['git status', 'git diff', 'git log --oneline -5', 'git show HEAD', 'git add -A', 'git rev-parse HEAD']) {
    assert.equal(blocked(c), null, c);
  }
});

test('@hooks.worker-guard every listed subcommand is blocked', () => {
  for (const sub of ['commit', 'push', 'pull', 'merge', 'rebase', 'reset', 'cherry-pick', 'revert', 'am', 'stash',
    'update-ref', 'tag', 'switch', 'worktree']) {
    assert.equal(blocked(`git ${sub} x`), sub, sub);
  }
  assert.equal(blocked('git stash'), 'stash');
});

test('@hooks.worker-guard Git with global options is still checked', () => {
  assert.equal(blocked('git -C /repo/.bobbin/worktrees/a.b -c user.name=x rebase main'), 'rebase');
  assert.equal(blocked('git --no-pager --git-dir=/x/.git push'), 'push');
  assert.equal(blocked('git.exe -C C:/x push'), 'push');
  assert.equal(blocked('"/c/Program Files/Git/cmd/git.exe" commit -m x'), 'commit');
  assert.equal(blocked('git -C /x status'), null);
});

test('@hooks.worker-guard Restore files is allowed, switching branches is blocked', () => {
  assert.equal(blocked('git checkout -- src/a.js'), null);
  assert.equal(blocked('git checkout HEAD -- src/a.js'), null);
  assert.equal(blocked('git restore src/a.js'), null);
  assert.equal(blocked('git checkout main'), 'checkout');
  assert.equal(blocked('git checkout -b other'), 'checkout');
  assert.equal(blocked('git checkout src/a.js'), 'checkout');
});

test('@hooks.worker-guard branch is blocked only with delete, move, copy or force flags', () => {
  assert.equal(blocked('git branch --show-current'), null);
  assert.equal(blocked('git branch -a'), null);
  assert.equal(blocked('git branch -vv'), null);
  assert.equal(blocked('git branch -D bobbin-story/x'), 'branch');
  assert.equal(blocked('git branch -d x'), 'branch');
  assert.equal(blocked('git branch -m a b'), 'branch');
  assert.equal(blocked('git branch --delete x'), 'branch');
  assert.equal(blocked('git branch -f main HEAD~1'), 'branch');
});

test('@hooks.worker-guard Nested shell and command substitution are followed', () => {
  assert.equal(blocked('bash -c "git push origin HEAD"'), 'push');
  assert.equal(blocked("sh -lc 'cd /x && git commit -am y'"), 'commit');
  assert.equal(blocked('cmd /c git tag v1'), 'tag');
  assert.equal(blocked('echo $(git commit -m x)'), 'commit');
  assert.equal(blocked('echo `git reset --hard`'), 'reset');
  assert.equal(blocked('echo "$(git stash)"'), 'stash');
  assert.equal(blocked('echo $(git rev-parse HEAD)'), null);
});

test('@hooks.worker-guard wrappers and separators do not hide git', () => {
  assert.equal(blocked('env GIT_X=1 git commit -m x'), 'commit');
  assert.equal(blocked('GIT_AUTHOR_NAME=x git commit -m y'), 'commit');
  assert.equal(blocked('echo v1 | xargs git tag'), 'tag');
  assert.equal(blocked('xargs -I {} git tag {}'), 'tag');
  assert.equal(blocked('npm test; git push'), 'push');
  assert.equal(blocked('npm test || git reset --hard'), 'reset');
  assert.equal(blocked('npm test & git merge x'), 'merge');
  assert.equal(blocked('npm test\ngit rebase main'), 'rebase');
  assert.equal(blocked('(cd x && git commit -m y)'), 'commit');
  assert.equal(blocked('time nohup git push'), 'push');
  assert.equal(blocked('command git push'), 'push');
  assert.equal(blocked('command -v git'), null);
  assert.equal(blocked('git status 2>&1 | head -5'), null);
  assert.equal(blocked('git log > out.txt && git commit -m x'), 'commit');
});

test('@hooks.worker-guard Text mentioning git is not a git command', () => {
  assert.equal(blocked('grep -n "git commit" docs/design.md'), null);
  assert.equal(blocked("echo 'git push' > notes.txt"), null);
  assert.equal(blocked('# git commit later\nnpm test'), null);
  assert.equal(blocked('node -e "console.log(1)" git commit'), null);
});

test('@hooks.worker-guard a heredoc body is not read as commands', () => {
  const cmd = "cat > README.md <<'EOF'\nRun these:\ngit commit -m x\ngit push\nEOF\nnpm test";
  assert.equal(blocked(cmd), null);
  assert.equal(blocked('cat <<EOF\ngit commit\nEOF\ngit push'), 'push');
  assert.equal(blocked('cat <<-EOF\n\tgit commit\n\tEOF\nls'), null);
});

test('@hooks.worker-guard the segment is reported for the message', () => {
  assert.deepEqual(findBlockedGit('cd /x && git -C /y commit -m "a b"'), { subcommand: 'commit', segment: 'git -C /y commit -m a b' });
  assert.deepEqual(parseCommands('a "b c" d; e'), [['a', 'b c', 'd'], ['e']]);
});
