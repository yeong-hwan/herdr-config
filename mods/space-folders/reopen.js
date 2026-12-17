// Cmd+Shift+T (keys.json: "space-folders.reopen"): reopens the tab closed last, as a new tab in
// the same space, place, name and folder, running `ccv` (the person's Claude alias) and resuming
// the Claude session that tab had. Closing a tab ends its terminals, so this brings back the
// conversation, not the screen. A split pane closed on its own (Cmd+D made it, Cmd+W closed it)
// goes on the same stack and comes back as a split on the right of its tab, or as a tab if its
// tab is gone too.
//
// Every few seconds it notes, for each tab on this computer, where it is and which Claude session
// its terminal runs (hc gives the terminal's foreground pid; Claude writes the session of each pid
// to ~/.claude/sessions/<pid>.json). A noted tab no longer listed was closed.
import { spaces, panes, hc, readTextFile, home, run, openOverlay } from "herdr";
import { sectionIdOf, sectionsOf, setSection } from "./sections.js";

const EVERY = 5000;
const KEEP = 20; // closed tabs remembered, newest last

export class Reopen {
  constructor(cx) {
    this.known = new Map(); // tab id -> { space, index, name, cwd, session }
    this.panes = new Map(); // pane id -> { tab, space, cwd, session }
    this.closed = [];
    this.timer = cx.timer;
    this.note();
    cx.timer.every(EVERY, () => this.note());
  }

  // Tabs that were noted and aren't listed any more go on the closed stack.
  collect() {
    const live = new Set(spaces().filter(w => !w.machine).flatMap(w => (w.tabs ?? []).map(c => c.id)));
    for (const [id, tab] of this.known) {
      if (live.has(id)) continue;
      this.known.delete(id);
      this.closed.push(tab);
    }
    // A pane gone from a tab that's still there was closed by itself; a closed tab covers its panes.
    const livePanes = new Set(panes().map(p => p.pane));
    for (const [id, pane] of this.panes) {
      if (livePanes.has(id)) continue;
      this.panes.delete(id);
      if (live.has(pane.tab)) this.closed.push({ ...pane, split: true });
    }
    if (this.closed.length > KEEP) this.closed.splice(0, this.closed.length - KEEP);
  }

  async note() {
    if (this.noting) return;
    this.noting = true;
    try {
      this.collect();
      const ps = panes();
      for (const w of spaces()) {
        if (w.machine) continue;
        for (const [index, c] of (w.tabs ?? []).entries()) {
          const mine = ps.filter(p => p.tab === c.id && p.terminal);
          const lead = mine.find(p => p.program?.agent) ?? mine[0];
          for (const p of mine) {
            const had = this.panes.get(p.pane);
            this.panes.set(p.pane, { tab: c.id, space: w.id, cwd: p.cwd ?? had?.cwd ?? null,
              session: p.app === "claude-code" ? (await sessionOf(p.terminal)) ?? had?.session ?? null : null });
          }
          const was = this.known.get(c.id);
          this.known.set(c.id, {
            space: w.id, index, name: c.named ? c.name : null, section: sectionIdOf(w.id, c.id),
            cwd: lead?.cwd ?? was?.cwd ?? w.folder ?? null,
            session: lead?.app === "claude-code" ? this.panes.get(lead.pane)?.session ?? was?.session ?? null : null,
          });
        }
      }
    } catch { /* hc or a file read failed: try again next time */ }
    this.noting = false;
  }

  reopen() {
    this.collect();
    const tab = this.closed.pop();
    if (!tab) return;
    const space = spaces().find(w => w.id === tab.space)?.id ?? spaces().find(w => w.active)?.id;
    const before = new Set(spaces().flatMap(w => (w.tabs ?? []).map(c => c.id)));
    const ccv = tab.session ? `ccv --resume ${tab.session}` : "ccv";
    // An interactive zsh, so the alias is there (the launcher doesn't expand aliases).
    const argv = ["/bin/zsh", "-ic", ccv];
    const into = tab.split ? panes().find(p => p.tab === tab.tab) : null;
    if (into) {
      if (!spaces().find(w => w.id === tab.space)?.active) run("space.select", { id: tab.space });
      run("tab.select", { id: tab.tab });
      run("pane.split", { direction: "right", pane: into.pane, argv });
      return;
    }
    run("tab.new", {
      ...(space ? { space } : {}),
      ...(tab.name ? { name: tab.name } : {}),
      ...(tab.cwd ? { folder: tab.cwd } : {}),
      argv,
    });
    // Once it's listed: put it back where it was, and show it.
    let tries = 0;
    const place = () => {
      const made = spaces().find(w => w.id === space)?.tabs?.find(c => !before.has(c.id));
      if (made) {
        // Back in its section, if that's still there.
        setSection(space, made.id, sectionsOf(space).list.some(x => x.id === tab.section) ? tab.section : null);
        if (tab.index != null) run("tab.move", { id: made.id, index: tab.index + 1 });
        if (!spaces().find(w => w.id === space)?.active) run("space.select", { id: space });
        run("tab.select", { id: made.id });
      } else if (++tries < 20) this.timer.after(100, place);
    };
    this.timer.after(100, place);
  }
}

// Cmd+W (keys.json: "space-folders.close"): asks before closing the shown tab.
export function askClose(id = null) {
  const tab = id ? spaces().flatMap(w => w.tabs ?? []).find(c => c.id === id) : spaces().find(w => w.active)?.tabs?.find(c => c.active);
  if (!tab) return;
  const lead = panes().find(p => p.tab === tab.id && p.program?.agent) ?? panes().find(p => p.tab === tab.id);
  const name = tab.named ? tab.name : lead?.title || tab.name;
  openOverlay({ mod: "confirm", kind: "dialog", width: 420, height: 170, props: {
    title: "이 탭을 닫을까요?",
    detail: `"${name}" 탭과 그 안의 터미널(실행 중인 Claude 포함)이 종료됩니다. 닫은 뒤에는 Cmd+Shift+T로 대화를 다시 열 수 있습니다.`,
    command: { name: "tab.close", args: { id: tab.id, confirmed: true } },
  } });
}

// The Claude session a terminal's foreground Claude runs, or null.
async function sessionOf(terminal) {
  const r = await hc(["get", terminal, "--json"]);
  if (r.code !== 0) return null;
  const fg = JSON.parse(r.stdout)?.foreground;
  if (!fg?.pid) return null;
  const text = await readTextFile(`${home()}/.claude/sessions/${fg.pid}.json`);
  const id = text ? JSON.parse(text)?.sessionId : null;
  if (id) return id;
  // Not written (yet): the --resume it was started with, if any.
  const at = (fg.argv ?? []).indexOf("--resume");
  return at >= 0 ? fg.argv[at + 1] ?? null : null;
}
