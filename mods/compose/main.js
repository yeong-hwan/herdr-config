// Compose: write here, where every key shows at once, and send the whole text to a terminal on
// Enter. For terminals on another machine, where each key's echo waits a round trip.
// Opened by space-folders.compose (Cmd+I) with the terminal that was focused; Shift+Enter is a
// new line, Esc closes without sending.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, TextareaState, Textarea } from "gpui-base";
import { closeOverlay, hc, props, run, terminals, theme } from "herdr";

export default class Compose extends View {
  init(_props, cx) {
    this.target = props()?.terminal ?? null;
    this.text = TextareaState.new({ placeholder: "Enter 보내기 · Shift+Enter 줄바꿈 · Esc 닫기", rows: 2 });
    this.text.set_auto_grow(2, 10);
    this.text.on("submit", () => this.send());
    this.text.focus();
    cx.timer.after(100, () => this.text.focus());
  }

  close() {
    closeOverlay(props().overlay);
    if (this.target) run("terminal.show", { terminal: this.target });
  }

  send() {
    if (this.sent) return;
    const text = this.text.value().replace(/\s+$/, "");
    this.sent = true;
    this.close();
    if (text && this.target) hc(["send", this.target, text]).catch(() => {});
  }

  render() {
    const t = theme();
    const k = terminals().find(x => x.address === this.target);
    const where = this.target?.includes("/") ? this.target.split("/")[0] : "this computer";
    return v_flex().size_full().p(10).gap(7).bg(t.popover).rounded(10).text_size(12.5)
      .on_key_down((e, cx) => {
        if (e.keystroke === "escape") { this.close(); cx.stop_propagation(); }
        else if (e.keystroke === "enter") { this.send(); cx.stop_propagation(); }
      })
      .child(h_flex().gap(6).items_center().text_size(11).text_color(t.dim)
        .child(div().child(`→ ${where}`))
        .child(div().truncate().child(k?.name || k?.title || this.target || "no terminal")))
      .child(Textarea.new(this.text));
  }
}
