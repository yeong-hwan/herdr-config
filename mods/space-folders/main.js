import { View, div, image } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { agents, checking, focused, keys, layout, machines, nextCommand, openOverlay, panes, props, run, setShared, shared, spaces, theme, updates, window } from "herdr";
import { AgentList, groupedBySpace } from "./agents.js";
import { MOD, machineOff } from "./folders.js";
import { SidebarMenu, formatShortcut, icon } from "./menus.js";
import { SpaceList } from "./spaces.js";
import { Reopen, askClose } from "./reopen.js";
import { SectionKeeper, SectionMenu, SectionEdit, openSectionEdit, goSection, groups } from "./sections.js";
import { SIDEBAR, DEFAULT_SIDEBAR_WIDTH, expanded, findNode, sidebarMode, rememberWidth, toggleSidebar } from "./sidebar.js";
import { FolderMenu, FolderEdit } from "./folder-views.js";
import { folders, folderOf, agentShown, HERE_ONLY } from "./folders.js";
import { MachineFilter, cycleFilter, filterName } from "./machine-filter.js";
import { syncSections } from "./section-sync.js";

export default class SheetSide extends View {
  init(_props, cx) {
    const options = props();
    // As an overlay of the list: a folder's menu, or the dialog editing one.
    if (options?.folderMenu) { this.menu = new FolderMenu(options, cx); return; }
    if (options?.edit) { this.menu = new FolderEdit(options, cx); return; }
    if (options?.filterMenu) { this.menu = new MachineFilter(options, cx); return; }
    if (options?.menu) { this.menu = new SidebarMenu(options, cx); return; }
    if (options?.sectionMenu) { this.menu = new SectionMenu(options, cx); return; }
    if (options?.sectionEdit) { this.menu = new SectionEdit(options, cx); return; }
    this.part = options?.part ?? "spaces";
    const persist = !checking();
    if (this.part === "spaces") {
      this.spaces = new SpaceList(cx, persist);
      this.scroll = ScrollHandle.new();
      // "space-folders.next" and ".prev" in keys.json: the next space down the list as it shows,
      // where Herdr's own space.next goes by its own order, which folders don't change.
      if (persist) this.reopen = new Reopen(cx);
      if (persist) this.sections = new SectionKeeper();
      if (persist) syncSections(cx);
      if (persist) cx.spawn(async (cx) => {
        for (;;) {
          const c = String(await nextCommand()).split(".").pop();
          if (c === "next" || c === "prev") this.spaces.step(c === "next" ? 1 : -1);
          else if (c === "reopen") this.reopen.reopen();
          else if (c === "back") this.sections?.back();
          // Cmd+J: the next agent waiting on you (needs input first, then finished), round and round.
          else if (c === "waiting") {
            const rank = a => a.status === "blocked" ? 0 : 1;
            const want = agents().filter(a => a.status === "blocked" || a.status === "done").sort((a, b) => rank(a) - rank(b));
            const i = want.findIndex(a => a.focused);
            if (want.length) run("pane.focus", { pane: want[(i + 1) % want.length].pane });
          }
          else if (c === "forward") this.sections?.forward();
          else if (c === "agentshere") setShared(HERE_ONLY, !shared(HERE_ONLY));
          // Cmd+I: write the next message locally and send it whole on Enter (mods/compose), for
          // terminals on another machine, whose echo lags. It remembers where it was dragged.
          else if (c === "compose") {
            const terminal = focused()?.terminal;
            if (terminal) openOverlay({ mod: "compose", kind: "window", key: "compose", width: 560, props: { terminal } });
          }
          // Cmd+n: the n-th tab in the shown tab's section (or among the tabs in none); a number with
          // no tab does nothing (no error toast).
          else if (/^tab\d$/.test(c)) {
            const w = spaces().find(x => x.active), cur = w?.tabs?.find(x => x.active);
            const g = cur && groups(w).find(g => g.tabs.some(x => x.id === cur.id));
            const tb = g?.tabs[Number(c.slice(3)) - 1];
            if (tb) run("tab.select", { id: tb.id });
          }
          else if (/^section\d$/.test(c)) goSection(Number(c.slice(7)));
          // Cmd+N: a new section in the shown space; it's made only once it's given a name.
          else if (c === "newsection") { const w = spaces().find(x => x.active); if (w) openSectionEdit(w.id, null); }
          // Cmd+W, as in iTerm: with the tab split, only the focused pane closes; its last pane asks
          // to close the tab.
          else if (c === "close") {
            const tab = spaces().find(x => x.active)?.tabs?.find(x => x.active);
            if (tab && panes().filter(x => x.tab === tab.id).length > 1) run("pane.close", {});
            else askClose();
          }
          else if (c === "tabnext" || c === "tabprev") this.spaces.stepTab(c === "tabnext" ? 1 : -1);
          // Ctrl+`: the next machine (this computer, then added ones by name); its first space, or a new one.
          else if (c === "nextmachine") {
            const here = spaces().find(x => x.active)?.machine ?? null;
            // Machines turned off in the machine menu are skipped (the one shown keeps its place).
            const names = [null, ...machines().map(m => m.name).filter(n => n && (!machineOff(n) || n === here)).sort()];
            const to = names[(names.indexOf(here) + 1) % names.length];
            const sp = spaces().find(x => (x.machine ?? null) === to);
            if (to !== here) sp ? run("space.select", { id: sp.id }) : run("space.new", { machine: to ?? "" });
          }
          else if (c === "machines") cycleFilter(this.spaces.machines.map(m => m.name));
          cx.notify();
        }
      });
    } else if (this.part === "agents") {
      this.agents = new AgentList(cx, persist);
    }
  }

  button(t, id, glyph, label, action) {
    return h_flex().id(id).size(26).flex_none().items_center().justify_center().rounded(7)
      .text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().tooltip(label)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(icon(glyph, 15));
  }

  search(t, mac, width) {
    const hint = formatShortcut(keys().find(k => k.section === "global" && k.action === "app.palette")?.keys, mac);
    return h_flex().id("sheet-search").h(28).flex_1().min_w(0).items_center().px(9).gap(8).rounded(7)
      .bg(t.hover).text_color(t.dim).hover(s => s.bg(t.selected).text_color(t.foreground)).cursor_pointer()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => run("app.palette"))
      .child(image("frame/welcome/herdr.png").size(16).rounded(4).flex_none())
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).child("Search or run"))
      .when(Boolean(hint) && width >= 210, el => el.child(div().flex_none().text_size(11).child(hint)));
  }

  top(t, narrow, mac, width) {
    const label = narrow ? "Expand sidebar" : sidebarMode() === "hide" ? "Hide sidebar" : "Fold sidebar";
    const toggle = this.button(t, "sheet-sidebar-toggle", "sidebar", label,
      toggleSidebar);
    const hasLights = mac && !window()?.fullscreen;
    if (narrow) {
      // The bottom expand button stays clear of the native title bar at any zoom.
      const rail = h_flex().size_full().justify_center();
      return hasLights && window()?.titlebar === "none" ? rail : rail.pt(11).items_center().child(toggle);
    }

    // The window buttons take this row's left side, so the search field sits under them.
    // pt(11): the row's middle meets the tab labels' (46 - 35/2), one line across the top.
    if (hasLights) return h_flex().size_full().pt(11).pr(8).items_center().justify_end().child(toggle);
    return h_flex().size_full().pt(11).pl(10).pr(8).gap(3).items_center().child(this.search(t, mac, width)).child(toggle);
  }

  // "Spaces", and with the machine filter on, which machine it shows.
  spacesTitle(t) {
    const shown = filterName();
    return h_flex().gap(6).items_center().child("Sessions")
      .when(Boolean(shown), el => el.child(div().min_w(0).max_w(130).truncate().text_color(t.accent).child(shown)));
  }

  // "Agents 12": the window has no status row to count them. Grouped by space, no
  // "Needs you" group says how many need you, so the heading does.
  agentsTitle(t) {
    const list = agents().filter(agentShown);
    const needs = groupedBySpace() ? list.filter(a => a.status === "blocked").length : 0;
    return h_flex().gap(6).items_center().child("Agents")
      .when(list.length > 0, el => el.child(div().text_color(t.dim).opacity(0.8).child(String(list.length))))
      .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`${needs} ${needs === 1 ? "needs" : "need"} you`)));
  }

  heading(t, title) {
    return h_flex().h(30).flex_none().px(8).items_center().justify_between()
      .text_size(11.5).font_medium().text_color(t.dim).child(title);
  }

  footer(t, narrow) {
    const machine = spaces().find(s => s.active)?.machine ?? null;
    const label = machine ?? "This computer";
    const openMachines = () => openOverlay({ mod: MOD, kind: "popup", width: 240, height: 320,
      props: { menu: "machines" } });
    const settings = this.button(t, "sheet-settings", "settings", "Settings", () => run("app.settings"))
      .relative().when(Boolean(updates().app.ready), el => el.child(div().absolute().top(3).right(3).size(5).rounded_full().bg(t.accent)));
    if (narrow) return h_flex().size_full().items_center().justify_center()
      .child(this.button(t, "sheet-machines", machine ? "server" : "monitor", label, openMachines).w(22))
      .child(settings.w(22));

    // A hairline like the one over Agents: a long list ends here instead of running into the footer.
    return h_flex().size_full().px(8).items_center().justify_between().border_t(1).border_color(t.border)
      .child(h_flex().id("sheet-machines").h(28).min_w(0).px(8).gap(9).items_center().rounded(7)
        .text_size(12.5).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().on_click(openMachines)
        .child(icon(machine ? "server" : "monitor", 15))
        .child(div().min_w(0).truncate().child(label)).child(icon("chevron-down", 13)))
      .child(settings);
  }

  revealSpace() {
    if (this.spaces.activeAt >= 0) this.scroll.scroll_to_item(this.spaces.activeAt);
  }

  cancelSpaceDrag(cx) {
    const s = this.spaces;
    if (s.pressed === null && !s.moving) return;
    s.pressed = s.over = s.overFolder = s.moving = s.overMove = null;
    cx.notify();
  }

  // While a space in a folder is dragged, a place to drop it out of the folder.
  dropOut(t) {
    const s = this.spaces, dragged = s.pressed !== null ? spaces().find(w => w.id === s.pressed) : null;
    if (!dragged || !folderOf(dragged, folders(dragged.machine ?? null), panes())) return null;
    const on = s.overFolder === "out";
    return div().id("folder-out").mt(6).mb(8).h(34).flex_none().flex().items_center().justify_center()
      .rounded(7).border_1().border_dashed().border_color(on ? t.accent : t.border)
      .text_size(12).text_color(on ? t.foreground : t.dim)
      .on_mouse_move((_e, cx) => { if (s.overFolder !== "out") { s.overFolder = "out"; s.over = null; cx.notify(); } })
      .child("Drop here to take it out of its folder");
  }

  spaceList(t, narrow, mac, width) {
    const searchRow = mac && !narrow && !window()?.fullscreen;
    const allSpaces = spaces();
    this.sections?.keep();
    this.spaces.tabGhost = null;
    const spaceRows = this.spaces.rows(t, narrow, allSpaces);
    const ghost = this.spaces.tabGhost;
    const active = allSpaces.find(s => s.active)?.id;
    if (active !== this.revealed || this.spaces.activeAt !== this.revealedAt || this.narrow !== narrow) {
      this.revealed = active;
      this.revealedAt = this.spaces.activeAt;
      this.narrow = narrow;
      this.revealSpace();
    }
    return v_flex().size_full().min_h(0).text_size(13)
      .on_window_mouse_move((e, cx) => {
        if (e.pressed_button !== "left") {
          this.cancelSpaceDrag(cx);
          if (this.spaces.tabDrag && !this.spaces.tabDrag.settle) { this.spaces.tabDrag = null; cx.notify(); }
          if (this.spaces.secDrag && !this.spaces.secDrag.settle) { this.spaces.secDrag = null; cx.notify(); }
          if (this.spaces.secMove && !this.spaces.secMove.settle) { this.spaces.secMove = null; cx.notify(); }
        } else { this.spaces.dragTab(e, cx); this.spaces.dragSection(e, cx); this.spaces.dragSectionMove(e, cx); }
      })
      .on_window_mouse_up("left", (_e, cx) => { this.spaces.dropTab(cx); this.spaces.dropSection(cx); this.spaces.dropSectionMove(cx); })
      .when(searchRow, el => el.child(h_flex().flex_none().px(8).child(this.search(t, mac, width))))
      .child(this.heading(t, narrow ? "" : this.spacesTitle(t)).mt(1).mx(narrow ? 0 : 8)
        .when(narrow, el => el.justify_center().px(0))
        .child(h_flex().gap(2).items_center()
          // A new, empty section in the shown space: drag tabs or its line to fill it.
          .when(!narrow, el => el.child(this.button(t, "sheet-new-section", "layers", "New section", () => {
            const w = spaces().find(x => x.active);
            if (w) openSectionEdit(w.id, null);
          })))
          .child(this.button(t, "sheet-new-session", "plus", "New session", () => run("tab.new", {})))))
      .child(v_flex().id("sheet-spaces").relative().flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").track_scroll(this.scroll)
        .on_size_change((_size, cx) => {
          if (this.spaces.activeAt < 0) return;
          this.revealSpace();
          cx.notify();
        })
        // Released anywhere in the list but on a space or a folder: out of its folder.
        .on_mouse_up("left", (_e, cx) => {
          if (this.spaces.pressed !== null) this.spaces.drop(this.spaces.pressed, null);
          this.cancelSpaceDrag(cx);
        })
        // A pressed tab: where the list was and how far it had scrolled, to float it from there.
        .on_mouse_down("left", e => {
          const d = this.spaces.tabDrag;
          if (d && d.listY === undefined) { d.listY = e.bounds?.y ?? 0; d.scrollY = this.scroll.offset?.().y ?? 0; }
        })
        .children(spaceRows)
        .when(Boolean(ghost), el => el.child(ghost))
        .when(!narrow, el => { const out = this.dropOut(t); return out ? el.child(out) : el; }));
  }

  agentList(t, narrow) {
    const grouped = groupedBySpace();
    const sort = this.button(t, "sheet-agent-sort", grouped ? "layers" : "clock",
      `Sort agents: ${grouped ? "Grouped by space" : "Priority"}`,
      () => openOverlay({ mod: "agents", kind: "popup", width: 200, height: 140, props: { sortMenu: true } }));
    const here = Boolean(shared(HERE_ONLY));
    const scope = this.button(t, "sheet-agent-here", "monitor",
      here ? "Agents: this machine only" : "Agents: every machine", () => setShared(HERE_ONLY, !here))
      .when(here, el => el.text_color(t.accent));
    return v_flex().size_full().min_h(0).text_size(13)
      .when(!narrow, el => el.child(this.heading(t, this.agentsTitle(t)).mx(8).mt(6).child(h_flex().gap(2).child(scope).child(sort))))
      .when(!narrow && agents().length === 0, el => el.child(div().px(16).text_size(12).line_height("18px").text_color(t.dim)
        .tooltip("Older versions and agents inside tmux may not report it.")
        .child("Agents show up here once they report their status.")))
      .child(v_flex().id("sheet-agents").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").children(this.agents.rows(t, narrow)))
      .when(narrow, el => el.child(h_flex().h(28).flex_none().items_center().justify_center()
        .child(div().id("sheet-agents-expand").text_color(t.dim).hover(s => s.text_color(t.foreground)).tooltip("Expand sidebar")
          .on_click(toggleSidebar).child("»"))));
  }

  render() {
    const t = theme();
    if (this.menu) return this.menu.render(t);
    const root = layout();
    const node = findNode(root, SIDEBAR.id);
    const width = node?.size?.px ?? DEFAULT_SIDEBAR_WIDTH;
    const narrow = !expanded(width);
    if (this.part === "top") rememberWidth(root, node);
    switch (this.part) {
      case "top": return this.top(t, narrow, window()?.platform === "macos", width);
      case "foot": return this.footer(t, narrow);
      case "agents": return this.agents ? this.agentList(t, narrow) : div().size_full();
      default: return this.spaces ? this.spaceList(t, narrow, window()?.platform === "macos", width) : div().size_full();
    }
  }
}
