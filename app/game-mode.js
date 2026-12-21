// Continuous observation & game intelligence engine for match-3 (消消乐),
// puzzle/escape games (解谜游戏), visual novels / narrative games (剧情游戏),
// and long-horizon desktop observation loops.

const PROFILES = ["continuous", "match3", "puzzle", "story"];

const PROFILE_LABELS = {
  off: "Game mode off",
  continuous: "Continuous observation mode on",
  match3: "Match-3 game mode on",
  puzzle: "Puzzle game mode on",
  story: "Story game mode on",
};

function toggleGameModeCommand(input, language = "auto") {
  if (typeof input !== "string") return null;
  const trimmed = input
    .trim()
    .replace(/[。！.!]+$/u, "")
    .trim();
  const lower = trimmed.toLowerCase();

  if (
    /^(?:game|continuous(?:\s+observation)?)(?:\s+mode)?\s+off$/.test(lower)
  ) {
    return "off";
  }
  if (/^(?:match[- ]?3)(?:\s+game)?(?:\s+mode)?\s+on$/.test(lower)) {
    return "match3";
  }
  if (/^(?:puzzle)(?:\s+game)?(?:\s+mode)?\s+on$/.test(lower)) {
    return "puzzle";
  }
  if (
    /^(?:story|visual\s+novel|narrative)(?:\s+game)?(?:\s+mode)?\s+on$/.test(
      lower,
    )
  ) {
    return "story";
  }
  if (/^(?:game|continuous(?:\s+observation)?)(?:\s+mode)?\s+on$/.test(lower)) {
    return "continuous";
  }

  if (["auto", "zh", "zh-Hans", "zh-Hant"].includes(language)) {
    if (
      /^(?:关闭|關閉|退出)(?:游戏|遊戲|连续观察|連續觀察|消消乐|消消樂|三消|解谜|解謎|解迷|剧情|劇情)(?:游戏|遊戲)?(?:模式)?$/u.test(
        trimmed,
      )
    ) {
      return "off";
    }
    if (
      /^(?:开启|開啟|打开|打開|进入|進入)(?:消消乐|消消樂|三消)(?:游戏|遊戲)?(?:模式)?$/u.test(
        trimmed,
      )
    ) {
      return "match3";
    }
    if (
      /^(?:开启|開啟|打开|打開|进入|進入)(?:解谜|解謎|解迷|密室)(?:游戏|遊戲)?(?:模式)?$/u.test(
        trimmed,
      )
    ) {
      return "puzzle";
    }
    if (
      /^(?:开启|開啟|打开|打開|进入|進入)(?:剧情|劇情|视觉小说|視覺小說|AVG|avg)(?:游戏|遊戲)?(?:模式)?$/u.test(
        trimmed,
      )
    ) {
      return "story";
    }
    if (
      /^(?:开启|開啟|打开|打開|进入|進入)(?:游戏|遊戲|连续观察|連續觀察)(?:模式)?$/u.test(
        trimmed,
      )
    ) {
      return "continuous";
    }
  }
  return null;
}

function detectContinuousProfile(text, activeMode = null, fallbackMode = null) {
  const base = activeMode && PROFILES.includes(activeMode) ? activeMode : null;
  if (typeof text !== "string" || !text.trim()) return base || fallbackMode;
  const s = text.trim().toLowerCase();

  // Carry-on / retry / continuation keeps the active or previous continuous profile
  if (
    fallbackMode &&
    PROFILES.includes(fallbackMode) &&
    /(?:^carry on with this request|^继续$|^繼續$|^继续玩|^繼續玩|^接着玩|^接著玩|^再来|^再來|^keep going|^continue)/iu.test(
      s,
    )
  ) {
    return base || fallbackMode;
  }

  // Match-3 / tile-matching cues (消消乐 / 三消 / 消除 / 棋子 / HuniePop / Candy Crush)
  if (
    /(?:消消乐|消消樂|三消|连连看|連連看|开心消消乐|開心消消樂|宝石迷阵|寶石迷陣|huniepop|hunie\s*pop|candy\s*crush|match[- ]?3|bejeweled|tile[- ]?match|消除|连消|連消|交换棋子|交換棋子|移动棋子|移動棋子|棋盘消除|棋盤消除)/iu.test(
      s,
    )
  ) {
    return "match3";
  }

  // Puzzle / escape room / riddle cues (解谜 / 解迷 / 密室逃脱 / 机关 / 密码锁)
  if (
    /(?:解谜|解謎|解迷|密室逃脱|密室逃脫|密室|破译密码|破譯密碼|解开机关|解開機關|密码锁|密碼鎖|华容道|華容道|数独|數獨|推箱子|寻物|尋物|escape\s+room|puzzle\s+game|solve\s+the\s+(?:puzzle|riddle|lock|cipher)|point[- ]and[- ]click\s+adventure)/iu.test(
      s,
    )
  ) {
    return "puzzle";
  }

  // Story / visual novel / narrative dialogue cues (剧情 / 过剧情 / 视觉小说 / Galgame / AVG / 对话选项)
  if (
    /(?:剧情游戏|劇情遊戲|过剧情|過劇情|推进剧情|推進劇情|推剧情|推劇情|自动剧情|自動劇情|读剧情|讀劇情|看剧情|看劇情|视觉小说|視覺小說|galgame|avg|恋爱游戏|戀愛遊戲|对话选项|對話選項|剧情分支|劇情分支|visual\s+novel|story\s+game|advance\s+(?:the\s+)?(?:dialogue|story)|auto[- ]?advance\s+dialogue)/iu.test(
      s,
    )
  ) {
    return "story";
  }

  // General continuous multi-round observation / gameplay cues (帮我玩 / 玩这关 / 过关 / 一直观察)
  if (
    /(?:一直观察|一直觀察|持续观察|持續觀察|连续观察|連續觀察|连续操作|連續操作|一直玩|帮我玩|幫我玩|玩这|玩這|玩一局|玩一下|玩游戏|玩遊戲|打游戏|打遊戲|打这关|打這關|过这关|過這關|帮我过|幫我過|帮我通关|幫我通關|帮我打过|幫我打過|过关|過關|自动玩|自動玩|直到通关|直到通關|直到出现|直到出現|keep\s+(?:playing|watching|observing)|play\s+(?:this|for\s+me|the\s+game)|beat\s+this\s+(?:level|stage)|continuous\s+observation)/iu.test(
      s,
    )
  ) {
    return base || fallbackMode || "continuous";
  }

  return base;
}

function usesCoordinateGrid(profile) {
  return (
    profile === "match3" || profile === "puzzle" || profile === "continuous"
  );
}

function continuousBudget(profile) {
  if (!profile) return { maxRounds: 20, maxZooms: 3 };
  if (profile === "puzzle") return { maxRounds: 80, maxZooms: 16 };
  if (profile === "story") return { maxRounds: 80, maxZooms: 8 };
  return { maxRounds: 80, maxZooms: 10 };
}

function continuousPrompt(profile) {
  if (!profile) return "";
  const shared = [
    "CONTINUOUS OBSERVATION & GAMEPLAY PROTOCOL:",
    "- Always store a concise working-memory `note` on every `desktop` tool call (under 240 chars): track goal progress, coordinates/moves that just failed, clues discovered, or dialogue context so you never repeat dead-end moves across rounds.",
    '- Animations, particles and cascades take time: append `{"action":"wait","ms":...,"settle":true,"effect":"none"}` after actions that trigger animations so the next screenshot captures a settled state.',
    "- Stop and report clearly once the user's stopping condition, level clear/fail screen, or decision point is reached.",
  ];

  if (profile === "match3") {
    return [
      ...shared,
      "MATCH-3 (消消乐 / 三消) BOARD STRATEGY:",
      "- Use the overlaid 0–1000 coordinate ruler grid on the screenshot to locate exact tile centers. Do NOT waste turns calling `zoom` on an already visible board — act directly on full-screen grid coordinates!",
      "- Swaps MUST be strictly orthogonal between adjacent tiles (`drag` from tile A center `(x,y)` to adjacent neighbor B center `(toX,toY)` with `ms: 110`, keeping `|toX - x| <= 8` for vertical swaps or `|toY - y| <= 8` for horizontal swaps; if drag fails in a click-swap game, click tile A then click tile B in one call).",
      "- Move priority: (1) combine two special boosters, (2) create 5-in-a-row / T-shape / L-shape / 4-in-a-row boosters, (3) clear level objectives/blockers (ice, locks, jelly, crates) or high-priority tokens, (4) match near the BOTTOM of the board to trigger gravity cascades.",
      '- Always include `{"action":"wait","ms":1700,"settle":true,"effect":"none"}` right after each swap in the SAME `desktop` call so falling cascades finish before the next screenshot.',
      "- Record any swap that snapped back without matching in `note` (e.g. `Failed:(420,510)->(490,510)`) and NEVER try that exact swap again on the same board.",
    ].join("\n");
  }

  if (profile === "puzzle") {
    return [
      ...shared,
      "PUZZLE & ESCAPE-ROOM (解谜游戏) STRATEGY:",
      "- Use the overlaid 0–1000 coordinate grid to locate small hotspots, locks, symbols, and inventory slots accurately.",
      '- Use `zoom` (`{"action":"zoom","x":...,"y":...,"w":...,"h":...,"effect":"none"}`) freely to inspect tiny codes, cipher notes, dials, clock hands, or dark corners before guessing.',
      "- Structure `note` as: `Clues:[...] | Inventory:[...] | Tried:[...] | Next:[...]` so clues found in one room stay in memory when navigating to locks in another room.",
      "- Combine or apply inventory items by `drag`ging from the inventory slot center to the target object (or clicking the slot to equip, then clicking the target). Use `hold` for mechanisms requiring long-press.",
      "- Never click the same inert hotspot twice unless your inventory or room state changed.",
    ].join("\n");
  }

  if (profile === "story") {
    return [
      ...shared,
      "STORY & VISUAL-NOVEL (剧情游戏) STRATEGY:",
      "- Read all visible speaker names, dialogue lines, and UI indicators (Auto/Skip/Log/Choice buttons) carefully on every screenshot.",
      '- To advance linear dialogue, press `space` or `enter` (or `click` near the center of the dialogue text box, avoiding menu/save/skip buttons unless asked), followed by `{"action":"wait","ms":650,"settle":true,"effect":"none"}` so typewriter text finishes revealing.',
      "- Structure `note` as: `Plot:[key events & speaker] | Choices:[past picks] | Goal:[user preference or stop-at-choice]`.",
      "- When branching choice buttons appear on screen: if the user asked to pause at choices or didn't authorize choosing, stop calling `desktop` and summarize the story so far plus the available choices; if the user asked you to choose (e.g. best route / specific attitude / full auto-clear), explain your choice in `note` and click the exact center of that choice button.",
    ].join("\n");
  }

  return [
    ...shared,
    "- Observe each updated frame carefully, verify whether your previous action moved closer to the goal, and adapt immediately if an action had no effect.",
  ].join("\n");
}

function recordMemoryNote(ledger, round, rawNote, steps, feedback) {
  const cleanNote =
    typeof rawNote === "string"
      ? rawNote.replace(/\s+/g, " ").trim().slice(0, 260)
      : "";
  const summarySteps = Array.isArray(steps)
    ? steps
        .filter((s) => s && s.action !== "wait")
        .slice(0, 3)
        .map((s) => {
          if (s.action === "drag")
            return `drag(${Math.round(s.x)},${Math.round(s.y)}->${Math.round(s.toX)},${Math.round(s.toY)})`;
          if (Number.isFinite(s.x) && Number.isFinite(s.y))
            return `${s.action}(${Math.round(s.x)},${Math.round(s.y)})`;
          if (s.text) return `${s.action}(${s.text.slice(0, 20)})`;
          return s.action;
        })
        .join(", ")
    : "";
  const warn =
    typeof feedback === "string" && /No visible|did not confirm/i.test(feedback)
      ? " [no-change]"
      : "";
  const entry = cleanNote
    ? `R${round + 1}: ${cleanNote}${warn}`
    : summarySteps
      ? `R${round + 1}: ${summarySteps}${warn}`
      : "";
  if (!entry) return ledger;
  const next = [...ledger, entry];
  return next.slice(-18);
}

// Keep messages compact during 30–80 round continuous sessions: preserve the
// system message, the initial user request, and the most recent `keepRounds`
// assistant/tool/user triples, summarizing older rounds via the memory ledger.
function compactRoundMessages(messages, keepTriples = 10) {
  // Layout: [0] system, [1] initial user, then triples of (assistant, tool, user)
  // Before pushing the next user frame, messages has: 2 + 3*(rounds-1) + 2 items.
  const minLength = 2 + keepTriples * 3 + 3;
  if (!Array.isArray(messages) || messages.length <= minLength) return;
  // Remove the oldest completed (assistant, tool, user) triple right after index 1,
  // but keep the initial user prompt text inside index 1 intact.
  if (
    messages[1]?.role === "user" &&
    messages[2]?.role === "assistant" &&
    messages[3]?.role === "tool" &&
    messages[4]?.role === "user"
  ) {
    messages.splice(2, 3);
  }
}

module.exports = {
  PROFILES,
  PROFILE_LABELS,
  toggleGameModeCommand,
  detectContinuousProfile,
  usesCoordinateGrid,
  continuousBudget,
  continuousPrompt,
  recordMemoryNote,
  compactRoundMessages,
};
