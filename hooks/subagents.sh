#!/bin/sh
# Claude Code SubagentStart/SubagentStop hook: keeps one file per running subagent under
# ~/.config/herdr-app/.subagents/<Herdr terminal>/ (content: its type), for the Agents list to count.
[ -n "$HC_TERMINAL_ID" ] || exit 0
exec python3 -c '
import json, os, sys
d = json.load(sys.stdin)
dir = os.path.join(os.path.dirname(os.path.dirname(os.path.realpath(sys.argv[1]))), ".subagents", os.environ["HC_TERMINAL_ID"])
aid = str(d.get("agent_id") or "")
if not aid: sys.exit(0)
f = os.path.join(dir, aid.replace("/", "_"))
if d.get("hook_event_name") == "SubagentStart":
    os.makedirs(dir, exist_ok=True); open(f, "w").write(d.get("agent_type") or "agent")
elif os.path.exists(f): os.remove(f)
' "$0"
