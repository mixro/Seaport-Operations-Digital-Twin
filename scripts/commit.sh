#!/bin/sh
# scripts/commit.sh "Message": commits everything with the co-author lines and pushes to development.
set -e
[ "$(git branch --show-current)" = development ] || { echo "not on development"; exit 1; }
git add -A
printf '%s\n\nCo-Authored-By: mixro <josephchongola43@gmail.com>\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01AGm96LxSSqhcTKUnPVrEXz\n' "$1" | git commit -q -F -
git push -q origin development && git log --oneline -1
