#!/bin/zsh -l
cd "$(dirname "$0")"
[ -s "$HOME/.nvm/nvm.sh" ] && { . "$HOME/.nvm/nvm.sh"; nvm use >/dev/null 2>&1; }
command -v node >/dev/null || { echo "Install Node 24 from https://nodejs.org"; read -r; exit 1; }
node scripts/start.mjs || read -r
