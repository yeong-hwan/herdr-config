// Sections live on the machine their space lives on (~/.config/herdr-app/sections.json there, ids
// without the machine/ prefix), so every computer that shows a space shows the same sections.
// The rest of the mod still reads and writes shared "tab-sections"; this keeps the two in step,
// space by space: whichever side changed since the last sync wins.
import { exec, machines, setShared, shared } from "herdr";
import { SECTIONS } from "./sections.js";

const FILE = '"$HOME/.config/herdr-app/sections.json"';
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// "m/x" <-> "x" for the space key and the tab ids in `of`; this machine (null) has no prefix.
const strip = (m, id) => (m && id.startsWith(m + "/") ? id.slice(m.length + 1) : id);
const add = (m, id) => (m ? `${m}/${id}` : id);
const mapOf = (e, f) => ({ ...e, of: Object.fromEntries(Object.entries(e.of ?? {}).map(([k, v]) => [f(k), v])) });
const mine = (m, key) => (m ? key.startsWith(m + "/") : !key.includes("/"));

const base = {}; // per machine: what both sides agreed on at the last sync

async function syncMachine(m) {
  const on = m ?? undefined;
  const r = await exec("sh", ["-c", `cat ${FILE} 2>/dev/null`], { on, timeout: 10000 });
  let file = {};
  try { if (r.stdout.trim()) file = JSON.parse(r.stdout); } catch { return; } // half-written: next round
  const all = shared(SECTIONS) ?? {};
  const local = {};
  for (const [k, e] of Object.entries(all)) if (mine(m, k)) local[strip(m, k)] = mapOf(e, id => strip(m, id));

  const b = base[m ?? ""], out = {};
  for (const k of new Set([...Object.keys(file), ...Object.keys(local)])) {
    const f = file[k], l = local[k];
    // ponytail: both sides changed one space between two syncs -> the file wins, the other edit is lost.
    const v = !b ? (f ?? l) : same(l, b[k]) ? f : same(f, b[k]) ? l : f;
    if (v) out[k] = v;
  }
  if (!same(out, file)) {
    const text = JSON.stringify(out);
    await exec("sh", ["-c", `mkdir -p "$(dirname ${FILE})" && printf %s "$1" > ${FILE}.tmp && mv ${FILE}.tmp ${FILE}`, "sh", text], { on, timeout: 10000 });
  }
  if (!same(out, local)) {
    const next = Object.fromEntries(Object.entries(shared(SECTIONS) ?? {}).filter(([k]) => !mine(m, k)));
    for (const [k, e] of Object.entries(out)) next[add(m, k)] = mapOf(e, id => add(m, id));
    setShared(SECTIONS, next);
  }
  base[m ?? ""] = out;
}

export function syncSections(cx) {
  let busy = false;
  cx.timer.every(3000, cx => cx.spawn(async () => {
    if (busy) return;
    busy = true;
    try {
      for (const { name, layout } of machines()) if (layout === "ready") await syncMachine(name).catch(() => {});
    } finally { busy = false; }
  }));
}
