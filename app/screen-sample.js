// Both Electron's video frame and the Linux compositor supply native pixels.
// Keep the two edges inside the requested rectangle and return what we drew.
function detailRect(width, height, { x, y, w, h }) {
  const left = Math.ceil((width * x) / 1000);
  const top = Math.ceil((height * y) / 1000);
  const wide = Math.floor((width * (x + w)) / 1000) - left;
  const tall = Math.floor((height * (y + h)) / 1000) - top;
  if (!(
    wide > 0 &&
    tall > 0 &&
    left >= 0 &&
    top >= 0 &&
    left + wide <= width &&
    top + tall <= height
  ))
    throw Error("Invalid region");
  return {
    rect: { x: left, y: top, width: wide, height: tall },
    region: {
      x: (left * 1000) / width,
      y: (top * 1000) / height,
      w: (wide * 1000) / width,
      h: (tall * 1000) / height,
    },
  };
}

function drawScreen(canvas, source, rect, detail = false) {
  const { x, y, width, height } = rect;
  const scale = Math.min(1, 1440 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  canvas.getContext("2d").drawImage(source, x, y, width, height, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", detail ? 0.92 : 0.78);
}

// Freeze just this frame while encoding both images. Only the close-up goes
// to the model. The overview stays local for focus and later click checks.
function detailSample(canvas, video, box) {
  const sample = new VideoFrame(video, { timestamp: 0 });
  try {
    const { displayWidth: width, displayHeight: height } = sample;
    const { rect, region } = detailRect(width, height, box);
    return {
      frame: drawScreen(canvas, sample, { x: 0, y: 0, width, height }),
      image: drawScreen(document.createElement("canvas"), sample, rect, true),
      region,
    };
  } finally {
    sample.close();
  }
}

// Fast 16x9 luminance fingerprint for skipping clock/compression jitter frames.
function sampleFingerprint(rgba, width, height, cols = 16, rows = 9) {
  if (!rgba || width < cols || height < rows) return null;
  const out = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const y = Math.floor(((r + 0.5) * height) / rows);
    for (let c = 0; c < cols; c++) {
      const x = Math.floor(((c + 0.5) * width) / cols);
      const idx = (y * width + x) * 4;
      out[r * cols + c] =
        (rgba[idx] * 77 + rgba[idx + 1] * 150 + rgba[idx + 2] * 29) >> 8;
    }
  }
  return out;
}

function framesNearlyIdentical(a, b, tolerance = 3) {
  if (!a || !b || a.length !== b.length) return false;
  let maxDiff = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = Math.abs(a[i] - b[i]);
    if (diff > tolerance) return false;
    if (diff > maxDiff) maxDiff = diff;
  }
  return maxDiff <= tolerance;
}

// Adaptive settle check for games: tolerates small ambient corner animations
// (<4% of cells) while waiting for match-3 cascades, puzzle mechanisms, or
// story dialogue typewriter lines to stop moving.
function isFrameCalm(a, b, { cellTolerance = 8, calmRatio = 0.96 } = {}) {
  if (!a || !b || a.length !== b.length || !a.length) return false;
  let calm = 0;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) <= cellTolerance) calm++;
  }
  return calm / a.length >= calmRatio;
}

// Draws a calibrated 0–1000 coordinate ruler grid onto a copy of the screenshot
// sent to the VLM (never altering the physical screen or Guard's clean frame),
// dramatically improving tile-center accuracy in match-3 & puzzle games.
function drawCoordinateGrid(canvas) {
  const { width: w, height: h } = canvas;
  if (!w || !h) return canvas;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.save();
  const fontSize = Math.max(
    11,
    Math.min(16, Math.round(Math.min(w, h) * 0.017)),
  );
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";

  // 100-unit major lines with dual-contrast shadow + cyan hairline
  for (let step = 100; step <= 900; step += 100) {
    const x = Math.round((w * step) / 1000) + 0.5;
    const y = Math.round((h * step) / 1000) + 0.5;

    ctx.strokeStyle = "rgba(0, 0, 0, 0.34)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();

    ctx.strokeStyle =
      step === 500 ? "rgba(126, 249, 255, 0.58)" : "rgba(126, 249, 255, 0.38)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // 50-unit edge tick marks for sub-tile interpolation
  ctx.strokeStyle = "rgba(126, 249, 255, 0.65)";
  ctx.lineWidth = 1.5;
  const tick = Math.max(5, Math.round(fontSize * 0.45));
  for (let step = 50; step <= 950; step += 100) {
    const x = Math.round((w * step) / 1000) + 0.5;
    const y = Math.round((h * step) / 1000) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, tick);
    ctx.moveTo(x, h - tick);
    ctx.lineTo(x, h);
    ctx.moveTo(0, y);
    ctx.lineTo(tick, y);
    ctx.moveTo(w - tick, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Axis coordinate pills along top and left edges
  const pillW = Math.round(fontSize * 2.35);
  const pillH = Math.round(fontSize * 1.35);
  const drawPill = (cx, cy, label) => {
    ctx.fillStyle = "rgba(10, 14, 22, 0.78)";
    ctx.fillRect(
      Math.round(cx - pillW / 2),
      Math.round(cy - pillH / 2),
      pillW,
      pillH,
    );
    ctx.fillStyle = "#7ef9ff";
    ctx.fillText(label, cx, cy);
  };
  for (let step = 100; step <= 900; step += 100) {
    const x = Math.round((w * step) / 1000);
    const y = Math.round((h * step) / 1000);
    drawPill(x, Math.round(pillH * 0.62), String(step));
    drawPill(Math.round(pillW * 0.58), y, String(step));
  }
  ctx.restore();
  return canvas;
}

if (typeof module !== "undefined")
  module.exports = {
    detailRect,
    drawScreen,
    detailSample,
    sampleFingerprint,
    framesNearlyIdentical,
    isFrameCalm,
    drawCoordinateGrid,
  };
