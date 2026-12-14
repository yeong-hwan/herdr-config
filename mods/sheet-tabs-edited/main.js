import { View, div, svg, image, PathBuilder, Background } from "gpui-kit";
import { Button, h_flex, v_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, checking, run, openOverlay, closeOverlay, props, theme, window, shared, setShared, layout, settings } from "herdr";
import { SIDEBAR, DEFAULT_SIDEBAR_WIDTH, expanded, findNode, railWidth, sidebarMode, sidebarWidthKey, resizeSidebar, rememberWidth, toggleSidebar, hideSidebar, showSidebar } from "./sidebar.js";


// Same as the agents mod: drops a status glyph, keeps a leading bracket or quote.
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();
const TAB_HEIGHT = 35;

// A tab Herdr named (unnamed, or after its program) follows its agent's live
// title, as the agents list does; a name the person gave stays.
function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog ?? "Terminal";
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  // clean() would strip a path's leading ~ or /: test the title with only its status glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

// Black or white text, whichever reads better on a program's background.
function inkOn(hex) {
  const lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const [r, g, b] = [1, 3, 5].map(i => lin(parseInt(hex.slice(i, i + 2), 16)));
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (light + 0.05) / 0.05 >= 1.05 / (light + 0.05) ? "#000000" : "#ffffff";
}

function mix(background, foreground, weight) {
  return "#" + [1, 3, 5].map(i => {
    const base = parseInt(background.slice(i, i + 2), 16);
    const ink = parseInt(foreground.slice(i, i + 2), 16);
    return Math.round(base + (ink - base) * weight).toString(16).padStart(2, "0");
  }).join("");
}

function shownPanel(panel, body) {
  return panel && !panel.hidden ? body?.active ?? null : null;
}

function savedPanels() {
  try {
    const panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
    if (panels && typeof panels === "object" && !Array.isArray(panels)) return panels;
  } catch {}
  return {};
}

export default class Tabs extends View {
  init(_props, cx) {
    // Opened as the popup listing tabs scrolled out of view.
    if (props()?.hidden) {
      this.menu = { ids: props().hidden, at: 0, focus: cx.focus_handle(), scroll: ScrollHandle.new() };
      this.menu.focus.focus();
      return;
    }
    this.pressed = null;
    // A tab being dragged: { id, from, startX, dx, moved, at, key, settle }. It floats with the
    // pointer (a ghost over the bar) while the others slide aside; released, it glides into place.
    this.drag = null;
    this.scroll = ScrollHandle.new();
    this.swipe = { acc: 0, steps: 0, at: 0, last: 0 };
    this.shown = [];
    this.widths = new Map();
    this.inner = new Map(); // each tab's own width, without the section line before it
    this.dividers = new Map(); // each section label's width, on the tab it comes before
    this.secDrag = null; // a section dragged by its label: { id, startX, dx, moved, key, to, settle }
    this.edges = { left: [], right: [] };
  }

  // The scroll position only settles after layout: look once things have moved.
  measure(cx) {
    if (!this.shown.length || this.measuring) return;
    this.measuring = cx.timer.after(30, cx => {
      this.measuring = null;
      // Size observers schedule a fresh measurement when the strip gets space.
      const next = this.hidden(), key = e => `${e.left}|${e.right}`;
      if (key(next) !== key(this.edges)) { this.edges = next; cx.notify(); }
    });
  }

  // Tabs at least partly scrolled out of view on each side, nearest first.
  hidden() {
    const off = this.scroll.offset().x, view = this.scroll.viewport_size().width;
    const left = [], right = [];
    if (view <= 0) return { left, right };
    let x = 0;
    for (const { id } of this.shown) {
      const w = this.widths.get(id);
      if (w === undefined) return this.edges;
      if (x < off - 1) left.unshift(id);
      else if (x + w > off + view + 1) right.push(id);
      x += w;
    }
    return { left, right };
  }

  savePanel(space, value) {
    const panels = savedPanels();
    if (checking() || panels[space] === value) return;
    localStorage.setItem("panels", JSON.stringify({ ...panels, [space]: value }));
  }

  showPanel(value, cx) {
    const pending = { want: value };
    this.pending = pending;
    // The commands and a reset can both land before the next paint.
    cx.timer.after(1000, cx => {
      if (this.pending !== pending) return;
      this.pending = null;
      cx.notify();
    });
    if (value) {
      run("layout.select", { stack: "panel-body", child: value });
      run("layout.show", { id: "panel" });
    } else {
      run("layout.hide", { id: "panel" });
    }
  }

  choosePanel(space, value, cx) {
    if (space) this.savePanel(space.id, value);
    this.showPanel(value, cx);
  }

  syncSidebar(sidebar) {
    const previous = this.sidebarMode;
    const mode = this.sidebarMode = sidebarMode();
    if (!sidebar) return;

    const width = sidebar.size?.px ?? DEFAULT_SIDEBAR_WIDTH;
    // Only on a switch from rail, or while hidden: a visible sidebar being dragged narrow is the user's.
    if (mode === "hide" && !expanded(width) && (previous === "rail" || sidebar.hidden)) {
      if (previous === "rail" && !sidebar.hidden) hideSidebar();
      const remembered = shared(sidebarWidthKey());
      resizeSidebar(expanded(remembered) ? remembered : DEFAULT_SIDEBAR_WIDTH);
    } else if (mode === "rail" && previous === "hide" && sidebar.hidden) {
      if (expanded(width)) setShared(sidebarWidthKey(), width);
      resizeSidebar(railWidth());
      showSidebar();
    }
  }

  // One tab per wheel notch. A touchpad or smooth-scrolling mouse sends many
  // small events per gesture: a short swipe or one smoothed notch (about
  // 25 px) switches one tab, a longer swipe keeps going a tab per 60 px, at
  // most one every 100 ms so each shows.
  wheel(e) {
    if (e.delta_lines) {
      if (e.delta_lines.y) run(e.delta_lines.y > 0 ? "tab.prev" : "tab.next");
      return;
    }
    const s = this.swipe, now = Date.now();
    // Phases often arrive only as moves (a macOS touchpad included): a pause
    // or a turn starts a new gesture.
    if (e.touch_phase === "started" || now - s.at > 250 || e.delta.y * s.acc < 0) Object.assign(s, { acc: 0, steps: 0 });
    s.at = now;
    s.acc += e.delta.y;
    const need = s.steps ? 60 : 20;
    if (Math.abs(s.acc) < need || now - s.last < 100) return;
    s.acc -= Math.sign(s.acc) * need;
    s.steps++;
    s.last = now;
    run(e.delta.y > 0 ? "tab.prev" : "tab.next");
  }

  // The first space follows the saved layout clicks. Only a space switch
  // restores a panel from the tab row's own store.
  syncPanel(space, panel, body, enabled, cx) {
    if (!space || !panel) return;
    const now = shownPanel(panel, body);
    const stored = savedPanels()[space.id];
    if (space.id !== this.space) {
      const switching = this.space !== undefined;
      this.space = space.id;
      this.pending = null;
      const want = enabled.includes(stored) ? stored : null;
      if (switching && want !== now) {
        this.showPanel(want, cx);
        return;
      }
    }
    if (this.pending && this.pending.want !== now) return;
    this.pending = null;
    // Keep choices for panels available in a different composition.
    if (now !== null || typeof stored !== "string" || enabled.includes(stored)) {
      this.savePanel(space.id, now);
    }
  }

  renderMenu(t) {
    const close = () => closeOverlay(props().overlay);
    const allPanes = panes();
    const tabs = (spaces().find(s => s.active)?.tabs ?? []).filter(tab => this.menu.ids.includes(tab.id));
    const pick = tab => { close(); run("tab.select", { id: tab.id }); };
    return v_flex().id("hidden-tabs").track_focus(this.menu.focus).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .when(tabs.length > 9, el => el.h(300).overflow_y_scrollbar().mode("hover").track_scroll(this.menu.scroll))
      .on_key_down((e, cx) => {
        if (e.key === "escape") close();
        else if ((e.key === "up" || e.key === "down") && tabs.length) {
          this.menu.at = (this.menu.at + (e.key === "down" ? 1 : tabs.length - 1)) % tabs.length;
          if (tabs.length > 9) this.menu.scroll.scroll_to_item(this.menu.at);
        }
        else if (e.key === "enter") { if (tabs[this.menu.at]) pick(tabs[this.menu.at]); }
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(tabs.map((tab, i) => {
        const lead = allPanes.find(p => p.tab === tab.id && p.program?.agent) ?? allPanes.find(p => p.tab === tab.id);
        const program = lead?.program;
        return h_flex().id(`hidden-tab-${tab.id}`).h(31).px(8).gap(9).rounded(7).items_center().flex_none()
          .text_color(t.foreground).when(i === this.menu.at, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).cursor_pointer()
          .on_click(() => pick(tab))
          .child(div().size(14).flex_none().when(Boolean(program?.icon), el => el.child(program.tint ? svg(program.icon).size(14).text_color(t.muted) : image(program.icon).size(14))))
          .child(div().flex_1().min_w(0).truncate().child(label(tab, lead)))
          .when(tab.status === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
          .when(tab.status === "blocked" || tab.status === "done", el => el.child(div().size(6).rounded(3).flex_none().bg(t[tab.status])));
      }));
  }

  render(cx) {
    const t = theme();
    if (this.menu) return this.renderMenu(t);
    const space = spaces().find(p => p.active);
    let shown = space?.tabs ?? [];
    // Sections (space-folders' sections.js keeps them in shared "tab-sections" and keeps the
    // tabs grouped by them): a thin line and the section's name before each section's first tab.
    let sec = (shared("tab-sections") ?? {})[space?.id] ?? { list: [], of: {} };
    // A dropped section, saved: until Herdr's tab order is the new one, the bar keeps drawing the
    // order it had at the drop (with the tabs' live state), its tabs placed where they will be.
    // Reordering step by step, with widths not yet measured, would shake it. Caught up, it lets go
    // in one frame, and the widths snap instead of easing (flipAt).
    const sk = this.secDrag;
    if (sk?.saved && sk.snap) {
      const byId = new Map(shown.map(x => [x.id, x]));
      if (sk.finalIds && shown.map(x => x.id).join() === sk.finalIds.join()) { this.secDrag = null; this.flipAt = Date.now(); }
      else if (shown.length === sk.snap.ids.length && sk.snap.ids.every(id => byId.has(id))) { shown = sk.snap.ids.map(id => byId.get(id)); sec = sk.snap.sec; }
      else { this.secDrag = null; this.flipAt = Date.now(); }
    }
    const secOf = c => sec.list.some(x => x.id === sec.of[c.id]) ? sec.of[c.id] : null;
    // Its color, as space-folders' sections.js gives it (the same list of theme tokens).
    // A token or "#rrggbb"; space-folders stores one for every section.
    const secColor = id => { const c = id && sec.list.find(x => x.id === id)?.color; return c ? t[c] ?? c : null; };
    const key = shown.map(x => x.id).join() + "|" + JSON.stringify(sec);
    // The move landed (or the tabs changed): the bar's own order now says where everything is.
    // (That render sets the widths at once: the dropped tab is already where its ghost glided to.)
    const dropped = Boolean(this.drag?.settle && this.drag.key !== key);
    if (dropped) this.drag = null;
    const drag = this.drag?.moved && this.drag.key === key ? this.drag : null;
    // Where each tab starts in the bar, from the widths last measured.
    const xs = []; let total = 0;
    for (const x of shown) { xs.push(total); total += this.widths.get(x.id) ?? 0; }
    // A tab drag: the dragged tab's box (slot) floats as a ghost and leaves its place, and a gap as wide
    // opens where it would land, by widening the tab there (labels and grounds stay with their tabs).
    // Over a folded section, that section opens so it can be dropped in. drag.c is the landing place:
    // { sec, k, end }: before tab k (after it if end; k = the dragged tab: where it was), at x.
    const inner = k => this.inner.get(shown[k].id) ?? this.widths.get(shown[k].id) ?? 0;
    const sxs = shown.map((x, k) => xs[k] + (this.widths.get(x.id) ?? 0) - inner(k));
    const dw = drag ? inner(drag.from) : 0;
    const labelW = k => secOf(shown[k]) && (k === 0 || secOf(shown[k - 1]) !== secOf(shown[k])) ? (this.dividers.get(shown[k].id) ?? 0) + (k === 0 ? 2 : 8) : 0;
    // Every place the dragged tab could land, with the bar laid out with `open` sections open and
    // without the dragged tab's box.
    const places = (from, open) => {
      const out = []; let x = 0;
      for (let k = 0; k < shown.length;) {
        const s = secOf(shown[k]); let j = k; while (j < shown.length && secOf(shown[j]) === s) j++;
        const shows = s === null || open.has(s), rest = [];
        // Its own place comes first, so where it was wins over "before the next one" at the same x:
        // dropped back there, nothing moves.
        for (let m = k; m < j; m++) {
          x += labelW(m);
          if (m === from) { if (shows) out.push({ sec: s, k: from, end: false, x }); continue; }
          rest.push(m);
          if (shows) { out.push({ sec: s, k: m, end: false, x }); x += inner(m); }
        }
        if (!rest.length) out.push({ sec: s, k: from, end: false, x });
        else if (shows) out.push({ sec: s, k: rest.at(-1), end: true, x });
        else out.push({ sec: s, k: rest[0], end: false, x });
        k = j;
      }
      return out;
    };
    const slide = { duration: 170, easing: "ease-out" };
    // A section dragged by its label: it follows the pointer (clicking into a place within 36px),
    // the other sections slide aside. Dropped, it glides into place, then the order is saved, and
    // the bar keeps every tab where it shows until Herdr's tab order has caught up (no jump back).
    // sx(k) is how far tab k moves.
    const sd0 = this.secDrag;
    const order = [], tabsOf = new Map(); // sections by their first tab in the bar (null: in none)
    shown.forEach((c, k) => { const s = secOf(c); if (!tabsOf.has(s)) { tabsOf.set(s, []); order.push(s); } tabsOf.get(s).push(k); });
    const sdrag = !drag && sd0?.moved && tabsOf.has(sd0.id) && (sd0.key === key || sd0.settle) ? sd0 : null;
    if (sd0?.settle && !sdrag) this.secDrag = null;
    // Each tab's box, worked out as it draws (its label with the gap before it, if its section starts
    // there, then itself unless its section is folded) from sizes that don't animate. The boxes' own
    // measured widths (this.widths) can lag behind a fold's width transition, which put a dropped
    // section tens of pixels off.
    const openK = shown.findIndex(tab => tab.active), openS = openK >= 0 ? secOf(shown[openK]) : null;
    const tabW = k => {
      const c = shown[k], s = secOf(c), starts = s !== null && (k === 0 || secOf(shown[k - 1]) !== s);
      return (starts ? (this.dividers.get(c.id) ?? 0) + (k === 0 ? 2 : 8) : 0) + (s !== null && s !== openS ? 0 : this.inner.get(c.id) ?? 0);
    };
    const xw = []; { let x = 0; for (let k = 0; k < shown.length; k++) { xw.push(x); x += tabW(k); } }
    const others = order.filter(s => s !== null && s !== sdrag?.id);
    // A section's label sits 2px in when it is first in the bar, 8px otherwise: placed elsewhere, its
    // first tab's box is that much wider or narrower, and it is drawn shifted so its label lands right.
    const firstOf = new Set([...tabsOf].filter(([s]) => s !== null).map(([, ks]) => ks[0]));
    const gapOf = k => k === 0 ? 2 : 8;
    const arrange = (to) => { // each tab's x (as it draws now) with the dragged section placed `to` among the others
      const rest = [...others]; rest.splice(to, 0, sdrag.id);
      const at = new Map(); let x = 0;
      for (const s of [...(tabsOf.has(null) ? [null] : []), ...rest]) for (const k of tabsOf.get(s)) {
        const g = firstOf.has(k) ? (x === 0 ? 2 : 8) - gapOf(k) : 0;
        at.set(k, x + g); x += tabW(k) + g;
      }
      return at;
    };
    let sx = () => 0, sfollow = 0, sghost = null;
    if (sdrag) {
      const first = tabsOf.get(sdrag.id)[0];
      if (!sdrag.settle) {
        const want = xw[first] + sdrag.dx;
        let best = null;
        for (let to = 0; to <= others.length; to++) { const x = arrange(to).get(first); if (!best || Math.abs(x - want) < Math.abs(best.x - want)) best = { to, x }; }
        sdrag.to = best.to;
        // It stays on the pointer (no clicking in: a section is wide, and the pull read as a twitch);
        // dropped, it glides into its place.
        sfollow = want - best.x;
      }
      const at = arrange(sdrag.to);
      sx = k => at.get(k) - xw[k];
      // The dragged section floats above the bar as a copy (sghost: where it shows), so it never
      // passes under the others; its own tabs wait, hidden, where it will land.
      sghost = { left: at.get(first) + sfollow, ks: tabsOf.get(sdrag.id) };
      // The tab order it will take, to know when Herdr's has caught up (see the top of render).
      if (sdrag.settle && !sdrag.finalIds) sdrag.finalIds = [...at].sort((a, b) => a[1] - b[1]).map(([k]) => shown[k].id);
    }
    const active = shown.findIndex(tab => tab.active);
    // Like Chrome's tab groups: the shown tab's section is open, every other section folds to its
    // label (click it, or Ctrl+its number, to open it). Tabs in no section always show.
    const openSec = active >= 0 ? secOf(shown[active]) : null;
    const landing = drag?.c ?? null;
    const folded = c => secOf(c) !== null && secOf(c) !== openSec && secOf(c) !== landing?.sec;
    // A tab's width when measured: its label (if its section starts here) plus itself unless folded;
    // while dragging, the dragged tab gives up its box and the landing tab takes a gap as wide.
    const gapAt = i => landing && landing.k === i && landing.k !== drag.from;
    const target = (c, i) => {
      // (A label's width is kept without the gap before it, which depends on where it is.)
      const own = this.inner.get(c.id), lab = this.dividers.has(c.id) ? this.dividers.get(c.id) + (i === 0 ? 2 : 8) : undefined;
      const starts = secOf(c) && (i === 0 || secOf(shown[i - 1]) !== secOf(c));
      if (own === undefined || (starts && lab === undefined)) return null;
      const gone = drag && i === drag.from && landing && landing.k !== drag.from;
      return (starts ? lab : 0) + (folded(c) || gone ? 0 : own) + (gapAt(i) ? dw : 0);
    };
    const numbered = sec.list.filter(x => shown.some(c => secOf(c) === x.id)).map(x => x.id);
    const selected = shown[active]?.id;
    const allPanes = panes();
    const root = layout(), sidebar = findNode(root, SIDEBAR.id), w = window();
    rememberWidth(root, sidebar);
    this.syncSidebar(sidebar);
    // With the sidebar gone the sheet would touch the window's edge: give it the same margin as on the right.
    const leftMargin = findNode(root, "sheet-left-margin");
    if (leftMargin && Boolean(leftMargin.hidden) === Boolean(sidebar?.hidden))
      run(sidebar?.hidden ? "layout.show" : "layout.hide", { id: "sheet-left-margin" });
    // Old saved rails and a dragged-narrow sidebar can be smaller than the window buttons.
    const lightsPadding = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
      ? Math.max(0, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
      : 0;
    if (selected !== this.selected || active !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    const windows = w?.platform === "windows";
    const rowWidth = (this.rowWidth ?? Infinity) / settings().zoom;
    const captions = w?.buttons ? 3 * (windows ? 28 : 22) + 2 * 8 + 16 : 0;
    const restore = sidebar?.hidden ? 28 : 0;
    const compact = rowWidth - Math.max(11, lightsPadding) - 12 - captions - restore - 28 < 90;
    const left = Math.max(compact ? 4 : 11, lightsPadding);
    const right = compact ? 4 : 12;
    const captionWidth = w?.buttons && compact ? 3 * 20 + 2 * 4 : captions;
    const tabRoom = rowWidth - left - right - restore - captionWidth - 28;
    // Keep room for the active tab before giving any of it to the panels.
    const panelWidths = (enabled.includes("files") ? 64 : 0) + (enabled.includes("changes") ? 86 : 0);
    const iconWidths = enabled.filter(panel => panel === "files" || panel === "changes").length * 32;
    const panelLabels = tabRoom >= 110 + panelWidths;
    const panelIcons = panelLabels || tabRoom >= 110 + iconWidths;
    const tabWidth = tabRoom - (panelLabels ? panelWidths : panelIcons ? iconWidths : 0);
    const narrowTab = tabWidth < 145;

    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, icon, label, action, round = false, size = round ? 22 : 28) => div().id(id).size(size).flex_none().flex().items_center().justify_center()
      .rounded(round ? size / 2 : 6).when(round, el => el.bg(t.raised)).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .accessibility_label(label).tooltip(label).on_mouse_down("left", stop).on_click(action).child(icon);
    // A full-screen program that paints its own background (black, say) fills the sheet under the
    // active tab: the tab takes that color too, so it still reads as part of the sheet.
    const onSheet = allPanes.filter(p => p.tab === selected);
    const sheetColor = (onSheet.find(p => p.zoomed) ?? (onSheet.length === 1 ? onSheet[0] : null))?.program_background ?? null;
    const sheetInk = sheetColor && inkOn(sheetColor);
    const closeInk = sheetColor && mix(sheetColor, sheetInk, 0.78);
    const statusMark = status => {
      const slot = h_flex().w(14).flex_none().items_center().justify_center();
      if (status === "blocked") return slot.child(h_flex().h(16).px(4).rounded(4).items_center().bg(t.blocked + "26").text_color(t.blocked).text_size(10.5).font_semibold().child("!"));
      if (status === "working") return slot.child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.working).spin(900));
      const dot = div().size(7).rounded_full();
      if (status === "done") return slot.child(dot.bg(t.done));
      return slot.child(dot.border(1.5).border_color(t.idle ?? t.dim));
    };
    const item = (c, i, ghost = false, copy = false) => {
      const cid = copy ? `copy-${c.id}` : c.id; // a copy (the dragged section's float) has its own ids
      const lead = allPanes.find(p => p.tab === c.id && p.program?.agent) ?? allPanes.find(p => p.tab === c.id);
      const program = lead?.program;
      const name = label(c, lead);
      const programSheet = c.active && sheetColor;
      const ink = c.active ? sheetInk ?? t.foreground : t.muted;
      const squeeze = c.active && narrowTab;
      const tab = h_flex().id(ghost ? "tab-ghost" : `tab-${cid}`).h(TAB_HEIGHT - 14).px(squeeze ? 4 : 7).gap(squeeze ? 4 : 7).rounded(7).items_center().flex_none().text_size(12.5)
        // The shown tab: a step lighter than what's around it (the foreground at 12%, so its
        // section's color still shows through), like a card lifted off the bar.
        .when(c.active, el => el.bg(/^#[0-9a-f]{6}$/i.test(t.foreground) ? "#1a181b" : t.selected).shadow_sm().font_medium()
          .when(Number.isFinite(tabWidth), tab => tab.max_w(Math.max(0, tabWidth - (compact ? 0 : 18))).tooltip(name)))
        .when(!programSheet, el => el.hover(s => s.bg(t.hover)))
        .text_color(ink)
        // An inactive tab lifts off as a card; the active one keeps its sheet color and feet, so it
        // stays joined to the sheet below while it moves.
        .when(ghost && !c.active, el => el.bg(t.raised).text_color(t.foreground).rounded(9).shadow_lg().opacity(0.96))
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          if (e.click_count === 2) return run("tab.rename", { id: c.id });
          this.drag = { id: c.id, from: i, startX: e.position.x, dx: 0, moved: false, x0: sxs[i], c: null, key, settle: false };
        })
        // A release that ends a drag isn't a click: the tab being worked in stays shown.
        .on_click(() => { if (!this.drag?.moved) run("tab.select", { id: c.id }); })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        // An agent shows its state where its icon was (as the sidebar does): a ring when idle, a spinner
        // while working, a dot when done, ! when it needs you. Any other program keeps its icon.
        .when(Boolean(program?.agent), el => el.child(statusMark(c.status)))
        .when(!program?.agent && Boolean(program?.icon), el => el.child(div().flex_none().opacity(c.active ? 1 : 0.6)
          .child(program.tint || program.icon.endsWith(".svg") ? svg(program.icon).size(14).text_color(ink) : image(program.icon).size(14))))
        .child(div().min_w(0).max_w(170).truncate().child(name))
        .when(!squeeze && Boolean(c.zoomed), el => el.child(svg("mods/pane/unzoom.svg").size(12).flex_none().text_color(t.accent)))
        .when(!program?.agent && !squeeze && c.status === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
        .when(!program?.agent && !squeeze && (c.status === "blocked" || c.status === "done"), el => el.child(div().size(6).rounded(3).bg(t[c.status])))
        .when(c.active && !squeeze, el => el.child(div().id(`close-${cid}`).flex_none().text_color(closeInk ?? t.dim).hover(s => s.text_color(ink))
          .accessibility_label("Close tab").tooltip("Close tab")
          .on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); run("space-folders.close"); }).child(svg("mods/pane/close.svg").size(12))));
      const starts = secOf(c) && (i === 0 || secOf(shown[i - 1]) !== secOf(c));
      const group = secColor(secOf(c));
      // Like a Chrome tab group: a label in the section's color before its first tab, and a line
      // in that color under its tabs (not under the shown one, which opens into the sheet).
      // Drag the label to move the whole section.
      const lifted = sdrag?.id === secOf(c);
      // The open section sits on a faint ground of its color, from its label to its last tab.
      const open = Boolean(group) && !folded(c);
      // (A dragged tab that left its place is skipped: the tab before it then ends its section.)
      const gone = drag && landing && landing.k !== drag.from ? drag.from : -1, next = i + 1 === gone ? i + 2 : i + 1;
      const ends = open && (next >= shown.length || secOf(shown[next]) !== secOf(c));
      const ground = open && /^#[0-9a-f]{6}$/i.test(group) ? group + "26" : null; // its color at 15%
      // Inside a section's ground every edge is 4px: ground to label, label to tab, tab to tab, last tab
      // to ground, and top and bottom. The space before a section (gap) stays outside its ground.
      const gap = i === 0 ? 2 : 8;
      const divider = h_flex().h_full().flex_none().items_center().pl(gap + 4).pr(2)
        .when(!copy, el => el.on_size_change((size, cx) => { const v = size.width / settings().zoom - gap; if (this.dividers.get(c.id) !== v) { this.dividers.set(c.id, v); cx.notify(); } }))
        .child(h_flex().id(`section-label-${cid}`).h(TAB_HEIGHT - 14).px(8).rounded(6).items_center().bg(group ?? t.border).text_color(t.background)
          .cursor_grab().when(lifted, el => el.shadow_lg())
          .on_mouse_down("left", (e, cx) => {
            cx.stop_propagation();
            this.secDrag = { id: secOf(c), startX: e.position.x, dx: 0, moved: false, key, settle: false };
          })
          .on_click(() => { if (!this.secDrag?.moved && folded(c)) run(`space-folders.section${numbered.indexOf(secOf(c)) + 1}`); })
          .text_size(10.5).font_semibold().max_w(150).gap(5)
          .child(div().truncate().child(sec.list.find(x => x.id === secOf(c))?.name ?? ""))
          // Folded, it says how many tabs it holds.
          .when(folded(c), el => el.child(div().flex_none().opacity(0.75).child(String(shown.filter(x => secOf(x) === secOf(c)).length))))
          // A folded section with a tab waiting on you: a dot in that status's color (needs input wins).
          .when(folded(c), el => { const st = shown.filter(x => secOf(x) === secOf(c)).map(x => x.status);
            const s = st.includes("blocked") ? "blocked" : st.includes("done") ? "done" : null;
            return s ? el.child(div().size(8).rounded(4).flex_none().bg(t[s]).border(1.5).border_color(t.background)) : el; }));
      if (ghost) return h_flex().relative().h(TAB_HEIGHT).items_center().flex_none().child(tab);
      // Each tab is a rounded box, centered in the bar; the shown one is filled with the sheet's color.
      const slot = h_flex().id(`tab-slot-${cid}`).relative().h_full().items_center().flex_none().pl(2).pr(ends ? 4 : 2)
        .when(Boolean(drag), el => el.left(gapAt(i) && !landing.end ? dw : 0).transition("left", slide))
        .when(!copy, el => el.on_size_change((size, cx) => { const v = size.width / settings().zoom; if (this.inner.get(c.id) !== v) { this.inner.set(c.id, v); cx.notify(); } }))
        // Its ghost floats instead while it's dragged.
        .opacity(folded(c) || drag?.id === c.id ? 0 : 1).transition("opacity", drag?.id === c.id ? 1 : 160)
        .child(tab);
      // Dragging: the dragged tab's own place stays empty (its ghost floats), the others slide.
      // A section drag: the others slide aside; the dragged one's own tabs wait, hidden, where it will
      // land while its copy floats (see sghost), and show there once it has glided in.
      const mine = Boolean(sdrag) && sdrag.id === secOf(c);
      return h_flex().id(`tab-wrap-${cid}`).relative().h(TAB_HEIGHT).items_center().flex_none()
        .when(Boolean(sdrag) && !copy, el => el.left(sx(i)).transition("left", mine ? 1 : slide).when(mine && !sdrag.saved, el => el.opacity(0)))
        // A rename or status dot on this or an earlier tab can push the active one out.
        .when(!copy, el => el.on_size_change((size, cx) => {
          this.widths.set(c.id, size.width / settings().zoom);
          if (i <= active) { this.scroll.scroll_to_item(active); cx.notify(); }
          this.measure(cx);
        }))
        // The open section's ground (drawn first, under the rest): a rounded band around its label and
        // tabs, 3px in from the bar's top and bottom, wrapping the shown tab on every side.
        .when(Boolean(ground), el => el.child(div().absolute().top(3).bottom(3).left(starts ? gap : 0).right(0).bg(ground)
          .when(Boolean(starts), el => el.rounded_l(9)).when(ends, el => el.rounded_r(9))))
        .when(Boolean(starts), el => el.child(divider))
        .child(slot)
        // Folding and opening slide: the tab's width goes to its label's (or nothing) and back. Right after
        // a drop or a section move lands, no transition at all: even a 1ms one draws the old width for a frame.
        .when(target(c, i) !== null, el => el.w(target(c, i)).overflow_hidden().when(!copy && !(dropped || Date.now() - (this.flipAt ?? 0) < 400), el => el.transition("width", { duration: 200, easing: "ease-out" })));
    };
    this.shown = shown;
    const ids = new Set(shown.map(tab => tab.id));
    for (const id of this.widths.keys()) if (!ids.has(id)) this.widths.delete(id);
    if (!shown.length) {
      this.measuring?.cancel();
      this.measuring = null;
      this.edges = { left: [], right: [] };
    }
    const shape = `${[...ids]}|${selected}|${this.rowWidth}`;
    if (shape !== this.shape) { this.shape = shape; this.measure(cx); }
    const hiddenLeft = this.edges.left.filter(id => ids.has(id)), hiddenRight = this.edges.right.filter(id => ids.has(id));
    // How many tabs are off that side; a click lists them.
    const more = (side, hidden) => div().h(TAB_HEIGHT).self_end().flex_none().flex().items_center().when(side === "left", el => el.mr(4)).when(side === "right", el => el.ml(4).mr(6))
      .child(h_flex().id(`more-${side}`).h(22).px(7).items_center().rounded(11).text_size(11.5).font_medium()
        .bg(t.raised).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
        .accessibility_label(`${hidden.length} more tabs`).tooltip(`${hidden.length} more`)
        .on_mouse_down("left", stop).on_click(() => openOverlay({ mod: "sheet-tabs-edited", kind: "popup", width: 220,
          height: Math.min(310, hidden.length * 31 + 10), props: { hidden } }))
        .child(side === "left" ? `‹ ${hidden.length}` : `${hidden.length} ›`));
    const rect = PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();
    const fade = side => div().absolute().top(0).h_full().w(36).when(side === "left", el => el.left(0)).when(side === "right", el => el.right(0))
      .child(globalThis.window.paint_path(rect, Background.linear_gradient(side === "left" ? 270 : 90, `${t.chrome}00`, t.chrome)).absolute().top(0).left(0).size_full());
    const panel = findNode(root, "panel"), body = findNode(root, "panel-body");
    this.syncPanel(space, panel, body, enabled, cx);
    const panelButton = (id, label, icon) => {
      const on = panel && !panel.hidden && body?.active === id;
      return h_flex().id(`panel-${id}`).h(28).px(9).gap(6).flex_none().items_center().rounded(7)
        .accessibility_label(label).when(!panelLabels, el => el.tooltip(label))
        .text_size(12.5).when(on, el => el.bg(t.selected)).text_color(on ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover)).on_mouse_down("left", stop)
        .on_click((_e, cx) => this.choosePanel(space, on ? null : id, cx)).child(svg(icon).size(14)).when(panelLabels, el => el.child(label));
    };
    const windowIcon = name => svg(`mods/tabs/win-${name}.svg`).size(windows && !compact ? 16 : 14);
    const captionSize = compact ? 20 : windows ? 28 : 22;
    return h_flex().id("sheet-tab-row").relative().size_full().min_w(0).pl(left).pr(right).pb(4) // a little air above the sheet
      .on_size_change(({ width }, cx) => {
        if (width === this.rowWidth) return;
        this.rowWidth = width;
        cx.notify();
      })
      .on_window_mouse_move((e, cx) => {
        const sd = this.secDrag;
        if (sd && !sd.settle) {
          if (e.pressed_button !== "left" || sd.key !== key) { this.secDrag = null; cx.notify(); return; }
          const dx = (e.position.x - sd.startX) / settings().zoom;
          if (!sd.moved && Math.abs(dx) < 4) return;
          sd.moved = true;
          sd.dx = dx;
          cx.notify();
          return;
        }
        const d = this.drag;
        if (!d || d.settle) return;
        if (e.pressed_button !== "left") { this.drag = null; cx.notify(); return; }
        const from = shown.findIndex(x => x.id === d.id);
        if (from < 0 || d.key !== key) { this.drag = null; cx.notify(); return; }
        const dx = (e.position.x - d.startX) / settings().zoom;
        if (!d.moved && Math.abs(dx) < 4) return;
        d.moved = true;
        d.dx = Math.max(-d.x0, Math.min(total - d.x0, dx));
        // The landing place nearest the ghost's left edge, in the bar as it shows (with the section
        // being landed in open: one the ghost reaches opens, and the next move can land inside it).
        const open = new Set([openSec, secOf(shown[from]), d.c?.sec]);
        const left = d.x0 + d.dx;
        d.c = places(from, open).reduce((a, b) => Math.abs(b.x - left) < Math.abs(a.x - left) ? b : a);
        cx.notify();
      })
      .on_window_mouse_up("left", (_e, cx) => {
        const sd = this.secDrag;
        if (sd && !sd.settle) {
          if (!sd.moved || sd.to === undefined) { this.secDrag = null; return; }
          sd.settle = true;
          sd.snap = { ids: shown.map(x => x.id), sec };
          // Glide into its place first, then save: space-folders then regroups Herdr's tab order.
          const shownIds = order.filter(x => x !== null && x !== sd.id);
          const list = sec.list.filter(x => x.id !== sd.id), mine = sec.list.find(x => x.id === sd.id);
          const before = shownIds[sd.to];
          const at = before ? list.findIndex(x => x.id === before) : list.findIndex(x => x.id === shownIds.at(-1)) + 1;
          list.splice(at < 0 ? list.length : at, 0, mine);
          const spaceId = space.id;
          cx.timer.after(slide.duration, cx => {
            if (this.secDrag !== sd) return;
            const all = shared("tab-sections") ?? {};
            sd.saved = true;
            setShared("tab-sections", { ...all, [spaceId]: { ...(all[spaceId] ?? sec), list } });
            cx.notify();
          });
          // However the regrouping goes, let go after a while.
          cx.timer.after(1500, cx => { if (this.secDrag === sd) { this.secDrag = null; cx.notify(); } });
          cx.notify();
          return;
        }
        const d = this.drag;
        if (!d || d.settle) return;
        if (!d.moved) { this.drag = null; return; }
        // Glide into its place, then hand over to the bar's new order.
        d.settle = true;
        const c = d.c;
        d.dx = c ? c.x - d.x0 : 0;
        if (c && c.k !== d.from) {
          // It joins the section it landed in, at its place there.
          if (c.sec !== secOf(shown[d.from])) {
            const all = shared("tab-sections") ?? {};
            setShared("tab-sections", { ...all, [space.id]: { ...sec, of: { ...sec.of, [d.id]: c.sec } } });
          }
          const ids = shown.map(x => x.id).filter(x => x !== d.id);
          const at = ids.indexOf(shown[c.k].id) + (c.end ? 1 : 0);
          run("tab.move", { id: d.id, index: at + 1 });
        }
        cx.timer.after(200, cx => { if (this.drag === d) { this.drag = null; cx.notify(); } });
        cx.notify();
      })
      .on_scroll_wheel((e, cx) => { this.wheel(e); this.measure(cx); })
      .when(Boolean(sidebar?.hidden), el => el.child(h_flex().h(TAB_HEIGHT).self_end().flex_none().items_center()
        .child(Button.new("restore-sidebar").size(28).flex_none().flex().items_center().justify_center().rounded(6)
          .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).focus(s => s.bg(t.selected))
          .accessibility_label("Show sidebar").tooltip("Show sidebar").on_mouse_down("left", stop)
          .on_click(toggleSidebar).child(svg("mods/workspace-chrome/sidebar.svg").size(15)))))
      .when(hiddenLeft.length > 0, el => el.child(more("left", hiddenLeft)))
      .child(div().relative().flex_initial().min_w(0).h_full()
        .child(h_flex().id("tab-scroll").relative().h_full().items_end().overflow_x_scroll().track_scroll(this.scroll)
          .on_size_change((_size, cx) => { if (active >= 0) { this.scroll.scroll_to_item(active); cx.notify(); } this.measure(cx); })
          .children(shown.map((c, i) => item(c, i)))
          .when(Boolean(drag), el => el.child(div().absolute().bottom(0)
            // Within 36px of the place it would land, it clicks into it (a quick glide in and out).
            .left(!drag.settle && drag.c && Math.abs(drag.c.x - drag.x0 - drag.dx) <= 36 ? drag.c.x : drag.x0 + drag.dx)
            .transition("left", drag.settle ? slide : { duration: 70, easing: "ease-out" }).child(item(shown[drag.from], drag.from, true))))
          // A dragged section floats over everything: on the pointer, clicked into its place nearby,
          // gliding in when dropped.
          .when(Boolean(sghost) && !sdrag?.saved, el => el.child(h_flex().id("section-float").absolute().bottom(0).h(TAB_HEIGHT).items_center()
            .left(sghost.left).transition("left", sdrag.settle ? slide : { duration: 70, easing: "ease-out" }) // always declared: one added at the drop wouldn't animate
            .children(sghost.ks.map(k => item(shown[k], k, false, true))))))
        .when(hiddenLeft.length > 0, el => el.child(fade("left")))
        .when(hiddenRight.length > 0, el => el.child(fade("right"))))
      .when(hiddenRight.length > 0, el => el.child(more("right", hiddenRight)))
      .child(div().h(TAB_HEIGHT).self_end().flex_none().flex().items_center()
        .child(button("tab-new", svg("mods/workspace-chrome/plus.svg").size(15), "New tab", () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 }))))
      .child(div().flex_1())
      .child(h_flex().h(TAB_HEIGHT).self_end().flex_none().items_center()
        .when(panelIcons && enabled.includes("files"), el => el.child(panelButton("files", "Files", "mods/files/file.svg")))
        .when(panelIcons && enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))
        .when(w?.buttons, el => el.child(h_flex().ml(compact ? 0 : 16).gap(compact ? 4 : 8).flex_none()
          .child(button("minimize", windowIcon("min"), "Minimize", () => run("window.minimize"), !windows, captionSize))
          .child(button("maximize", windowIcon(w.maximized ? "restore" : "max"), w.maximized ? "Restore" : "Maximize", () => run("window.maximize"), !windows, captionSize))
          .child(button("close-window", windowIcon("close"), "Close window", () => run("window.close"), !windows, captionSize)))));
  }
}
