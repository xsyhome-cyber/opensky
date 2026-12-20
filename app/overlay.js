// Corner shapes follow the system, as in Opensky's other windows.
if (!/Mac/.test(navigator.platform))
  document.documentElement.classList.add("win");
if (navigator.platform.startsWith("Win"))
  document.documentElement.classList.add("windows");
// The full-screen window can be a fraction of a DIP wider than the monitor.
// Position its marks from the native pixel offset when supplied.
function overlayPoint({ x, y }, pixel) {
  if (pixel)
    return { x: pixel.x / devicePixelRatio, y: pixel.y / devicePixelRatio };
  return { x: (x * innerWidth) / 1000, y: (y * innerHeight) / 1000 };
}
const place = (el, left, top, width, height) =>
  Object.assign(el.style, {
    left: left + "px",
    top: top + "px",
    width: width + "px",
    height: height + "px",
  });
const allowedThemes = new Set(["accent", "ice", "ok", "warn"]);
function add(action, color) {
  const el = document.createElement("div");
  const theme = allowedThemes.has(color) ? " theme-" + color : "";
  el.className = "mark " + action + theme;
  document.body.append(el);
  return el;
}
// A box stands a little outside its target, but never off the screen.
function drawBox(el, x, y, w, h) {
  const edge = 4;
  const left = Math.max(edge, x - 10);
  const top = Math.max(edge, y - 10);
  const right = Math.min(innerWidth - edge, x + w + 10);
  const bottom = Math.min(innerHeight - edge, y + h + 10);
  place(el, left, top, Math.max(0, right - left), Math.max(0, bottom - top));
}
// Pulsing highlight ring centered on (x, y) or wrapping (w, h).
function drawRing(el, x, y, w, h) {
  const sizeW = Math.max(48, w ? w + 20 : 52);
  const sizeH = Math.max(48, h ? h + 20 : 52);
  const cx = w ? x + w / 2 : x;
  const cy = h ? y + h / 2 : y;
  place(el, cx - sizeW / 2, cy - sizeH / 2, sizeW, sizeH);
}
function drawLine(el, x, y, w, h) {
  place(el, x, y, w, h);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.innerHTML = '<line x2="100%" y2="100%"/>';
  el.append(svg);
}
// Directional arrow from (x1, y1) to (x2, y2), optionally dashed for drag paths.
function drawArrow(el, x1, y1, x2, y2, dashed = false) {
  const pad = 18;
  const left = Math.min(x1, x2) - pad;
  const top = Math.min(y1, y2) - pad;
  const width = Math.max(1, Math.abs(x2 - x1) + pad * 2);
  const height = Math.max(1, Math.abs(y2 - y1) + pad * 2);
  place(el, left, top, width, height);
  if (dashed) el.classList.add("dashed");
  const sx = x1 - left,
    sy = y1 - top,
    ex = x2 - left,
    ey = y2 - top;
  const angle = Math.atan2(ey - sy, ex - sx);
  const head = 13;
  const ax = ex - head * Math.cos(angle - Math.PI / 6);
  const ay = ey - head * Math.sin(angle - Math.PI / 6);
  const bx = ex - head * Math.cos(angle + Math.PI / 6);
  const by = ey - head * Math.sin(angle + Math.PI / 6);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  const shaft = document.createElementNS("http://www.w3.org/2000/svg", "line");
  shaft.setAttribute("x1", String(sx));
  shaft.setAttribute("y1", String(sy));
  shaft.setAttribute("x2", String(ex));
  shaft.setAttribute("y2", String(ey));
  const tip = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "polyline",
  );
  tip.setAttribute("points", `${ax},${ay} ${ex},${ey} ${bx},${by}`);
  const origin = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "circle",
  );
  origin.setAttribute("cx", String(sx));
  origin.setAttribute("cy", String(sy));
  origin.setAttribute("r", "4.5");
  svg.append(shaft, tip, origin);
  el.append(svg);
}
// Opensky's own pointer, the peak of its logo. The tip is the exact place. It
// glides there from where it last was, and dips as it presses.
let peak;
function movePointer(step, pixel) {
  const { x, y } = overlayPoint(step, pixel);
  const at = `translate(${x}px, ${y}px)`;
  if (!peak?.isConnected) {
    peak = document.createElement("div");
    peak.innerHTML =
      '<svg viewBox="12 20 102 80"><path d="M18 87 65 29q4-5 7 1l37 57-38-24z"/></svg>';
    peak.className = "pointer";
    document.body.append(peak);
    // The first time, it comes up from a little below.
    peak.style.transform = at + " translate(40px, 60px)";
    void peak.offsetWidth;
  }
  peak.className = step.slow ? "pointer slow" : "pointer";
  peak.style.transform = at;
}
function tapPointer() {
  if (!peak) return;
  peak.classList.remove("tap");
  void peak.offsetWidth;
  peak.classList.add("tap");
}
sky.on("clear", () => document.body.replaceChildren());
sky.on("mark", (s, pixel) => {
  if (s.action === "clear_marks") {
    for (const node of [...document.querySelectorAll(".mark")]) node.remove();
    return;
  }
  if (s.action === "pointer") return movePointer(s, pixel);
  if (s.action === "tap") return tapPointer();
  if (s.action === "numbers") {
    document.body.replaceChildren();
    for (const [i, { x, y }] of s.points.entries()) {
      const badge = add("number");
      badge.style.left = x + "px";
      badge.style.top = y + "px";
      badge.textContent = String(i + 1);
    }
    return;
  }
  const el = add(s.action, s.color);
  const { x, y } = overlayPoint(s, pixel);
  if (s.action === "label") {
    place(el, x, y, 0, 0);
    return placeLabel(el, s, x, y);
  }
  if (s.action === "arrow") {
    const end = overlayPoint({ x: s.toX, y: s.toY });
    drawArrow(el, x, y, end.x, end.y, !!s.dashed);
    if (s.text) placeCaption(el, s.text);
    return;
  }
  const w = ((s.w || 0) * innerWidth) / 1000;
  const h = ((s.h || 0) * innerHeight) / 1000;
  if (s.action === "ring") drawRing(el, x, y, w, h);
  else if (s.action === "line") drawLine(el, x, y, w, h);
  else drawBox(el, x, y, w, h);
  if (s.text) placeCaption(el, s.text);
});
