#!/bin/sh
# Bobbin installer bootstrap for macOS and Linux (POSIX sh).
# Makes sure Git and Node.js are present, then hands over to install.js, which checks and installs
# everything else. Options: --check (only report, change nothing), --yes (do not ask),
# --host claude|opencode|both (read by install.js).

set -u

ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
CHECK=0
YES=0
# A wrong --host value stops here, before anything is installed.
bad_host() {
  echo "Invalid --host value. Use --host claude, --host opencode or --host both. Nothing was changed."
  exit 2
}
previous=""
for arg in "$@"; do
  if [ "$previous" = --host ]; then
    case "$arg" in claude|opencode|both) ;; *) bad_host ;; esac
  fi
  previous=$arg
  case "$arg" in
    --check) CHECK=1 ;;
    --yes|-y) YES=1 ;;
  esac
done
[ "$previous" != --host ] || bad_host

MIN_NODE=$(sed -n 's/.*"node"[[:space:]]*:[[:space:]]*"\([0-9.]*\)".*/\1/p' "$ROOT/plugin/tested-versions.json")
NODE_URL="https://nodejs.org/en/download"
PROBLEMS=""

add_problem() {
  PROBLEMS="$PROBLEMS
  x $1"
}

# version_ge A B: true when A >= B (major.minor.patch)
version_ge() {
  awk -v a="$1" -v b="$2" 'BEGIN {
    split(a, x, "."); split(b, y, ".")
    for (i = 1; i <= 3; i++) {
      if ((x[i] + 0) > (y[i] + 0)) exit 0
      if ((x[i] + 0) < (y[i] + 0)) exit 1
    }
    exit 0
  }'
}

node_version() {
  command -v node >/dev/null 2>&1 || return 0
  node --version 2>/dev/null | sed 's/^v//'
}

SUDO=""
if [ "$(id -u 2>/dev/null || echo 0)" != "0" ] && command -v sudo >/dev/null 2>&1; then
  SUDO="sudo "
fi

PM=""
case "$(uname -s)" in
  Darwin) command -v brew >/dev/null 2>&1 && PM=brew ;;
  Linux)
    if command -v apt-get >/dev/null 2>&1; then PM=apt
    elif command -v dnf >/dev/null 2>&1; then PM=dnf
    fi ;;
esac

# pm_command git|node|node-upgrade: the install command for this machine, empty when unknown
pm_command() {
  case "$PM:$1" in
    brew:git) echo "brew install git" ;;
    brew:node) echo "brew install node" ;;
    brew:node-upgrade) echo "brew upgrade node" ;;
    apt:git) echo "${SUDO}apt-get install -y git" ;;
    apt:node|apt:node-upgrade) echo "${SUDO}apt-get install -y nodejs npm" ;;
    dnf:git) echo "${SUDO}dnf install -y git" ;;
    dnf:node|dnf:node-upgrade) echo "${SUDO}dnf install -y nodejs npm" ;;
  esac
}

# install_item LABEL WHAT: show the command, ask, run it. Commands are this script's own constants.
install_item() {
  cmd=$(pm_command "$2")
  if [ -z "$cmd" ]; then
    echo "$1 is needed, and no known package manager (brew, apt-get, dnf) was found."
    echo "  Install $1 by hand; continuing with the remaining checks."
    return 0
  fi
  echo "$1 is needed. Command:"
  echo "  $cmd"
  [ "$CHECK" = 1 ] && return 0
  if [ "$YES" != 1 ]; then
    printf 'Run it? [y/N] '
    answer=""
    if [ -r /dev/tty ]; then read -r answer </dev/tty || answer=""; fi
    case "$answer" in y|Y|yes|YES) ;; *) echo "  skipped"; return 0 ;; esac
  fi
  echo "> $cmd"
  sh -c "$cmd" || echo "FAILED (exit code $?): $cmd"
  hash -r 2>/dev/null || true
}

# Git
if ! command -v git >/dev/null 2>&1; then
  install_item "Git" git
fi
command -v git >/dev/null 2>&1 || add_problem "Git: missing. Install it from https://git-scm.com/downloads"

# Node.js
NODE=$(node_version)
if [ -z "$NODE" ]; then
  install_item "Node.js $MIN_NODE or newer" node
elif ! version_ge "$NODE" "$MIN_NODE"; then
  echo "Node.js $NODE is older than $MIN_NODE."
  install_item "Node.js $MIN_NODE or newer" node-upgrade
fi
NODE=$(node_version)

if [ -z "$NODE" ] || ! version_ge "$NODE" "$MIN_NODE"; then
  if [ -z "$NODE" ]; then found="missing"; else found="too old ($NODE)"; fi
  add_problem "Node.js: $found, need $MIN_NODE or newer. Your package manager's Node.js may be too old; get a current one from $NODE_URL"
  bar="================================================================"
  echo ""
  echo "$bar"
  echo "!!! MISSING OR WRONG - Bobbin is NOT ready !!!"
  echo "$bar"
  echo "${PROBLEMS#?}"
  echo "  The remaining checks need Node.js; run this script again once it is installed."
  echo "$bar"
  exit 1
fi

exec node "$ROOT/install/install.js" "$@"
