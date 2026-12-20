const test = require("node:test");
const assert = require("node:assert/strict");
const { local } = require("../app/commands");
const { numberCommand } = require("../app/controls/numbers");
const {
  canonicalControlName,
  directTarget,
  findControl,
} = require("../app/controls/map");
const { Guard } = require("../app/controls/guard");

test("Chinese local commands launch common apps, folders and editing shortcuts", () => {
  assert.deepEqual(local("打开记事本", "zh-Hans", "win32"), {
    action: "open",
    text: "notepad",
  });
  assert.deepEqual(local("請幫我打開設定。", "zh-Hant", "win32"), {
    action: "open",
    text: "settings",
  });
  assert.deepEqual(local("打开资源管理器", "zh-Hans", "win32"), {
    action: "open",
    text: "files",
  });
  assert.deepEqual(local("打开下载文件夹", "zh-Hans", "win32"), {
    action: "open",
    text: "downloads",
  });
  assert.deepEqual(local("打开微信", "zh-Hans", "win32"), {
    action: "open",
    text: "wechat",
  });
  assert.deepEqual(local("打开 VS Code", "zh-Hans", "win32"), {
    action: "open",
    text: "vscode",
  });
  // Questions and unlisted substrings stay excluded.
  assert.equal(local("打开微信？", "zh-Hans", "win32"), undefined);
  assert.equal(local("打开企业微信", "zh-Hans", "win32"), undefined);

  assert.deepEqual(local("输入 你好，世界！", "zh-Hans"), {
    action: "type",
    text: "你好，世界！",
  });
  assert.deepEqual(local("双击", "zh-Hans"), { action: "double_click" });
  assert.deepEqual(local("右键点击", "zh-Hans"), { action: "right_click" });
  assert.deepEqual(local("复制", "zh-Hans"), {
    action: "press",
    text: "primary+c",
  });
  assert.deepEqual(local("粘贴。", "zh-Hans"), {
    action: "press",
    text: "primary+v",
  });
  assert.deepEqual(local("刷新", "zh-Hans", "win32"), {
    action: "press",
    text: "ctrl+r",
  });
});

test("natural Chinese numbered badge phrases resolve accurately", () => {
  assert.equal(numberCommand("点编号 5", true, "zh-Hans"), 5);
  assert.equal(numberCommand("点击第 3 个", true, "zh-Hans"), 3);
  assert.equal(numberCommand("點擊十二號", true, "zh-Hant"), 12);
  assert.equal(numberCommand("点击 8", true, "zh-Hans"), 8);
});

test("canonicalControlName and findControl match Win32 mnemonics and Simplified/Traditional variants", () => {
  assert.equal(canonicalControlName("确定(&O)"), "确定");
  assert.equal(canonicalControlName("另存新檔(&A)..."), "另存为");
  assert.equal(canonicalControlName("搜尋"), "搜索");

  const items = [
    { name: "確定(&O)", role: "button", x: 620, y: 480 },
    { name: "取消(&C)", role: "button", x: 720, y: 480 },
    { name: "進階設定", role: "tab", x: 300, y: 120 },
  ];
  const ok = findControl(items, directTarget("点一下确定", "zh-Hans"));
  assert.equal(ok?.x, 620);

  const tab = findControl(items, directTarget("点击進階设置选项卡", "zh-Hans"));
  assert.equal(tab?.x, 300);

  // Numbered and pronoun requests never hijack directTarget.
  assert.equal(directTarget("click 2"), undefined);
  assert.equal(directTarget("click number two"), undefined);
  assert.equal(directTarget("点击编号 2", "zh-Hans"), undefined);
  assert.equal(directTarget("点击第 2 个", "zh-Hans"), undefined);
  assert.equal(directTarget("click here"), undefined);
});

test("Guard.direct executes unambiguous click and drag via accessibility tree and skips ambiguous ones", async () => {
  const controls = [
    {
      id: "btn-search",
      role: "button",
      name: "搜尋(&S)",
      x: 100,
      y: 80,
      width: 80,
      height: 32,
    },
    {
      id: "item-draft",
      role: "listitem",
      name: "草稿文件",
      x: 200,
      y: 300,
      width: 100,
      height: 40,
    },
    {
      id: "item-archive",
      role: "treeitem",
      name: "归档文件夹",
      x: 600,
      y: 300,
      width: 120,
      height: 40,
    },
  ];
  const dispatched = [];
  const guard = new Guard({
    bounds: () => ({ x: 0, y: 0, width: 1000, height: 1000 }),
    read: async () => "frame-1",
    approve: async () => "click",
    patchMatches: () => true,
    showLabel: () => {},
    access: {
      close() {},
      async run(method) {
        if (method === "snapshot") return { window: "win-1", controls };
        if (method === "matches") return true;
        return false;
      },
    },
  });

  const clicked = await guard.direct("点击搜索按钮", "zh-Hans", async (steps) =>
    dispatched.push(...steps),
  );
  assert.equal(clicked, true);
  assert.deepEqual(dispatched[0], {
    action: "click",
    x: 140,
    y: 96,
    effect: "none",
  });

  const dragged = await guard.direct(
    "把草稿文件拖到归档文件夹",
    "zh-Hans",
    async (steps) => dispatched.push(...steps),
  );
  assert.equal(dragged, true);
  assert.deepEqual(dispatched[1], {
    action: "drag",
    x: 250,
    y: 320,
    toX: 660,
    toY: 320,
    effect: "none",
  });

  // Unknown control returns false so VLM can take over.
  const missed = await guard.direct("点击不存在的图标", "zh-Hans", async () => {
    assert.fail("should not act");
  });
  assert.equal(missed, false);
});
