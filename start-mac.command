#!/bin/bash
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null; then echo "Node.js is not installed yet. Get it from https://nodejs.org then run this again."; open https://nodejs.org; read -r -p "Press Enter to close"; exit 1; fi
[ -d node_modules ] || npm install
(sleep 2; open http://localhost:8080/status) &
echo "Ward Nine is starting. Keep this window open while you play."
export OWNER_KEY="${OWNER_KEY:-$(node owner-key.mjs)}"
echo "Your owner key is in the file data/owner-key.txt. Do not share it."
node server/server.js
