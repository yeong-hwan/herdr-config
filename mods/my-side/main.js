import { View, div, image } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { agents, checking, keys, layout, openOverlay, panes, props, run, shared, spaces, theme, updates, window } from "herdr";

import { AgentList, groupedBySpace } from "./agents.js";
import { SidebarMenu, formatShortcut, icon } from "./menus.js";
import { SpaceList, DEFAULT_COLOR, markFill } from "./spaces.js";
import { SIDEBAR, DEFAULT_SIDEBAR_WIDTH, expanded, findNode, sidebarMode, rememberWidth, toggleSidebar } from "./sidebar.js";

// Tab labels as the top tab bar (sheet-tabs) shows them: an unnamed tab follows its agent's live title.
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();
function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog ?? "Terminal";
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

export default class SheetSide extends View {
  init(_props, cx) {
    const options = props();
    if (options?.menu) { this.menu = new SidebarMenu(options, cx); return; }
    this.part = options?.part ?? "spaces";
    const persist = !checking();
    if (this.part === "spaces") {
      this.spaces = new SpaceList(cx, persist);
      this.scroll = ScrollHandle.new();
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

  // "Agents 12": the window has no status row to count them. Grouped by space, no
  // "Needs you" group says how many need you, so the heading does.
  agentsTitle(t) {
    const list = agents();
    const needs = groupedBySpace() ? list.filter(a => a.status === "blocked").length : 0;
    return h_flex().gap(6).items_center().child("Agents")
      .when(list.length > 0, el => el.child(div().text_color(t.dim).opacity(0.8).child(String(list.length))))
      .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`${needs} ${needs === 1 ? "needs" : "need"} you`)));
  }

  heading(t, title) {
    return h_flex().h(30).flex_none().px(8).items_center().justify_between()
      .text_size(11.5).font_medium().text_color(t.dim).child(title);
  }

  // Spaces are switched rarely (work / personal), so they live here as one chip.
  openSpaces() {
    openOverlay({ mod: "my-side", kind: "popup", width: 220, height: 260, props: { menu: "spaces" } });
  }

  spaceChip(t, narrow) {
    const space = spaces().find(s => s.active);
    const mark = div().size(9).rounded(3).flex_none().bg(markFill(t, shared("space.colors")?.[space?.id] ?? DEFAULT_COLOR));
    const chip = h_flex().id("my-space-chip").h(28).min_w(0).gap(8).items_center().rounded(7)
      .text_size(12.5).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
      .tooltip("Switch space (⌃1, ⌃2…) · right-click: rename, color").on_click(() => this.openSpaces())
      .on_mouse_down("right", () => space && openOverlay({ mod: "my-side", kind: "popup", width: 216, height: 260,
        props: { menu: "space", space: space.id } }));
    if (narrow) return chip.w(22).justify_center().child(mark);
    return chip.flex_1().px(8).child(mark).child(div().min_w(0).truncate().child(space?.name ?? "Space")).child(icon("chevron-down", 13));
  }

  footer(t, narrow) {
    const machine = spaces().find(s => s.active)?.machine ?? null;
    const label = machine ?? "This computer";
    const openMachines = () => openOverlay({ mod: "my-side", kind: "popup", width: 220, height: 320,
      props: { menu: "machines" } });
    const { app, mode } = updates();
    const settings = this.button(t, "sheet-settings", "settings", "Settings", () => run("app.settings"))
      .relative().when(Boolean(app.ready || (app.available && !(mode === "auto" && app.downloading))), el => el.child(div().absolute().top(3).right(3).size(5).rounded_full().bg(t.accent)));
    const machines = this.button(t, "sheet-machines", machine ? "server" : "monitor", label, openMachines);
    if (narrow) return v_flex().size_full().items_center().justify_center()
      .child(h_flex().child(this.spaceChip(t, true)).child(settings.w(22)));

    return h_flex().size_full().px(8).gap(2).items_center().border_t(1).border_color(t.border)
      .child(this.spaceChip(t, false)).child(machines).child(settings);
  }

  // The active space's tabs (sessions), in order; ⌘1…⌘9 select them.
  tabList(t, narrow, mac, width) {
    const searchRow = mac && !narrow && !window()?.fullscreen;
    const tabs = (spaces().find(s => s.active)?.tabs ?? []).filter(tab => !tab.settled || tab.active);
    const allPanes = panes();
    const rows = tabs.map(tab => {
      const lead = allPanes.find(p => p.tab === tab.id && p.program?.agent) ?? allPanes.find(p => p.tab === tab.id);
      const name = label(tab, lead);
      const tone = tab.status ? (t[tab.status] ?? t.dim) : null;
      const dot = div().w(10).flex_none().text_size(10).text_color(tone ?? t.dim)
        .child(tab.status === "blocked" || tab.status === "done" ? "●" : tab.status === "working" ? "◌" : "");
      const row = h_flex().id(`my-tab-${tab.id}`).h(30).flex_none().px(narrow ? 0 : 8).gap(8).items_center().rounded(7)
        .text_color(tab.active ? t.foreground : t.muted).when(tab.active, el => el.bg(t.selected))
        .hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
        .on_click(() => run("tab.select", { id: tab.id }));
      if (narrow) return row.justify_center().tooltip(name).child(div().text_size(12).child(String(tab.index)));
      return row.child(dot).child(div().flex_1().min_w(0).truncate().child(name))
        .when(tab.index <= 9, el => el.child(div().flex_none().text_size(11).text_color(t.dim).child(`${mac ? "⌘" : "Ctrl "}${tab.index}`)));
    });
    return v_flex().size_full().min_h(0).text_size(13)
      .when(searchRow, el => el.child(h_flex().flex_none().px(8).child(this.search(t, mac, width))))
      .child(this.heading(t, narrow ? "" : "Sessions").mt(1).mx(narrow ? 0 : 8)
        .when(narrow, el => el.justify_center().px(0))
        .child(this.button(t, "my-new-tab", "plus", "New session", () => run("tab.new"))))
      .child(v_flex().id("my-tabs").flex_1().min_h(0).px(narrow ? 0 : 8).overflow_y_scrollbar().mode("hover").children(rows));
  }

  revealSpace() {
    if (this.spaces.activeAt >= 0) this.scroll.scroll_to_item(this.spaces.activeAt);
  }

  cancelSpaceDrag(cx) {
    if (this.spaces.pressed === null) return;
    this.spaces.pressed = this.spaces.over = null;
    cx.notify();
  }

  spaceList(t, narrow, mac, width) {
    const searchRow = mac && !narrow && !window()?.fullscreen;
    const allSpaces = spaces();
    const spaceRows = this.spaces.rows(t, narrow, allSpaces);
    const active = allSpaces.find(s => s.active)?.id;
    if (active !== this.revealed || this.spaces.activeAt !== this.revealedAt || this.narrow !== narrow) {
      this.revealed = active;
      this.revealedAt = this.spaces.activeAt;
      this.narrow = narrow;
      this.revealSpace();
    }
    return v_flex().size_full().min_h(0).text_size(13)
      .on_window_mouse_move((e, cx) => {
        if (e.pressed_button !== "left") this.cancelSpaceDrag(cx);
      })
      .when(searchRow, el => el.child(h_flex().flex_none().px(8).child(this.search(t, mac, width))))
      .child(this.heading(t, narrow ? "" : "Spaces").mt(1).mx(narrow ? 0 : 8)
        .when(narrow, el => el.justify_center().px(0))
        .child(this.button(t, "sheet-new-space", "plus", "New space", () => run("space.new"))))
      .child(v_flex().id("sheet-spaces").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").track_scroll(this.scroll)
        .on_size_change((_size, cx) => {
          if (this.spaces.activeAt < 0) return;
          this.revealSpace();
          cx.notify();
        })
        .on_mouse_up("left", (_e, cx) => this.cancelSpaceDrag(cx))
        .children(spaceRows));
  }

  agentList(t, narrow) {
    const grouped = groupedBySpace();
    const sort = this.button(t, "sheet-agent-sort", grouped ? "layers" : "clock",
      `Sort agents: ${grouped ? "Grouped by space" : "Priority"}`,
      () => openOverlay({ mod: "agents", kind: "popup", width: 200, height: 140, props: { sortMenu: true } }));
    return v_flex().size_full().min_h(0).text_size(13)
      .when(!narrow, el => el.child(this.heading(t, this.agentsTitle(t)).mx(8).mt(6).child(sort)))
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
      case "tabs": return this.tabList(t, narrow, window()?.platform === "macos", width);
      default: return this.spaces ? this.spaceList(t, narrow, window()?.platform === "macos", width) : div().size_full();
    }
  }
}
