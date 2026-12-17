# herdr-config

[한국어](README.ko.md)

My config for the [Herdr](https://herdr.dev) desktop app, the terminal and coding-agent manager. It lives in `~/.config/herdr-app`.

The main layout is `main-folders`. It started from [herdr-space-folders](https://github.com/jankeesvw/herdr-space-folders) by jankeesvw and adds Chrome-style tab sections, drag and drop, and keyboard navigation.

## Highlights

- **Sections (tab groups).** Group tabs into named, colored sections, like Chrome tab groups.
  - Only the active section is open in the top bar. The others fold into colored chips with a tab count, and a status dot when an agent needs you or has finished.
  - In the sidebar, each section is a card with a color strip.
- **Drag and drop.**
  - Reorder tabs in the top bar and in the sidebar.
  - Drag a tab onto a folded section: the section opens so you can drop the tab there.
  - Drag a whole section by its name chip.
  - The dragged tab snaps into place when it gets close to a slot.
- **Machine → section → session.** The sidebar shows the current machine's sections and tabs, without the space level. Other machines are added over ssh with `hc machine add`.
- **Agents list.** Grouped by status (Working / Idle / Done) with color strips and tab numbers, styled to match the sessions list.
- **Reopen closed tabs.** Cmd+Shift+T reopens a closed tab, or a closed split pane, and resumes its Claude Code session.
- **Quiet notifications.** The `quiet-toast` mod hides the "agent finished" toast. Toasts for agents that need input still show.
- **Theme.** `themes/cmux.json` matches my Ghostty colors, with D2Coding 13.

## Keys (layout `main-folders`)

| Key | Action |
| --- | --- |
| Cmd+1…9 | Go to the n-th tab of the current space; a missing tab does nothing |
| Ctrl+1…9 | Go to the n-th section, at the tab you last viewed there |
| Cmd+Opt+arrows | Previous / next tab, in sidebar order |
| Cmd+Z / Cmd+Shift+Z | Back / forward through tab history |
| Cmd+J | Next agent that needs you: blocked first, then done |
| Cmd+N | New section, after you give it a name |
| Cmd+W | Close the focused split pane; on the last pane, ask before closing the tab |
| Cmd+Shift+T | Reopen the last closed tab or split pane |
| Ctrl+\` or Shift+Tab | Switch to the next machine |

Shift+Tab is taken from the terminal, so Claude Code can no longer use it to cycle permission modes.

## Layout of this repo

| Path | What it is |
| --- | --- |
| `layouts/main-folders.json` | The main layout |
| `mods/space-folders/` | Sidebar: sessions, sections, agents, the command handlers for the keys above |
| `mods/sheet-tabs-edited/` | Top tab bar with sections and drag (a modified copy of Herdr's `sheet-tabs`) |
| `mods/quiet-toast/` | Notification mod |
| `keys.json` | Key bindings |
| `settings.json` | App settings (theme, font, `copy_on_select: false`, …) |
| `themes/` | Color themes |
| `AGENTS.local.md` | Dated notes on every change (in Korean) |

The other mods and layouts are Herdr's shipped ones, kept as they are. Files the app writes by itself, such as `AGENTS.md`, `*.d.ts`, `data/` and `shared.json`, are listed in `.gitignore`.

## Install

### Ask your coding agent

Paste this into Claude Code, Codex or any coding agent that can run shell commands:

```text
Install the Herdr config from https://github.com/yeong-hwan/herdr-config into ~/.config/herdr-app.
1. If ~/.config/herdr-app exists, move it to ~/.config/herdr-app.bak-<date> first. Don't delete anything.
2. Clone the repo into ~/.config/herdr-app.
3. Read README.md and AGENTS.local.md. Tell me which parts assume the author's setup
   (the `ccv` alias, the D2Coding font, machines added with `hc machine add`) and what to change for mine.
4. If Herdr is running, run `herdr-app check mods/space-folders`, `herdr-app check mods/sheet-tabs-edited`
   and `herdr-app status`, and report any errors.
5. Tell me to pick the `main-folders` layout (Cmd+Shift+L).
```

### By hand

```sh
# back up your own config first
mv ~/.config/herdr-app ~/.config/herdr-app.bak
git clone https://github.com/yeong-hwan/herdr-config ~/.config/herdr-app
```

Then pick the `main-folders` layout in Herdr (Cmd+Shift+L).

Some parts assume my own setup:
- Reopen runs `ccv`, my zsh alias for Claude Code.
- The theme and font settings expect D2Coding.
- Machine switching needs machines added with `hc machine add`; nothing machine-specific is stored here.

Built against Herdr 0.1.2x. Mods may need updates when Herdr changes.

## Credits

`mods/space-folders` and `layouts/main-folders.json` started from [herdr-space-folders](https://github.com/jankeesvw/herdr-space-folders) by jankeesvw (MIT License).
