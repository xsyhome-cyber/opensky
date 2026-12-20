const test = require("node:test");
const assert = require("node:assert/strict");
const {
  local,
  validate,
  validateModel,
  InvalidPosition,
} = require("../app/commands");
const { windowsMouse, dragPath, waitSlices } = require("../app/input-guard");
const { Pointer } = require("../app/pointer");
const { cost, needsHand } = require("../app/controls/cost");
const { question } = require("../app/controls/question");
const { translate } = require("../app/i18n");
const { createRunner } = require("../app/headless/runner");

test("local commands and validation accept hold and drag in English and Chinese", () => {
  assert.deepEqual(local("hold"), { action: "hold", ms: 600 });
  assert.deepEqual(local("press and hold for 3 seconds"), {
    action: "hold",
    ms: 3000,
  });
  assert.deepEqual(local("长按", "zh-Hans"), { action: "hold", ms: 600 });
  assert.deepEqual(local("長按 2 秒", "zh-Hant"), {
    action: "hold",
    ms: 2000,
  });
  assert.deepEqual(local("drag from 120, 240 to 640, 500"), {
    action: "drag",
    x: 120,
    y: 240,
    toX: 640,
    toY: 500,
  });
  assert.deepEqual(local("从 100 200 拖到 800 600", "zh-Hans"), {
    action: "drag",
    x: 100,
    y: 200,
    toX: 800,
    toY: 600,
  });

  validateModel([
    { action: "hold", x: 300, y: 400, ms: 800, effect: "none" },
    {
      action: "drag",
      x: 100,
      y: 200,
      toX: 500,
      toY: 600,
      ms: 150,
      effect: "none",
    },
  ]);

  assert.throws(
    () => validate([{ action: "drag", x: 100, y: 200 }]),
    InvalidPosition,
  );
  assert.throws(
    () => validate([{ action: "drag", x: 100, y: 200, toX: 1200, toY: 500 }]),
    InvalidPosition,
  );
  assert.throws(
    () => validate([{ action: "hold", x: 100, y: 200, ms: 20 }]),
    /Hold 100–10000 ms/,
  );
});

test("windowsMouse and dragPath generate smooth absolute trajectory ending on target", () => {
  const down = windowsMouse({ x: 960, y: 540 }, [0, 0, 1920, 1080], 2);
  assert.equal(down.length, 40);
  assert.equal(down.readInt32LE(8), 32768);
  assert.equal(down.readInt32LE(12), 32768);
  assert.equal(down.readUInt32LE(20), 0xc001 | 2);

  const path = dragPath({ x: 100, y: 100 }, { x: 460, y: 300 });
  assert.ok(path.length >= 10 && path.length <= 36);
  assert.deepEqual(path.at(-1), { x: 460, y: 300 });

  let slices = 0;
  return assert.rejects(
    waitSlices(
      500,
      async () => {
        if (++slices === 3) throw Error("Cancelled");
      },
      async () => {},
    ),
    /Cancelled/,
  );
});

test("Pointer.borrowDrag pins the drag bounding box and restores cursor even on failure", async () => {
  const log = [];
  let at = { x: 25, y: 40 };
  const driver = {
    move(p) {
      at = { ...p };
      log.push(["move", p.x, p.y]);
    },
    pinBox(a, b) {
      log.push(["pinBox", a.x, a.y, b.x, b.y]);
    },
    unpin() {
      log.push(["unpin"]);
    },
    pressing: () => false,
  };
  const pointer = new Pointer({
    driver,
    cursor: () => ({ ...at }),
    delay: async () => {},
  });
  await pointer.borrowDrag(
    { x: 200, y: 150 },
    { x: 600, y: 450 },
    async () => {},
    async (from, to) => {
      at = { ...to };
      log.push(["drag", from.x, from.y, to.x, to.y]);
    },
  );
  assert.deepEqual(at, { x: 25, y: 40 });
  assert.deepEqual(log, [
    ["move", 200, 150],
    ["pinBox", 200, 150, 600, 450],
    ["drag", 200, 150, 600, 450],
    ["unpin"],
    ["move", 25, 40],
  ]);
});

test("cost, approval questions and headless runner handle hold and drag", async () => {
  assert.equal(
    cost({ action: "drag", x: 10, y: 10, toX: 80, y2: 80, effect: "none" }, {}),
    null,
  );
  assert.equal(
    cost(
      { action: "drag", x: 10, y: 10, toX: 80, toY: 80, effect: "move" },
      {},
    ),
    "move",
  );
  assert.equal(
    needsHand(
      { action: "drag", x: 10, y: 10, toX: 80, toY: 80 },
      "delete",
      null,
    ),
    true,
  );

  for (const locale of ["en", "ko", "zh-Hans", "zh-Hant"]) {
    const tr = (text, values) => translate(locale, text, values);
    const q1 = question(
      {
        step: { action: "drag", x: 10, y: 10, toX: 50, toY: 50 },
        item: { name: "Volume" },
      },
      tr,
    );
    assert.ok(q1.title.includes("Volume"));
    const q2 = question(
      { step: { action: "hold", x: 10, y: 10, ms: 800 } },
      tr,
    );
    assert.ok(q2.title.length > 0);
  }

  let cursor = { x: 0, y: 0 };
  const events = [];
  const runner = createRunner({
    platform: "win32",
    delay: async () => {},
    screen: {
      bounds: async () => ({ x: 0, y: 0, width: 1000, height: 1000 }),
      cursor: async () => ({ ...cursor }),
    },
    driver: {
      typing: () => false,
      active: () => 1,
      move: async (p) => {
        cursor = { ...p };
      },
      hold: async (p, opts) => {
        events.push(["hold", p.x, p.y, opts.ms]);
      },
      drag: async (from, to, opts) => {
        cursor = { ...to };
        await opts.check(to);
        events.push(["drag", from.x, from.y, to.x, to.y, opts.ms]);
      },
    },
  });
  await runner.act([
    { action: "hold", x: 200, y: 300, ms: 500 },
    { action: "drag", x: 200, y: 300, toX: 700, toY: 400, ms: 150 },
  ]);
  assert.deepEqual(events, [
    ["hold", 200, 300, 500],
    ["drag", 200, 300, 700, 400, 150],
  ]);
});
