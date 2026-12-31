# herdr-config

My config for [Herdr](https://herdr.dev), the terminal and coding-agent manager: Chrome-style tab sections, drag and drop, and keyboard navigation for many agent sessions.

[English](README.md) · [한국어](README.ko.md)

## Install

Paste this into Claude Code, Codex or any coding agent that can run shell commands:

```text
Install the Herdr config from https://github.com/yeong-hwan/herdr-config into ~/.config/herdr-app.
1. If ~/.config/herdr-app exists, move it to ~/.config/herdr-app.bak-<date> first. Don't delete anything.
2. Clone the repo into ~/.config/herdr-app.
3. Read README.md. Tell me which parts assume the author's setup (see "Before you use it")
   and what to change for mine.
4. If Herdr is running, run `herdr-app check mods/space-folders`, `herdr-app check mods/sheet-tabs-edited`
   and `herdr-app status`, and report any errors.
5. Tell me to pick the `main-folders` layout (Cmd+Shift+L).
```

<details>
<summary>Or install by hand</summary>

```sh
mv ~/.config/herdr-app ~/.config/herdr-app.bak   # back up your config
git clone https://github.com/yeong-hwan/herdr-config ~/.config/herdr-app
```

Then pick the `main-folders` layout in Herdr (Cmd+Shift+L).

</details>

## Keys

| Key | Action |
| --- | --- |
| `Cmd+1…9` | Go to the n-th tab |
| `Ctrl+1…9` | Go to the n-th section, at the tab you last viewed there |
| `Cmd+Opt+←/→` | Previous / next tab |
| `Cmd+Z` / `Cmd+Shift+Z` | Back / forward through tab history |
| `Cmd+J` | Next agent that needs you: waiting for input first, then finished |
| `Cmd+N` | New section |
| `Cmd+W` | Close the focused split pane; on the last pane, ask before closing the tab |
| `Cmd+Shift+T` | Reopen the last closed tab or split pane, with its Claude Code session |
| ``Ctrl+` `` or `Shift+Tab` | Switch to the next machine |

These keys work in the `main-folders` layout. `Shift+Tab` no longer reaches the terminal, so Claude Code can't use it to cycle permission modes.

## Features

- **Sections.** Group tabs into named, colored sections, like Chrome tab groups. The top bar opens only the active section; the others fold into chips that show a dot when an agent needs you.
- **Drag and drop.** Reorder tabs and whole sections in the top bar and the sidebar. Drop a tab on a folded section to move it there. Tabs snap into place.
- **Machines.** The sidebar shows machine → section → session. Add other machines over ssh with `hc machine add`.
- **Agents list.** Agents grouped by status (Working, Idle, Done).
- **Quiet notifications.** No toast when an agent finishes; toasts for agents that need input still show.
- **Copy with Cmd+C.** Selecting text no longer copies it on its own.

## Before you use it

Some parts assume my setup:

- **Reopen** runs `ccv`, my zsh alias for Claude Code. Change it in `mods/space-folders/reopen.js`.
- **Font** is D2Coding 13 (`settings.json`), and the theme `themes/cmux.json` matches my Ghostty colors.
- **Subagent counts** (`+2` on an Agents row) need Claude Code to call `hooks/subagents.sh` on `SubagentStart` and `SubagentStop` (in `~/.claude/settings.json`).
- **Machines** you add with `hc machine add` stay on your computer; none are stored here.

Built against Herdr 0.1.2x. Mods may need updates when Herdr changes. Every change is logged, in Korean, in `AGENTS.local.md`.

## Credits

`mods/space-folders` and `layouts/main-folders.json` started from [herdr-space-folders](https://github.com/jankeesvw/herdr-space-folders) by jankeesvw (MIT License).
