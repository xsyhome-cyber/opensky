const test = require("node:test");
const assert = require("node:assert/strict");
const {
  toggleGameModeCommand,
  detectContinuousProfile,
  usesCoordinateGrid,
  continuousBudget,
  continuousPrompt,
  recordMemoryNote,
  compactRoundMessages,
} = require("../app/game-mode");
const { validate } = require("../app/commands");
const {
  sampleFingerprint,
  isFrameCalm,
  drawCoordinateGrid,
} = require("../app/screen-sample");
const { CustomGateway } = require("../app/vercel");
const { Guard } = require("../app/controls/guard");

const picture = (label) =>
  "data:image/jpeg;base64," + Buffer.from(label).toString("base64");

function toolReply(id, args) {
  return new Response(
    JSON.stringify({
      choices: [
        {
          message: {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id,
                type: "function",
                function: {
                  name: "desktop",
                  arguments: JSON.stringify(args),
                },
              },
            ],
          },
        },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function textReply(content) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { role: "assistant", content } }],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

test("toggles and auto-detects match-3, puzzle, story, and continuous profiles in Chinese and English", () => {
  assert.equal(toggleGameModeCommand("开启消消乐模式", "zh-Hans"), "match3");
  assert.equal(
    toggleGameModeCommand("開啟解謎遊戲模式。", "zh-Hant"),
    "puzzle",
  );
  assert.equal(toggleGameModeCommand("开启解迷模式", "zh-Hans"), "puzzle");
  assert.equal(toggleGameModeCommand("进入剧情模式！", "zh-Hans"), "story");
  assert.equal(
    toggleGameModeCommand("开启连续观察模式", "zh-Hans"),
    "continuous",
  );
  assert.equal(toggleGameModeCommand("关闭游戏模式", "zh-Hans"), "off");
  assert.equal(toggleGameModeCommand("match-3 mode on", "en"), "match3");
  assert.equal(toggleGameModeCommand("visual novel mode on", "en"), "story");
  assert.equal(toggleGameModeCommand("game mode off", "en"), "off");
  assert.equal(toggleGameModeCommand("点击保存", "zh-Hans"), null);

  assert.equal(detectContinuousProfile("帮我通关这局开心消消乐"), "match3");
  assert.equal(
    detectContinuousProfile("帮我玩这个解迷游戏破译密码锁"),
    "puzzle",
  );
  assert.equal(
    detectContinuousProfile("帮我自动过剧情到下一个对话选项"),
    "story",
  );
  assert.equal(
    detectContinuousProfile("一直观察屏幕直到渲染完成"),
    "continuous",
  );
  assert.equal(detectContinuousProfile("点击确定按钮"), null);
  assert.equal(detectContinuousProfile("走下一步", "match3"), "match3");

  assert.equal(usesCoordinateGrid("match3"), true);
  assert.equal(usesCoordinateGrid("puzzle"), true);
  assert.equal(usesCoordinateGrid("story"), false);
  assert.match(continuousPrompt("match3"), /orthogonal/i);
  assert.match(continuousPrompt("puzzle"), /Clues:\[/);
  assert.match(continuousPrompt("story"), /Plot:\[/);
});

test("validates configurable wait ms/settle, adaptive frame calm check, and coordinate grid drawing", () => {
  assert.deepEqual(
    validate([{ action: "wait", ms: 1600, settle: true, effect: "none" }]),
    [{ action: "wait", ms: 1600, settle: true, effect: "none" }],
  );
  assert.throws(() => validate([{ action: "wait", ms: 50 }]), /Wait 100–10000/);
  assert.throws(
    () => validate([{ action: "wait", settle: "yes" }]),
    /Invalid settle/,
  );

  // Simulate 64x36 RGBA buffer: active cascade (30% changing) vs settled with 2% corner sparkle
  const w = 64,
    h = 36;
  const base = new Uint8Array(w * h * 4).fill(100);
  const cascading = new Uint8Array(base);
  for (let i = 0; i < Math.floor(w * h * 0.35) * 4; i++) cascading[i] = 220;
  const sparkling = new Uint8Array(base);
  for (let i = 0; i < Math.floor(w * h * 0.015) * 4; i++) sparkling[i] = 220;

  const fpBase = sampleFingerprint(base, w, h, 16, 9);
  const fpCascade = sampleFingerprint(cascading, w, h, 16, 9);
  const fpSparkle = sampleFingerprint(sparkling, w, h, 16, 9);
  assert.equal(isFrameCalm(fpBase, fpCascade), false);
  assert.equal(isFrameCalm(fpBase, fpSparkle), true);

  // Verify drawCoordinateGrid draws 100..900 rulers and labels cleanly
  const labels = [];
  let strokes = 0;
  const mockCanvas = {
    width: 1280,
    height: 720,
    getContext() {
      return {
        save() {},
        restore() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        stroke() {
          strokes++;
        },
        fillRect() {},
        fillText(text) {
          labels.push(text);
        },
      };
    },
  };
  drawCoordinateGrid(mockCanvas);
  assert(strokes >= 20);
  assert(
    labels.includes("100") && labels.includes("500") && labels.includes("900"),
  );
  assert.equal(labels.length, 18);
});

test("continuous observation supports >20 rounds, puzzle >3 zooms, coordinate grid frames, and memory compaction", async () => {
  let round = 0;
  const seenBodies = [];
  const continuousStates = [];
  const done = [];
  const errors = [];

  const client = new CustomGateway(
    "",
    {
      model: "vision-pro",
      baseUrl: "https://example.com/v1",
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      setContinuous: (flag) => continuousStates.push(flag),
      frame: async () => picture("clean-" + round),
      gridFrame: async () => picture("gridded-" + round),
      zoom: async (box) => ({
        image: picture("zoom-" + round),
        frame: picture("clean-zoom-" + round),
        region: box,
      }),
      bind: () => async () => "The screen changed.",
      done: (msg) => done.push(msg),
      error: (msg) => errors.push(msg),
    },
    async (_url, init) => {
      const body = JSON.parse(init.body);
      seenBodies.push(body);
      round++;
      // Perform 5 close-up zooms (exceeding office 3-zoom cap) across a 25-round puzzle run
      if (round <= 10 && round % 2 === 1) {
        return toolReply("call-" + round, {
          note: `Clues:[code-${round}] | Inventory:[key]`,
          steps: [
            { action: "zoom", x: 200, y: 200, w: 200, h: 200, effect: "none" },
          ],
        });
      }
      if (round <= 25) {
        return toolReply("call-" + round, {
          note: `Clues:[7391] | Tried:[slot-${round}]`,
          steps: [
            { action: "click", x: 450, y: 520, effect: "none" },
            { action: "wait", ms: 800, settle: true, effect: "none" },
          ],
        });
      }
      return textReply("谜题已解开，房门已打开！");
    },
  );

  await client.ask("帮我解开这个密室逃脱解谜游戏的密码锁");
  assert.deepEqual(errors, []);
  assert.deepEqual(done, ["谜题已解开，房门已打开！"]);
  assert.equal(round, 26);
  assert.deepEqual(continuousStates, [true, false]);

  // First full-screen frame used gridded screenshot
  const firstImg = seenBodies[0].messages.at(-1).content.at(-1).image_url.url;
  assert.equal(firstImg, picture("gridded-0"));

  // Round 26 kept compacted message window while preserving working memory notes
  const finalMessages = seenBodies.at(-1).messages;
  assert(
    finalMessages.length <= 38,
    `Expected compacted messages <= 38, got ${finalMessages.length}`,
  );
  const lastUserText = finalMessages.at(-1).content[0].text;
  assert.match(lastUserText, /Working memory:/);
  assert.match(lastUserText, /Clues:\[7391\]/);

  // Verify standalone helper bounds
  assert.equal(continuousBudget("puzzle").maxRounds, 80);
  assert.equal(continuousBudget("puzzle").maxZooms, 16);
  assert.equal(continuousBudget(null).maxRounds, 20);
  const msgs = [{ role: "system" }, { role: "user" }];
  for (let i = 0; i < 15; i++) {
    msgs.push({ role: "assistant" }, { role: "tool" }, { role: "user" });
    compactRoundMessages(msgs, 10);
  }
  assert(msgs.length <= 36);
  let ledger = [];
  for (let i = 0; i < 22; i++) {
    ledger = recordMemoryNote(ledger, i, `Note ${i}`, [], "Changed");
  }
  assert.equal(ledger.length, 18);
});

test("Guard continuousMode tolerates live game animations, advances same-spot story dialogue, and still reviews pay effects", async () => {
  let screenState = "line-1-idle-a";
  let approvals = 0;
  const guard = new Guard({
    access: {
      close() {},
      run: async () => null,
      focus: async () => ({
        window: "game-win",
        frame: { x: 0, y: 0, width: 1280, height: 720 },
      }),
    },
    bounds: () => ({ x: 0, y: 0, width: 1280, height: 720 }),
    read: async () => screenState,
    approve: async () => {
      approvals++;
      return true;
    },
    // Simulate a visual novel where the dialogue box corner patch at (780, 860)
    // has idle particle animation before click, or stays visually static at the
    // click spot while dialogue text changes elsewhere on the full screen.
    patchMatches: (oldFrame, newFrame, step) => {
      if (step.action === "wait") return oldFrame === newFrame;
      // During pre-click recheck ("idle-a" -> "idle-b"), animation moved pixels!
      if (oldFrame.endsWith("idle-a") && newFrame.endsWith("idle-b"))
        return false;
      // Across dialogue lines ("line-1..." -> "line-2..."), corner patch looks identical!
      return true;
    },
    showLabel() {},
    delay: async () => {},
    reviewMode: () => "all",
    front: () => ({ id: "vn.exe", name: "VisualNovel" }),
    clicks: () => 0,
    strokes: () => 0,
    inFront: () => "game-win",
  });

  guard.continuousMode = true;

  // Advance 4 consecutive dialogue lines by clicking the exact same spot (780, 860)
  // even while idle animations change the patch before each click!
  for (let line = 1; line <= 4; line++) {
    const baseline = `line-${line}-idle-a`;
    guard.saw(baseline, { clicks: 0, strokes: 0 });
    const step = { action: "click", x: 780, y: 860, effect: "none" };
    // Idle animation ticks before click executes
    screenState = `line-${line}-idle-b`;
    const before = await guard.before(step, async () => {});
    await guard.recheck(before, step);
    // Click advances dialogue text elsewhere on screen
    screenState = `line-${line + 1}-idle-a`;
    const feedback = await guard.after(step, null, {
      arrived: true,
      settle: false,
    });
    assert.match(feedback, /The screen changed/);
  }
  // Harmless gameplay clicks did not spam approval dialogs
  assert.equal(approvals, 0);

  // Sensitive in-app purchase ("pay") STILL requires user approval even in continuousMode!
  guard.saw(screenState, { clicks: 0, strokes: 0 });
  await guard.before(
    { action: "click", x: 500, y: 500, effect: "pay" },
    async () => {},
  );
  assert.equal(approvals, 1);
});

test("HuniePop real-world regressions: large board zoom, animated detail.js zoom, unfocused window shift, two-click swap, and self-healing Invalid region", async () => {
  const { bindScreen } = require("../app/controls/detail");
  assert.equal(detectContinuousProfile("帮我消除一下"), "match3");
  assert.equal(detectContinuousProfile("帮我玩这关"), "continuous");
  assert.equal(
    detectContinuousProfile(
      "Carry on with this request. Part of it may already be done: 帮我玩",
      null,
      "match3",
    ),
    "match3",
  );

  // Unfocused Explorer -> HuniePop focus shift + animated board + two-click swap
  let currentWindow = "explorer-win";
  let currentFrame = picture("board-idle-1");
  const executed = [];
  const guard = new Guard({
    access: {
      close() {},
      // Explorer had a UIA button at (300, 400) that disappears once HuniePop activates
      run: async (op) =>
        op === "snapshot"
          ? {
              window: currentWindow,
              controls: [
                {
                  id: "exp-btn",
                  role: "button",
                  name: "Folder",
                  x: 250,
                  y: 350,
                  width: 120,
                  height: 100,
                },
              ],
            }
          : false,
      focus: async () =>
        currentWindow
          ? {
              window: currentWindow,
              frame: { x: 0, y: 0, width: 1280, height: 720 },
            }
          : null,
    },
    bounds: () => ({ x: 0, y: 0, width: 1280, height: 720 }),
    read: async () => currentFrame,
    approve: async () => true,
    patchMatches: (a, b) => a === b,
    showLabel() {},
    delay: async () => {},
    reviewMode: () => "matters",
    front: () => ({ id: "huniepop.exe", name: "HuniePop" }),
    clicks: () => 0,
    strokes: () => 0,
    inFront: () => currentWindow,
  });

  const errors = [];
  const done = [];
  let callNum = 0;

  const client = new CustomGateway(
    "",
    {
      model: "vision-pro",
      baseUrl: "https://example.com/v1",
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      setContinuous: (flag) => {
        guard.continuousMode = flag;
      },
      frame: async () => {
        guard.saw(currentFrame, guard.hands());
        return currentFrame;
      },
      observe: (f) => guard.observe(f, false),
      bind: (f) =>
        bindScreen(f, {
          guard,
          act: async (steps) => {
            for (const s of steps) {
              if (s.action === "wait") continue;
              // Animation + focus shift to HuniePop right before click/drag
              currentFrame = picture("board-animated-" + callNum);
              currentWindow = callNum % 2 === 0 ? "huniepop-win" : null;
              const before = await guard.before(s, async () => {});
              await guard.recheck(before, s);
              executed.push(s);
              currentFrame = picture("board-after-" + executed.length);
              await guard.after(s, null, { arrived: true, settle: false });
            }
            return "The screen changed.";
          },
          shared: () => ({
            id: 1,
            scaleFactor: 1,
            rotation: 0,
            bounds: { x: 0, y: 0, width: 1280, height: 720 },
          }),
          reviewing: () => false,
          reviewCount: () => 0,
          media: async (kind, box) => {
            if (kind === "zoom") {
              // Live animation moved pixels between overview and zoom capture!
              currentFrame = picture("board-zoom-animated");
              return {
                frame: currentFrame,
                image: picture("closeup-board"),
                region: box,
              };
            }
            return currentFrame;
          },
          patchMatches: (a, b) => a === b,
        }),
      zoom: (box, _frame, bound) => bound.zoom(box),
      done: (msg) => done.push(msg),
      error: (msg) => errors.push(msg),
    },
    async () => {
      callNum++;
      if (callNum === 1) {
        // Large 580x790 board zoom exceeding old 500x500 limit, with floats & extra gateway field!
        return toolReply("hp-1", {
          note: "Zooming board",
          steps: [
            {
              action: "zoom",
              x: 18.4,
              y: 235.7,
              w: 585.2,
              h: 790.8,
              settle: false,
              effect: "none",
            },
          ],
        });
      }
      if (callNum === 2) {
        // Mistaken double-zoom while already zoomed -> must self-heal instead of crashing!
        return toolReply("hp-2", {
          steps: [
            { action: "zoom", x: 100, y: 100, w: 300, h: 300, effect: "none" },
          ],
        });
      }
      if (callNum === 3) {
        // Self-corrected close-up drag with boundary x=1000 clamping + trailing wait
        return toolReply("hp-3", {
          note: "Swap hearts",
          steps: [
            {
              action: "drag",
              x: 200,
              y: 500,
              toX: 1000,
              toY: 500,
              ms: 110,
              effect: "none",
            },
            { action: "wait", ms: 1600, settle: true, effect: "none" },
          ],
        });
      }
      if (callNum === 4) {
        // Two-click tile swap in one batch on full screen
        return toolReply("hp-4", {
          note: "Two-click swap",
          steps: [
            { action: "click", x: 240, y: 460, effect: "none" },
            { action: "click", x: 315, y: 460, effect: "none" },
            { action: "wait", ms: 1600, settle: true, effect: "none" },
          ],
        });
      }
      return textReply("本轮消除完成！");
    },
  );

  await client.ask("帮我消除");
  assert.deepEqual(errors, []);
  assert.deepEqual(done, ["本轮消除完成！"]);
  assert.equal(executed.length, 3);
  assert.equal(executed[0].action, "drag");
  assert.equal(executed[1].action, "click");
  assert.equal(executed[2].action, "click");
});
