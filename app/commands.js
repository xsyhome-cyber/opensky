const { quickCommand, withoutTrailingPunctuation } = require("./languages");
const { shortcut } = require("./shortcuts");
const { windowsApps } = require("./windows-apps");
const folders = ["desktop", "downloads", "documents", "pictures", "videos"];
const programs = {
  calendar: ["Calendar", "outlookcal:"],
  mail: ["Mail", "mailto:"],
  calculator: ["Calculator", "calc.exe"],
  notes: ["Notes", "notepad.exe"],
  files: ["Finder", "explorer.exe"],
  browser: ["Safari", "https://www.google.com"],
  settings: ["System Settings", "ms-settings:"],
  music: ["Music", "spotify:"],
  camera: ["Photo Booth", "microsoft.windows.camera:"],
  spotify: ["Spotify", "spotify:"],
  chrome: ["Google Chrome"],
  slack: ["Slack", "slack:"],
  textedit: ["TextEdit", "notepad.exe"],
  notepad: ["TextEdit", "notepad.exe"],
};
const appNames = [...Object.keys(programs), ...folders];
if (process.platform === "win32")
  for (const name of windowsApps)
    if (!appNames.includes(name)) appNames.push(name);
// Names models often use for the same programs.
const aliases = {
  safari: "browser",
  "web browser": "browser",
  "default browser": "browser",
  "google chrome": "chrome",
  "microsoft edge": "edge",
  "microsoft word": "word",
  "microsoft excel": "excel",
  "microsoft powerpoint": "powerpoint",
  ppt: "powerpoint",
  "microsoft teams": "teams",
  "visual studio code": "vscode",
  "vs code": "vscode",
  weixin: "wechat",
  finder: "files",
  "file explorer": "files",
  "system settings": "settings",
  "system preferences": "settings",
  "photo booth": "camera",
  "apple music": "music",
};
const chineseAppNames = {
  记事本: "notepad",
  記事本: "notepad",
  设置: "settings",
  設定: "settings",
  系统设置: "settings",
  系統設定: "settings",
  文件管理器: "files",
  资源管理器: "files",
  文件资源管理器: "files",
  檔案總管: "files",
  访达: "files",
  下载: "downloads",
  下載: "downloads",
  下载文件夹: "downloads",
  下載資料夾: "downloads",
  桌面: "desktop",
  文档: "documents",
  文檔: "documents",
  文档文件夹: "documents",
  圖片: "pictures",
  图片: "pictures",
  视频: "videos",
  影片: "videos",
  日历: "calendar",
  行事曆: "calendar",
  邮件: "mail",
  郵件: "mail",
  相机: "camera",
  相機: "camera",
  音乐: "music",
  音樂: "music",
  计算器: "calculator",
  計算機: "calculator",
  浏览器: "browser",
  瀏覽器: "browser",
  微信: "wechat",
  飞书: "feishu",
  飛書: "feishu",
  钉钉: "dingtalk",
  釘釘: "dingtalk",
};
const chineseQuickActions = {
  点击: { action: "click" },
  點擊: { action: "click" },
  点一下: { action: "click" },
  點一下: { action: "click" },
  单击: { action: "click" },
  單擊: { action: "click" },
  双击: { action: "double_click" },
  雙擊: { action: "double_click" },
  点两下: { action: "double_click" },
  點兩下: { action: "double_click" },
  右键: { action: "right_click" },
  右鍵: { action: "right_click" },
  右键点击: { action: "right_click" },
  右鍵點擊: { action: "right_click" },
  复制: { action: "press", text: "primary+c" },
  複製: { action: "press", text: "primary+c" },
  粘贴: { action: "press", text: "primary+v" },
  貼上: { action: "press", text: "primary+v" },
  剪切: { action: "press", text: "primary+x" },
  剪下: { action: "press", text: "primary+x" },
  全选: { action: "press", text: "primary+a" },
  全選: { action: "press", text: "primary+a" },
  撤销: { action: "press", text: "primary+z" },
  復原: { action: "press", text: "primary+z" },
  保存: { action: "press", text: "primary+s" },
  儲存: { action: "press", text: "primary+s" },
  回车: { action: "press", text: "enter" },
  按回车: { action: "press", text: "enter" },
  按下回车键: { action: "press", text: "enter" },
  按回車: { action: "press", text: "enter" },
};
// "Chrome", "Google Chrome.app" and "Safari" mean listed programs.
function appName(text) {
  const name = text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\.app$/, "");
  return Object.hasOwn(aliases, name) ? aliases[name] : name;
}
// Keep the initial instructions and first-call correction in sync.
const openHint =
  "Use open only for listed app and folder names. It cannot search. For an unlisted app, use a clearly identified icon on the current screen or explain the limitation. Never substitute a different app.";
const shortcutHint =
  "Use press for one key or chord such as down, enter, primary+l or primary+c. Modifiers (primary for Cmd or Ctrl, ctrl, alt, shift, meta) cannot be pressed alone.";

// Every desktop driver accepts these chords.
const chordPattern =
  "(?:(?:primary|ctrl|alt|shift|meta)\\s*\\+\\s*){0,4}(?:[a-z0-9,./=[\\]-]|space|enter|tab|escape|backspace|delete|home|end|left|right|up|down|pageup|pagedown)";
const chordOnly = new RegExp("^" + chordPattern + "$", "i");
// Models and people spell the same keys many ways. Map every alias onto a
// canonical chord the drivers and chordPattern already accept.
const aliasKeys = {
  control: "ctrl",
  ctl: "ctrl",
  cmd: "primary",
  command: "primary",
  win: "meta",
  windows: "meta",
  super: "meta",
  os: "meta",
  gui: "meta",
  option: "alt",
  opt: "alt",
  return: "enter",
  cr: "enter",
  esc: "escape",
  del: "delete",
  bs: "backspace",
  spacebar: "space",
  "space bar": "space",
  arrowup: "up",
  arrow_up: "up",
  "arrow up": "up",
  arrowdown: "down",
  arrow_down: "down",
  "arrow down": "down",
  arrowleft: "left",
  arrow_left: "left",
  "arrow left": "left",
  arrowright: "right",
  arrow_right: "right",
  "arrow right": "right",
  pgup: "pageup",
  page_up: "pageup",
  "page up": "pageup",
  prior: "pageup",
  pgdn: "pagedown",
  page_down: "pagedown",
  "page down": "pagedown",
  next: "pagedown",
  equal: "=",
  equals: "=",
  minus: "-",
  dash: "-",
  hyphen: "-",
  comma: ",",
  period: ".",
  dot: ".",
  slash: "/",
  forwardslash: "/",
  bracketleft: "[",
  leftbracket: "[",
  bracketright: "]",
  rightbracket: "]",
};
// Empty components stay in the result so chordOnly and the drivers reject
// "+delete", "ctrl++a" and "ctrl+enter+" instead of dropping them. A literal
// plus stays unsupported: unshifted "=" types "=" on a US layout.
function normalizeShortcut(value) {
  return value
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s*\+\s*/g, "+")
    .split("+")
    .map((part) => (Object.hasOwn(aliasKeys, part) ? aliasKeys[part] : part))
    .join("+");
}

// Workflows also accept these prefixes but their values are case-sensitive.
function withoutCommandPrefix(input) {
  return input
    .replace(/^(?:hey,?\s+)?open\s*sky,?\s+/i, "")
    .replace(/^(?:please,?\s+)?(?:can|could)\s+you\s+/i, "")
    .replace(/^please,?\s+/i, "");
}
function spoken(input) {
  const text = withoutTrailingPunctuation(input.trim().toLowerCase())
    .trim()
    .replace(/\s+/g, " ");
  return withoutCommandPrefix(text).replace(/,? please$/, "");
}
function cleanTranscript(input, language) {
  const line = input.trim();
  // A literal period can be the key in an otherwise complete shortcut.
  if (/[+\s]\.$/.test(line)) {
    const step = local(line, language);
    if (step?.action === "press" && step.text.endsWith(".")) return line;
  }
  const cleaned = line.replace(/[.!?。]+$/u, "").trimEnd();
  // Dropping the entire input in "run workflow note with ..." would
  // turn the argument marker into part of a different name, "note-with".
  if (
    /\swith$/i.test(cleaned) &&
    /^run\s+workflow\s+/i.test(withoutCommandPrefix(cleaned))
  )
    return line;
  return cleaned;
}
const chineseCommands = (language = "auto") =>
  ["auto", "zh", "zh-Hans", "zh-Hant"].includes(language);
const arrows = { 左: "left", 右: "right", 上: "up", 下: "down" };

function local(input, language, platform = process.platform) {
  const typed = /^type ([\s\S]+)$/i.exec(input.trimStart());
  if (typed && typed[1].trim()) return { action: "type", text: typed[1] };
  const label = /^label ([\s\S]+)$/i.exec(input.trim());
  if (label) return { action: "label", text: label[1], x: 500, y: 400 };
  if (chineseCommands(language)) {
    const zhTyped = /^(?:输入|輸入) ([\s\S]+)$/.exec(input.trimStart());
    if (zhTyped && zhTyped[1].trim())
      return { action: "type", text: zhTyped[1] };
    const trimmed = input.trim();
    if (!/[?？]$/.test(trimmed)) {
      const bare = trimmed.replace(/[。！.!]$/, "").trim();
      if (Object.hasOwn(chineseQuickActions, bare))
        return { ...chineseQuickActions[bare] };
      if (bare === "刷新" || bare === "重新整理")
        return {
          action: "press",
          text: platform === "darwin" ? "primary+r" : "ctrl+r",
        };
      const zhOpen =
        /^(?:[请請]?(?:帮我|幫我)?)?(?:打开|打開|开启|開啟) *([A-Za-z0-9\u4e00-\u9fff ]+?)$/.exec(
          bare,
        );
      if (zhOpen) {
        const raw = zhOpen[1].trim();
        const name = Object.hasOwn(chineseAppNames, raw)
          ? chineseAppNames[raw]
          : appName(raw);
        if (
          folders.includes(name) ||
          Object.hasOwn(programs, name) ||
          (platform === "win32" && windowsApps.includes(name))
        )
          return { action: "open", text: name };
      }
    }
    const arrow = /^按下?向([左右上下])[键鍵][。！.!]?$/.exec(trimmed);
    if (arrow) return { action: "press", text: arrows[arrow[1]] };
  }
  const text = spoken(input);
  // "Open up Safari", "open the calculator app" and "open my pictures folder".
  const open =
    /^open (?:up )?(?:(?:my|the) )?([a-z ]+?)(?: (app|folder))?$/.exec(text);
  if (open) {
    const name = appName(open[1]);
    const kind = open[2];
    if (
      (kind !== "app" && folders.includes(name)) ||
      (kind !== "folder" &&
        (Object.hasOwn(programs, name) ||
          (platform === "win32" && windowsApps.includes(name))))
    )
      return { action: "open", text: name };
  }
  const step = shortcut(text, platform);
  if (step) return step;
  // Keep punctuation keys (press primary+.) intact and accept key aliases.
  // Normalize and validate each candidate in order: the raw text, then
  // prefixes stripped with the literal period kept, then the spoken form.
  // An invalid candidate falls through, so negations and added actions that
  // merely contain "press ..." stay rejected.
  const key = /^press ([\s\S]+)$/i;
  const spaced = input.trim().replace(/\s+/g, " ");
  for (const candidate of [input.trim(), withoutCommandPrefix(spaced), text]) {
    const chord = key.exec(candidate);
    if (!chord) continue;
    // Speech often omits the plus signs. Only split leading modifiers,
    // leaving names like "page down" and the model's grammar intact.
    let press = normalizeShortcut(chord[1]);
    if (!press.includes("+") && press.includes(" ")) {
      const words = press.split(" ");
      const modifiers = [];
      while (modifiers.length < 4 && words.length > 1) {
        const key = normalizeShortcut(words[0]);
        if (!/^(primary|ctrl|alt|shift|meta)$/.test(key)) break;
        modifiers.push(key);
        words.shift();
      }
      press = [...modifiers, normalizeShortcut(words.join(" "))].join("+");
    }
    if (chordOnly.test(press)) return { action: "press", text: press };
  }
  if (text === "click") return { action: "click" };
  if (
    /^(?:hold|press and hold)$/.test(text) ||
    (chineseCommands(language) &&
      /^(?:长按|長按)[。！？.!?]?$/.test(input.trim()))
  )
    return { action: "hold", ms: 600 };
  const holdFor =
    /^(?:hold|press and hold)(?: for)? (\d+)(?: seconds?|s)?$/.exec(text) ||
    (chineseCommands(language) &&
      /^(?:长按|長按)\s*(\d+)\s*秒[。！？.!?]?$/.exec(input.trim()));
  if (holdFor && +holdFor[1] >= 1 && +holdFor[1] <= 10)
    return { action: "hold", ms: +holdFor[1] * 1000 };
  const dragCmd =
    /^drag(?: from)? (\d{1,4})[, ]+(\d{1,4}) to (\d{1,4})[, ]+(\d{1,4})$/.exec(
      text,
    ) ||
    (chineseCommands(language) &&
      /^(?:把鼠标|将鼠标)?[从從]\s*(\d{1,4})[,， ]+(\d{1,4})\s*(?:拖到|拖拽到|拖动到|拖至)\s*(\d{1,4})[,， ]+(\d{1,4})[。！？.!?]?$/.exec(
        input.trim(),
      ));
  if (dragCmd) {
    const [, x, y, toX, toY] = dragCmd.map(Number);
    if ([x, y, toX, toY].every((n) => n >= 0 && n <= 1000))
      return { action: "drag", x, y, toX, toY };
  }
  if (
    /^(?:clear (?:the )?(?:marks|annotations|drawings|screen))$/.test(text) ||
    (chineseCommands(language) &&
      /^(?:清除|清空)(?:标注|標註|标记|標記|画笔|畫筆|屏幕标注|螢幕標註)[。！？.!?]?$/u.test(
        input.trim(),
      ))
  )
    return { action: "clear_marks" };
  const record = /^record (\d+)(?: seconds?)?$/.exec(text);
  if (record) return { action: "record", seconds: +record[1] };
  return quickCommand(input, language);
}

// Exact navigation commands can run locally after a short pause.
function navigation(step) {
  return (
    step?.action === "scroll" ||
    step?.action === "open" ||
    step?.action === "clear_marks" ||
    (step?.action === "press" &&
      /^(?:primary\+[0-9tfl=-]|ctrl\+(?:shift\+)?tab|pageup|pagedown|left|right|up|down)$/.test(
        step.text,
      ))
  );
}

// Resolve a short follow-up only after a successful local scroll. Never infer
// clicks, target coordinates, or a direction from a model's previous actions.
class LocalCommands {
  constructor(now = () => performance.now()) {
    this.now = now;
  }
  reset() {
    this.previous = null;
  }
  match(input, language) {
    const step = this.peek(input, language);
    this.reset();
    return step;
  }
  // The same answer, without using up the follow-up.
  peek(input, language = "auto") {
    const { previous } = this;
    if (
      previous &&
      this.now() - previous.at < 15000 &&
      (/^(?:a little more|a bit more|scroll a little more)$/.test(
        spoken(input),
      ) ||
        (chineseCommands(language) &&
          /^(?:再滚动一点|再滾動一點|再捲動一點)[。！？.!?]?$/.test(
            input.trim(),
          )))
    )
      return { action: "scroll", dy: previous.direction * 200 };
    return local(input, language);
  }
  completed(step) {
    if (step.action === "scroll" && step.dy)
      this.previous = { at: this.now(), direction: Math.sign(step.dy) };
  }
}
const actions = [
  "open",
  "move",
  "click",
  "double_click",
  "right_click",
  "hold",
  "drag",
  "scroll",
  "press",
  "type",
  "label",
  "box",
  "line",
  "ring",
  "arrow",
  "clear_marks",
  "copy_region",
  "record",
  "wait",
];
const markColors = ["accent", "ice", "ok", "warn"];
const { effects } = require("./controls/cost");
const number = { type: "number", minimum: 0, maximum: 1000 };
const maxSteps = 8;
const tool = {
  type: "function",
  name: "desktop",
  description: `Perform 1–${maxSteps} ordered actions per call, including waits. All positions and dimensions use 0 to 1000 on each axis. Batch predictable sequences into one call (for example: click a text field, type text and press enter, with at most one click/drag/hold before inspecting the updated screen). Use drag with x, y, toX, toY (and optional ms hold before moving) to press-and-drag sliders, text selections, tiles, cards, files or windows. Use hold with x, y (and optional ms, 100–10000) to long-press. Use wait (with optional ms 100–10000, and settle:true to wait until animations, falling cascades or typewriter text stabilize). Include an optional concise note to keep working memory across continuous observation rounds. Use ring (x,y), arrow (x,y,toX,toY), box (x,y,w,h), line or label (with optional text and color) for visual on-screen guidance, and clear_marks to remove marks. For copy_region give x, y, w and h of the requested image. To copy text, use the app's Copy command. Inspect the new screen before the next batch.`,
  parameters: {
    type: "object",
    required: ["steps"],
    properties: {
      note: {
        type: "string",
        description:
          "Optional concise working-memory note (<260 chars) for continuous observation, games or puzzles: track clues, failed moves, objectives or story context.",
      },
      steps: {
        type: "array",
        minItems: 1,
        maxItems: maxSteps,
        items: {
          type: "object",
          required: ["action", "effect"],
          properties: {
            action: { type: "string", enum: actions },
            x: number,
            y: number,
            toX: number,
            toY: number,
            w: number,
            h: number,
            ms: {
              type: "integer",
              minimum: 0,
              maximum: 10000,
              description:
                "Duration in ms: 100–10000 for hold (default 600) or wait (default 400, or max wait 2200 when settle is true), or 0–5000 pre-drag long-press for drag (default 120).",
            },
            settle: {
              type: "boolean",
              description:
                "For wait: when true, wait in short slices up to ms (default 2200) until animations, cascades or typewriter text stop changing.",
            },
            color: {
              type: "string",
              enum: markColors,
              description:
                "Optional overlay color theme for label, box, line, ring or arrow.",
            },
            text: {
              type: "string",
              description:
                "Literal typing, label, shortcut or app name: " +
                appNames.join(", "),
            },
            dy: {
              type: "integer",
              minimum: -3000,
              maximum: 3000,
              description:
                "Scroll by an integer from -3000 to 3000. Positive scrolls down.",
            },
            seconds: {
              type: "number",
              description: "Recording length, 1–15 seconds",
            },
            effect: {
              type: "string",
              enum: effects,
              description:
                "What this step itself causes. pay: buys, books or orders. delete: removes anything. send: sends, posts, publishes or shares. move: moves or renames files. run: runs a command. agree: accepts terms, installs or grants access. Otherwise none. Opensky asks the person first.",
            },
          },
        },
      },
    },
  },
};
// Only these validation errors may request a new plan before dispatch.
// A view boundary or driver failure must never request another click.
class InvalidPosition extends Error {}
class InvalidStepCount extends Error {}
class UnsupportedCommand extends Error {
  constructor(message, hint) {
    super(message);
    this.hint = hint;
  }
}
function validate(steps) {
  if (!Array.isArray(steps) || !steps.length || steps.length > maxSteps)
    throw new InvalidStepCount(`Expected 1–${maxSteps} actions`);
  for (const s of steps) {
    if (!s || !actions.includes(s.action)) throw Error("Unsupported action");
    const { action: a, x, y, w, h, toX, toY, ms, color } = s;
    if (color != null && !markColors.includes(color))
      throw Error("Unsupported mark color");
    if (
      ["open", "type", "press", "label"].includes(a) &&
      (typeof s.text !== "string" || !s.text || s.text.length > 5000)
    )
      throw Error("Invalid text");
    if (
      ["box", "line", "ring", "arrow"].includes(a) &&
      s.text != null &&
      (typeof s.text !== "string" || s.text.length > 5000)
    )
      throw Error("Invalid text");
    if (a === "open") {
      const name = appName(s.text);
      if (!appNames.includes(name))
        throw new UnsupportedCommand("Unsupported app", openHint);
      s.text = name;
    }
    if (a === "press") {
      s.text = normalizeShortcut(s.text);
      if (!chordOnly.test(s.text))
        throw new UnsupportedCommand("Unsupported shortcut", shortcutHint);
    }
    if (a === "scroll" && (!Number.isInteger(s.dy) || Math.abs(s.dy) > 3000))
      throw Error("Invalid scroll amount");
    if (
      a === "record" &&
      (!Number.isInteger(s.seconds) || s.seconds < 1 || s.seconds > 15)
    )
      throw Error("Record 1–15 seconds");
    if (
      a === "hold" &&
      ms != null &&
      (!Number.isInteger(ms) || ms < 100 || ms > 10000)
    )
      throw Error("Hold 100–10000 ms");
    if (
      a === "wait" &&
      ms != null &&
      (!Number.isInteger(ms) || ms < 100 || ms > 10000)
    )
      throw Error("Wait 100–10000 ms");
    if (s.settle != null && typeof s.settle !== "boolean")
      throw Error("Invalid settle flag");
    if (
      a === "drag" &&
      ms != null &&
      (!Number.isInteger(ms) || ms < 0 || ms > 5000)
    )
      throw Error("Drag hold 0–5000 ms");
    if (
      [
        "move",
        "drag",
        "label",
        "line",
        "box",
        "ring",
        "arrow",
        "copy_region",
      ].includes(a) ||
      x != null ||
      y != null
    ) {
      if (![x, y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1000))
        throw new InvalidPosition("Invalid position");
    }
    if (
      (a === "drag" || a === "arrow") &&
      ![toX, toY].every((n) => Number.isFinite(n) && n >= 0 && n <= 1000)
    )
      throw new InvalidPosition("Invalid position");
    if (
      ["box", "line", "copy_region"].includes(a) &&
      (![w, h].every((n) => Number.isFinite(n) && n > 0) ||
        x + w > 1000 ||
        y + h > 1000)
    ) {
      if (a === "copy_region" && (w == null || h == null))
        throw new InvalidPosition("Invalid region");
      throw Error("Invalid region");
    }
    if (
      a === "ring" &&
      (w != null || h != null) &&
      (![w, h].every((n) => Number.isFinite(n) && n > 0) ||
        x + w > 1000 ||
        y + h > 1000)
    )
      throw Error("Invalid region");
  }
  return steps;
}
// Only model tool calls must declare an effect. Opensky's own commands
// are checked locally without a model supplying their consequences.
function validateModel(steps) {
  validate(steps);
  if (steps.some((step) => !effects.includes(step.effect)))
    throw Error("The model sent an invalid response.");
  return steps;
}
module.exports = {
  chineseCommands,
  cleanTranscript,
  spoken,
  withoutCommandPrefix,
  local,
  navigation,
  normalizeShortcut,
  LocalCommands,
  programs,
  folders,
  InvalidPosition,
  InvalidStepCount,
  UnsupportedCommand,
  openHint,
  shortcutHint,
  validate,
  validateModel,
  tool,
  maxSteps,
};
