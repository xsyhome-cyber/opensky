// Converts a batch of physical desktop steps into non-destructive visual
// overlay marks (pulsing rings, drag trajectory arrows, and step badges)
// for Skydive-style on-screen guidance and action preview ("Simulate mode").

function togglePreviewCommand(input, language = "auto") {
  if (typeof input !== "string") return null;
  const trimmed = input
    .trim()
    .replace(/[。！.!]+$/u, "")
    .trim();
  const lower = trimmed.toLowerCase();
  if (/^(?:preview|simulate)(?: mode)? on$/.test(lower)) return true;
  if (/^(?:preview|simulate)(?: mode)? off$/.test(lower)) return false;
  if (["auto", "zh", "zh-Hans", "zh-Hant"].includes(language)) {
    if (
      /^(?:开启|開啟|打开|打開)(?:动作|動作)?(?:预演|預演)(?:模式)?$/u.test(
        trimmed,
      )
    )
      return true;
    if (
      /^(?:关闭|關閉|退出)(?:动作|動作)?(?:预演|預演)(?:模式)?$/u.test(trimmed)
    )
      return false;
  }
  return null;
}

function previewMarks(steps) {
  const marks = [];
  let cursor = { x: 500, y: 420 };
  steps.forEach((step, idx) => {
    const num = `#${idx + 1} `;
    const a = step.action;
    if (["label", "box", "line", "ring", "arrow", "clear_marks"].includes(a)) {
      marks.push(step);
      return;
    }
    if (Number.isFinite(step.x) && Number.isFinite(step.y)) {
      cursor = { x: step.x, y: step.y };
    }
    if (a === "drag") {
      marks.push({
        action: "ring",
        x: step.x,
        y: step.y,
        color: "ice",
      });
      marks.push({
        action: "arrow",
        x: step.x,
        y: step.y,
        toX: step.toX,
        toY: step.toY,
        color: "ice",
        dashed: true,
        text: `${num}Drag`,
      });
      cursor = { x: step.toX, y: step.toY };
      return;
    }
    if (a.includes("click") || a === "hold" || a === "move") {
      const verb =
        a === "double_click"
          ? "Double-click"
          : a === "right_click"
            ? "Right-click"
            : a === "hold"
              ? `Hold ${step.ms ?? 600}ms`
              : a === "move"
                ? "Move"
                : "Click";
      marks.push({
        action: "ring",
        x: cursor.x,
        y: cursor.y,
        color: a === "hold" ? "warn" : "ice",
        text: `${num}${verb}`,
      });
      return;
    }
    if (a === "type") {
      const snippet =
        step.text.length > 24 ? step.text.slice(0, 24) + "…" : step.text;
      marks.push({
        action: "label",
        x: cursor.x,
        y: Math.min(960, cursor.y + 42),
        color: "ok",
        text: `${num}Type “${snippet}”`,
      });
      return;
    }
    if (a === "press") {
      marks.push({
        action: "label",
        x: cursor.x,
        y: Math.min(960, cursor.y + 42),
        color: "accent",
        text: `${num}Press ${step.text}`,
      });
      return;
    }
    if (a === "scroll") {
      marks.push({
        action: "label",
        x: cursor.x,
        y: cursor.y,
        color: "accent",
        text: `${num}Scroll ${step.dy > 0 ? "↓" : "↑"} (${Math.abs(step.dy)})`,
      });
      return;
    }
    if (a === "open") {
      marks.push({
        action: "label",
        x: 500,
        y: 160,
        color: "ok",
        text: `${num}Open ${step.text}`,
      });
    }
  });
  return marks;
}

module.exports = { togglePreviewCommand, previewMarks };
