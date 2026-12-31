// Sections: named groups of a space's tabs. Herdr has no such thing, so they live in shared state
// (SECTIONS, read by sheet-tabs too): per space, its sections in order and which section each tab
// is in. Tabs in none come first, without a heading. Herdr's own tab order is kept grouped the
// same way (normalize), so the tab bar, Cmd+number and tab.next/prev follow the sidebar.

import { div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { closeOverlay, machines, openOverlay, run, setShared, shared, spaces } from "herdr";
import { MOD } from "./folders.js";
import { icon } from "./menus.js";

export const SECTIONS = "tab-sections";

const all = () => shared(SECTIONS) ?? {};
// Each section has a color (a theme token, as folders use), like Chrome's tab groups: new ones
// take the first one no other section in the space has. sheet-tabs has the same list.
// In rainbow order, as the color picker shows them: theme tokens, or "#rrggbb" for the ones the
// theme doesn't have. inkOf(t, color) turns either into a color.
export const COLORS = [["ansi1", "Red"], ["#E8915A", "Orange"], ["ansi3", "Yellow"], ["#B5C95A", "Lime"], ["ansi6", "Cyan"],
  ["ansi4", "Blue"], ["ansi5", "Purple"], ["#E07BA8", "Pink"], ["#7D8FB3", "Slate"]];
export const inkOf = (t, color) => t[color] ?? color;
export const colorOf = (list, x) => x.color ?? COLORS[Math.max(0, list.findIndex(y => y.id === x.id)) % COLORS.length][0];
export const sectionsOf = (space) => ({ list: all()[space]?.list ?? [], of: all()[space]?.of ?? {} });

function save(space, d) {
  // Only tabs that still exist keep their place.
  const live = new Set((spaces().find(w => w.id === space)?.tabs ?? []).map(c => c.id));
  const of = Object.fromEntries(Object.entries(d.of).filter(([id, s]) => live.has(id) && d.list.some(x => x.id === s)));
  setShared(SECTIONS, { ...all(), [space]: { list: d.list, of } });
}

// The space's tabs by section: those in none first (section null), then each section, empty or not.
export function groups(w) {
  const { list, of } = sectionsOf(w.id), tabs = w.tabs ?? [];
  const known = new Set(list.map(x => x.id));
  const sectionOf = c => known.has(of[c.id]) ? of[c.id] : null;
  return [
    { section: null, tabs: tabs.filter(c => sectionOf(c) === null) },
    ...list.map(x => ({ section: x, tabs: tabs.filter(c => sectionOf(c) === x.id) })),
  ];
}

export function sectionIdOf(space, tab) {
  const { list, of } = sectionsOf(space);
  return list.some(x => x.id === of[tab]) ? of[tab] : null;
}

// Puts a tab in a section (null: none) and moves it to the end of that section's run.
export function setSection(space, tab, section) {
  const d = sectionsOf(space);
  save(space, { list: d.list, of: { ...d.of, [tab]: section } });
}

// Several tabs at once: pairs of [tab, section or null].
export function assignSections(space, pairs) {
  const d = sectionsOf(space);
  save(space, { list: d.list, of: { ...d.of, ...Object.fromEntries(pairs) } });
}

const LAST = "section-last-tab";
// Ctrl+n: the n-th section that has tabs in the shown space, at the tab last shown in it (else its first).
export function goSection(n) {
  const w = spaces().find(x => x.active);
  if (!w) return;
  const g = groups(w).filter(g => g.section && g.tabs.length)[n - 1];
  if (!g) return;
  const last = (shared(LAST) ?? {})[w.id]?.[g.section.id];
  run("tab.select", { id: (g.tabs.find(c => c.id === last) ?? g.tabs[0]).id });
}

export function newSection(space, name, tab = null) {
  const d = sectionsOf(space), id = `sec${Date.now().toString(36)}`;
  const used = d.list.map(x => colorOf(d.list, x));
  const color = (COLORS.find(([c]) => !used.includes(c)) ?? COLORS[d.list.length % COLORS.length])[0];
  save(space, { list: [...d.list, { id, name, color }], of: tab ? { ...d.of, [tab]: id } : d.of });
  return id;
}

export function renameSection(space, id, name) {
  const d = sectionsOf(space);
  save(space, { ...d, list: d.list.map(x => x.id === id ? { ...x, name } : x) });
}

export function paintSection(space, id, color) {
  const d = sectionsOf(space);
  save(space, { ...d, list: d.list.map(x => x.id === id ? { ...x, color } : x) });
}

export function deleteSection(space, id) {
  const d = sectionsOf(space);
  save(space, { list: d.list.filter(x => x.id !== id), of: Object.fromEntries(Object.entries(d.of).filter(([, s]) => s !== id)) });
}

// To place `index` among the sections (0: first).
export function moveSectionTo(space, id, index) {
  const d = sectionsOf(space), x = d.list.find(y => y.id === id);
  if (!x) return;
  const list = d.list.filter(y => y.id !== id);
  list.splice(Math.max(0, Math.min(index, list.length)), 0, x);
  save(space, { ...d, list });
}

export function moveSection(space, id, by) {
  const d = sectionsOf(space), i = d.list.findIndex(x => x.id === id), j = i + by;
  if (i < 0 || j < 0 || j >= d.list.length) return;
  const list = [...d.list];
  [list[i], list[j]] = [list[j], list[i]];
  save(space, { ...d, list });
}

// Keeps every space's tabs grouped as the sections say, and puts a new tab in the section of the
// tab that was shown before it. Called on every render of the list; does nothing when all is well.
// (Its back() is Cmd+Z: the tab shown before this one, skipping tabs closed since.)
export class SectionKeeper {
  constructor() {
    this.seen = null; // tab ids already known, per space
    this.front = {}; // the shown tab of each space, at the last look
    this.trail = []; // tabs shown before, "space|tab", oldest first (Cmd+Z goes back along it)
    this.here = null; // the tab shown now, "space|tab"
    this.goingBack = false; // set by back(): the tab left that way isn't added to the trail
    this.ahead = []; // tabs left by going back, newest last (Cmd+Shift+Z goes forward along it)
    this.goingForward = false; // set by forward(): moving on doesn't drop what's still ahead
  }

  back() { this.step(this.trail, () => { this.goingBack = true; if (this.here) this.ahead.push(this.here); }); }
  forward() { this.step(this.ahead, () => { this.goingForward = true; }); }

  // To the newest tab on `list` that still exists (dropping the closed ones on the way).
  step(list, before) {
    const ws = spaces().filter(w => !w.machine);
    while (list.length) {
      const [space, tab] = list.pop().split("|");
      const w = ws.find(x => x.id === space);
      if (!w?.tabs?.some(c => c.id === tab) || `${space}|${tab}` === this.here) continue;
      before();
      if (!w.active) run("space.select", { id: space });
      run("tab.select", { id: tab });
      return;
    }
  }

  keep() {
    const ws = spaces().filter(w => !w.machine);
    const w0 = ws.find(w => w.active), on0 = w0?.tabs?.find(c => c.active), now = on0 ? `${w0.id}|${on0.id}` : null;
    if (now && now !== this.here) {
      if (this.here && !this.goingBack) { this.trail.push(this.here); if (this.trail.length > 30) this.trail.shift(); }
      // Going somewhere new (not back or forward) leaves nothing ahead, as in a browser.
      if (!this.goingBack && !this.goingForward) this.ahead = [];
      this.goingBack = false;
      this.goingForward = false;
      this.here = now;
    }
    // Sections made before colors were stored took theirs from their place in the list, so moving
    // one recolored it: store the color each shows now, once, so it stays put.
    for (const w of ws) {
      const d = sectionsOf(w.id);
      if (d.list.some(x => !x.color)) save(w.id, { ...d, list: d.list.map(x => ({ ...x, color: colorOf(d.list, x) })) });
      // A color taken out of COLORS (green was): such a section gets the first one no other uses.
      const known = new Set(COLORS.map(([c]) => c)), e = sectionsOf(w.id);
      if (e.list.some(x => !known.has(x.color))) {
        const used = new Set(e.list.map(x => x.color));
        save(w.id, { ...e, list: e.list.map(x => {
          if (known.has(x.color)) return x;
          const c = (COLORS.find(([c]) => !used.has(c)) ?? COLORS[0])[0];
          used.add(c);
          return { ...x, color: c };
        }) });
      }
    }
    // Spaces whose tabs we can see now: this computer's, and those of machines that answer.
    const up = new Set(machines().filter(m => m.name && m.layout === "ready").map(m => m.name));
    const live = spaces().filter(w => !w.machine || up.has(w.machine));
    // A new tab goes at the end of the section of the tab shown before it; from a tab in none (or
    // none known), at the very bottom: the last section, or the end of a space without sections.
    if (this.seen) for (const w of live) {
      const before = this.seen[w.id];
      if (!before) continue;
      const list = sectionsOf(w.id).list;
      const from = (this.front[w.id] && sectionIdOf(w.id, this.front[w.id])) || list.at(-1)?.id || null;
      const tabs = w.tabs ?? [];
      for (const c of tabs) {
        if (before.has(c.id) || sectionIdOf(w.id, c.id)) continue;
        if (from) setSection(w.id, c.id, from);
        else if (tabs.at(-1)?.id !== c.id) run("tab.move", { id: c.id, index: tabs.length });
      }
    }
    this.seen = Object.fromEntries(live.map(w => [w.id, new Set((w.tabs ?? []).map(c => c.id))]));
    for (const w of live) { const on = (w.tabs ?? []).find(c => c.active); if (on) this.front[w.id] = on.id; }
    // The tab last shown in each section, for Ctrl+number and the top bar's folded labels.
    const last = shared(LAST) ?? {};
    for (const w of ws) {
      const on = (w.tabs ?? []).find(c => c.active), s = on && sectionIdOf(w.id, on.id);
      if (s && last[w.id]?.[s] !== on.id) setShared(LAST, { ...last, [w.id]: { ...last[w.id], [s]: on.id } });
    }
    for (const w of live) normalize(w);
  }
}

// Herdr's order made to match the sections: each tab not where the grouping puts it moves there.
function normalize(w) {
  const want = groups(w).flatMap(g => g.tabs).map(c => c.id);
  const now = (w.tabs ?? []).map(c => c.id);
  for (let i = 0; i < want.length; i++) {
    if (now[i] === want[i]) continue;
    run("tab.move", { id: want[i], index: i + 1 });
    now.splice(now.indexOf(want[i]), 1);
    now.splice(i, 0, want[i]);
  }
}

export function openSectionMenu(space, section) {
  openOverlay({ mod: MOD, kind: "popup", width: 268, height: 4 * 31 + 33 + 22, props: { sectionMenu: { space, section } } });
}

const rows = (t, items, close) => items.map((item, i) => {
  const row = h_flex().id(`section-menu-${i}`).h(31).px(8).gap(9).rounded(7).items_center().flex_none()
    .text_color(item.disabled ? t.dim : t.foreground).hover((s) => s.bg(t.hover)).cursor_pointer()
    .on_click(() => { close(); if (!item.disabled) item.action(); })
    .child(icon(item.icon, 14).text_color(t.muted))
    .child(div().flex_1().truncate().child(item.label));
  return item.separated ? v_flex().flex_none().child(div().mx(7).my(4).h(1).bg(t.border)).child(row) : row;
});

export class SectionMenu {
  constructor(options, cx) { this.options = options; this.focus = cx.focus_handle(); this.focus.focus(); }
  close() { closeOverlay(this.options.overlay); }
  render(t) {
    const { space, section } = this.options.sectionMenu;
    const list = sectionsOf(space).list, i = list.findIndex(x => x.id === section);
    const items = [
      { label: "이름 바꾸기…", icon: "square-pen", action: () => openSectionEdit(space, section) },
      { label: "위로", icon: "chevron-left", disabled: i <= 0, action: () => moveSection(space, section, -1) },
      { label: "아래로", icon: "chevron-down", disabled: i < 0 || i >= list.length - 1, action: () => moveSection(space, section, 1) },
      { label: "섹션 삭제 (탭은 남음)", icon: "x", separated: true, action: () => deleteSection(space, section) },
    ];
    const current = colorOf(list, list[i] ?? { id: section });
    const swatch = ([token, name]) => h_flex().id(`section-color-${token.replace("#", "")}`).size(26).items_center().justify_center().rounded(5)
      .tooltip(name).cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click(() => { paintSection(space, section, token); this.close(); })
      .child(h_flex().size(16).items_center().justify_center().rounded(4).bg(inkOf(t, token))
        .when(token === current, (el) => el.child(icon("check", 11).text_color(t.chrome))));
    return v_flex().id("section-menu").track_focus(this.focus).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => { if (e.key === "escape") { this.close(); cx.stop_propagation(); } })
      .child(h_flex().h(33).px(3).gap(2).items_center().flex_none().children(COLORS.map(swatch)))
      .children(rows(t, items, () => this.close()));
  }
}

// Naming a section: a new one (section null; the tab, if any, goes in it) or a rename.
export function openSectionEdit(space, section, tab = null) {
  openOverlay({ mod: MOD, kind: "dialog", width: 380, props: { sectionEdit: { space, section, tab } } });
}

export class SectionEdit {
  constructor(options, cx) {
    this.options = options;
    const { space, section } = options.sectionEdit;
    this.name = InputState.new({ value: sectionsOf(space).list.find(x => x.id === section)?.name ?? "", placeholder: "예: backlog, agent-platform" });
    this.name.on("submit", () => this.save());
    this.name.focus();
    cx.timer.after(300, () => this.name.focus());
  }
  close() { closeOverlay(this.options.overlay); }
  save() {
    const { space, section, tab } = this.options.sectionEdit, name = this.name.value().trim();
    if (!name) return;
    if (section) renameSection(space, section, name);
    else newSection(space, name, tab);
    this.close();
  }
  render(t) {
    const button = (key, label, primary, action) => h_flex().id(key).h(32).px(14).flex_none().items_center().rounded(8).border_1()
      .border_color(primary ? t.solid : t.input).bg(primary ? t.solid : t.raised).text_color(primary ? t.solid_foreground : t.foreground)
      .text_size(12.5).font_medium().cursor_pointer().hover((s) => s.opacity(0.88)).on_click(action).child(label);
    return v_flex().id("section-edit").w_full().p(20).gap(14).bg(t.popover).text_color(t.foreground)
      .on_key_down((e, cx) => { if (e.key === "escape") { this.close(); cx.stop_propagation(); } })
      .child(div().text_size(15).font_semibold().child(this.options.sectionEdit.section ? "섹션 이름 바꾸기" : "새 섹션"))
      .child(div().h(34).px(10).flex().items_center().rounded(8).border_1().border_color(t.input).bg(t.background)
        .child(Input.new(this.name).w_full().text_size(13).text_color(t.foreground)))
      .child(h_flex().gap(8).justify_end()
        .child(button("section-cancel", "취소", false, () => this.close()))
        .child(button("section-save", "저장", true, () => this.save())));
  }
}
