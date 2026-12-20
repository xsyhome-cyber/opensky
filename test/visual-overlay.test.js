const test = require("node:test");
const assert = require("node:assert/strict");
const { local, validate, validateModel } = require("../app/commands");
const { togglePreviewCommand, previewMarks } = require("../app/preview-plan");
const { createRunner } = require("../app/headless/runner");

test("ring, arrow, clear_marks and color themes validate cleanly", () => {
  assert.deepEqual(local("clear marks"), { action: "clear_marks" });
  assert.deepEqual(local("清除标注", "zh-Hans"), { action: "clear_marks" });
  assert.deepEqual(local("清空螢幕標註。", "zh-Hant"), {
    action: "clear_marks",
  });

  validateModel([
    {
      action: "ring",
      x: 320,
      y: 240,
      text: "Click Layer Mask here",
      color: "ice",
      effect: "none",
    },
    {
      action: "arrow",
      x: 150,
      y: 200,
      toX: 480,
      toY: 360,
      text: "Drag to timeline",
      color: "ok",
      effect: "none",
    },
    { action: "clear_marks", effect: "none" },
  ]);

  assert.throws(
    () => validate([{ action: "ring", x: 300, y: 200, color: "pink" }]),
    /Unsupported mark color/,
  );
  assert.throws(
    () => validate([{ action: "arrow", x: 100, y: 100 }]),
    /Invalid position/,
  );
});

test("preview mode toggles in English and Chinese and converts physical plans into visual marks", () => {
  assert.equal(togglePreviewCommand("preview mode on"), true);
  assert.equal(togglePreviewCommand("simulate off"), false);
  assert.equal(togglePreviewCommand("开启预演模式", "zh-Hans"), true);
  assert.equal(togglePreviewCommand("關閉動作預演。", "zh-Hant"), false);
  assert.equal(togglePreviewCommand("click Save"), null);

  const marks = previewMarks([
    { action: "click", x: 200, y: 150, effect: "none" },
    { action: "drag", x: 200, y: 150, toX: 600, toY: 400, effect: "none" },
    { action: "type", text: "Hello Skydive", effect: "none" },
    { action: "press", text: "enter", effect: "none" },
  ]);
  assert.equal(marks[0].action, "ring");
  assert.match(marks[0].text, /#1 Click/);
  assert.equal(marks[2].action, "arrow");
  assert.equal(marks[2].dashed, true);
  assert.match(marks[3].text, /#3 Type/);
  assert.match(marks[4].text, /#4 Press enter/);
});

test("headless runner forwards ring, arrow and clear_marks to onMark without sending input", async () => {
  const received = [];
  const runner = createRunner({
    platform: "win32",
    delay: async () => {},
    onMark: (mark) => received.push(mark),
    screen: {
      bounds: async () => ({ x: 0, y: 0, width: 1000, height: 1000 }),
      cursor: async () => ({ x: 0, y: 0 }),
    },
    driver: {
      typing: () => false,
      click: assert.fail,
      move: assert.fail,
    },
  });
  await runner.act([
    { action: "ring", x: 400, y: 500, color: "warn", text: "Here" },
    { action: "arrow", x: 100, y: 200, toX: 400, toY: 500, color: "ice" },
    { action: "clear_marks" },
  ]);
  assert.equal(received.length, 3);
  assert.equal(received[0].action, "ring");
  assert.equal(received[0].color, "warn");
  assert.equal(received[1].action, "arrow");
  assert.equal(received[1].toX, 400);
  assert.equal(received[2].action, "clear_marks");
});
