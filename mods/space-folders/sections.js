// Sections: named groups of a space's tabs. Herdr has no such thing, so they live in shared state
// (SECTIONS, read by sheet-tabs too): per space, its sections in order and which section each tab
// is in. Tabs in none come first, without a heading. Herdr's own tab order is kept grouped the
// same way (normalize), so the tab bar, Cmd+number and tab.next/prev follow the sidebar.

import { div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { closeOverlay, openOverlay, run, setShared, shared, spaces } from "herdr";
import { MOD } from "./folders.js";
import { icon } from "./menus.js";

export const SECTIONS = "tab-sections";

const all = () => shared(SECTIONS) ?? {};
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

export function newSection(space, name, tab = null) {
  const d = sectionsOf(space), id = `sec${Date.now().toString(36)}`;
  save(space, { list: [...d.list, { id, name }], of: tab ? { ...d.of, [tab]: id } : d.of });
  return id;
}

export function renameSection(space, id, name) {
  const d = sectionsOf(space);
  save(space, { ...d, list: d.list.map(x => x.id === id ? { ...x, name } : x) });
}

export function deleteSection(space, id) {
  const d = sectionsOf(space);
  save(space, { list: d.list.filter(x => x.id !== id), of: Object.fromEntries(Object.entries(d.of).filter(([, s]) => s !== id)) });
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
export class SectionKeeper {
  constructor() {
    this.seen = null; // tab ids already known, per space
    this.front = {}; // the shown tab of each space, at the last look
  }

  keep() {
    const ws = spaces().filter(w => !w.machine);
    if (this.seen) for (const w of ws) {
      const before = this.seen[w.id];
      if (!before) continue;
      const from = this.front[w.id] && sectionIdOf(w.id, this.front[w.id]);
      for (const c of w.tabs ?? []) if (!before.has(c.id) && from && !sectionIdOf(w.id, c.id)) setSection(w.id, c.id, from);
    }
    this.seen = Object.fromEntries(ws.map(w => [w.id, new Set((w.tabs ?? []).map(c => c.id))]));
    for (const w of ws) { const on = (w.tabs ?? []).find(c => c.active); if (on) this.front[w.id] = on.id; }
    for (const w of spaces().filter(x => !x.machine)) normalize(w);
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

// A sidebar tab's right-click: sections to move it to, a new one, and Herdr's own tab menu.
export function openTabMenu(space, tab) {
  const n = sectionsOf(space).list.length;
  openOverlay({ mod: MOD, kind: "popup", width: 220, height: Math.min(420, 31 * (n + 4) + 30), props: { sectionTabMenu: { space, tab } } });
}

export function openSectionMenu(space, section) {
  openOverlay({ mod: MOD, kind: "popup", width: 200, height: 4 * 31 + 20, props: { sectionMenu: { space, section } } });
}

const rows = (t, items, close) => items.map((item, i) => {
  const row = h_flex().id(`section-menu-${i}`).h(31).px(8).gap(9).rounded(7).items_center().flex_none()
    .text_color(item.disabled ? t.dim : t.foreground).hover((s) => s.bg(t.hover)).cursor_pointer()
    .on_click(() => { close(); if (!item.disabled) item.action(); })
    .child(icon(item.icon, 14).text_color(t.muted))
    .child(div().flex_1().truncate().child(item.label));
  return item.separated ? v_flex().flex_none().child(div().mx(7).my(4).h(1).bg(t.border)).child(row) : row;
});

export class SectionTabMenu {
  constructor(options, cx) { this.options = options; this.focus = cx.focus_handle(); this.focus.focus(); }
  close() { closeOverlay(this.options.overlay); }
  render(t) {
    const { space, tab } = this.options.sectionTabMenu, here = sectionIdOf(space, tab);
    const items = [
      ...sectionsOf(space).list.map(x => ({ label: x.name, icon: x.id === here ? "check" : "layers", disabled: x.id === here, action: () => setSection(space, tab, x.id) })),
      ...(here ? [{ label: "섹션에서 빼기", icon: "x", action: () => setSection(space, tab, null) }] : []),
      { label: "새 섹션으로…", icon: "plus", separated: sectionsOf(space).list.length > 0, action: () => openSectionEdit(space, null, tab) },
      { label: "탭 메뉴…", icon: "settings", separated: true, action: () => openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: tab, space } } }) },
    ];
    return v_flex().id("section-tab-menu").track_focus(this.focus).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => { if (e.key === "escape") { this.close(); cx.stop_propagation(); } })
      .child(div().px(8).py(4).text_size(11).text_color(t.dim).child("섹션으로 옮기기"))
      .children(rows(t, items, () => this.close()));
  }
}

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
    return v_flex().id("section-menu").track_focus(this.focus).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => { if (e.key === "escape") { this.close(); cx.stop_propagation(); } })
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
    this.name = InputState.new({ value: sectionsOf(space).list.find(x => x.id === section)?.name ?? "", placeholder: "예: 장애 대응" });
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
