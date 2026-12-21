const { conversation } = require("./conversation");
const { Speech, noTranscript } = require("./speech");
const { readMessage, IncompleteResponseError } = require("./chat-stream");
const { instructions } = require("./realtime");
const {
  tool,
  validate,
  maxSteps,
  InvalidStepCount,
  LocalCommands,
} = require("./commands");
const { View, desktopTool } = require("./zoom");
const {
  detectContinuousProfile,
  usesCoordinateGrid,
  continuousBudget,
  continuousPrompt,
  recordMemoryNote,
  compactRoundMessages,
} = require("./game-mode");

// This check only adds a hint to the displayed answer. Some gateways leave
// a closing tool tag and an extra brace after the JSON. Never dispatch it.
function desktopAsText(content) {
  const text = content.trim();
  if (!text.startsWith("{") && !text.startsWith("<tool_call>")) return false;
  try {
    const plan = JSON.parse(
      text.replace(/^<tool_call>/, "").replace(/}}?\s*<\/tool_call>$/, "}"),
    );
    const keys = Object.keys(plan);
    if (!plan.steps || !keys.every((k) => k === "steps" || k === "note"))
      return false;
    validate(plan.steps);
    return true;
  } catch {
    return false;
  }
}

// A rejected request can quote the Authorization header, for example when the
// key contains a line break. Match only known causes. Never show the raw error.
function requestFailure(error) {
  if (error?.name === "TimeoutError") return "{provider} timed out. Try again.";
  if (error instanceof IncompleteResponseError)
    return "The response from {provider} ended early. Check your connection.";
  switch (error?.cause?.code) {
    case "ENOTFOUND":
    case "EAI_AGAIN":
      return "Could not resolve {provider}. Check your network and DNS.";
    case "ECONNREFUSED":
      return "The {provider} connection was refused. Check your network or proxy settings.";
    case "ENETUNREACH":
    case "EHOSTUNREACH":
    case "ENETDOWN":
    case "ETIMEDOUT":
    case "UND_ERR_CONNECT_TIMEOUT":
      return "Could not reach {provider}. Check your network or proxy settings.";
    case "CERT_NOT_YET_VALID":
    case "CERT_HAS_EXPIRED":
    case "CERT_REVOKED":
    case "CERT_UNTRUSTED":
    case "CERT_REJECTED":
    case "CERT_SIGNATURE_FAILURE":
    case "DEPTH_ZERO_SELF_SIGNED_CERT":
    case "SELF_SIGNED_CERT_IN_CHAIN":
    case "UNABLE_TO_GET_ISSUER_CERT":
    case "UNABLE_TO_GET_ISSUER_CERT_LOCALLY":
    case "UNABLE_TO_VERIFY_LEAF_SIGNATURE":
    case "ERR_TLS_CERT_ALTNAME_INVALID":
      return "Could not verify the {provider} server certificate. Check your device clock or contact your network administrator.";
    default:
      return "{provider} request failed. Check your network and API key.";
  }
}

class ChatCompletions {
  constructor(key, callbacks, request = fetch) {
    Object.assign(this, callbacks);
    this.shortcuts ??= new LocalCommands();
    this.key = key;
    this.request = request;
    this.history = [];
    this.rate = this.constructor.rate;
    this.speech = new Speech(
      () => {
        this.interrupt();
        this.status("Listening…");
      },
      (audio, pending) => this.ask(null, audio, pending),
      this.prepare,
      this.rate,
    );
  }
  audio(data) {
    if (this.closed) return;
    this.speech.push(data);
  }
  async ask(text, audio, pending) {
    if (this.closed) return;
    this.turn?.abort();
    const { label } = this.constructor;
    const endpoint = this.constructor.endpoint ?? this.endpoint;
    const turn = pending?.controller ?? new AbortController();
    this.turn = turn;
    try {
      if (audio && this.speech.recognize) {
        this.arm();
        this.status("Transcribing locally…");
        text = await this.speech.transcript(audio, turn.signal, pending);
        if (turn.signal.aborted) return;
        if (!text) return noTranscript(this);
        this.partial?.(text);
        const workflow = this.workflow?.(text);
        if (workflow) {
          const result = await workflow;
          if (!turn.signal.aborted) this.done(result);
          return;
        }
        const step = this.shortcuts.match(text, this.language);
        const numbered = this.numbers?.(text);
        if (numbered) {
          const result = await numbered;
          if (!turn.signal.aborted) this.done(result);
          return;
        }
        if (step) {
          const result = await this.act(validate([step]), true);
          if (turn.signal.aborted) return;
          this.shortcuts.completed(step);
          this.done(result || "Done · " + text);
          return;
        }
        if (this.point && (await this.point(text))) {
          if (!turn.signal.aborted) this.done("Marked");
          return;
        }
        if (this.direct && (await this.direct(text))) {
          if (!turn.signal.aborted) this.done("Done");
          return;
        }
        if (turn.signal.aborted) return;
        audio = null;
      } else if (text && this.direct && (await this.direct(text))) {
        if (!turn.signal.aborted) this.done("Done");
        return;
      }
      const dialogue =
        !audio && conversation(text, this.history, this.preferences);
      const persistentMode = this.gameMode?.() || null;
      const profile = !dialogue
        ? detectContinuousProfile(
            text,
            persistentMode,
            this.lastContinuousProfile,
          )
        : null;
      this.lastContinuousProfile = profile;
      const { maxRounds, maxZooms } = continuousBudget(profile);
      const prevMaxZooms = this.maxZooms;
      const prevContinuousActive = this.continuousActive;
      if (profile) {
        this.maxZooms = maxZooms;
        this.continuousActive = true;
        this.setContinuous?.(true);
      }
      try {
        const baseSystem = instructions + "\n" + this.preferences;
        const messages = dialogue || [
          {
            role: "system",
            content: profile
              ? baseSystem + "\n" + continuousPrompt(profile)
              : baseSystem,
          },
          ...this.history,
        ];
        const prompt = audio
          ? {
              type: "input_audio",
              input_audio: { format: "wav", data: audio.split(",")[1] },
            }
          : { type: "text", text };
        const seen = new Set();
        const view = new View(this);
        let box, correctionRound;
        let planFixes = 0;
        let memoryLedger = [];
        for (let i = 0; i < maxRounds; i++) {
          // A correction keeps the original screen binding and input baseline.
          if (i !== correctionRound) this.arm();
          if (!dialogue && i !== correctionRound) {
            this.status("Looking…");
            const shot = await view.read(() => !turn.signal.aborted, box);
            if (turn.signal.aborted) return;
            let { image: url, hint, prompt: mode } = shot;
            if (
              profile &&
              !box &&
              usesCoordinateGrid(profile) &&
              this.gridFrame
            ) {
              const gridded = await this.gridFrame();
              if (turn.signal.aborted) return;
              if (gridded) url = gridded;
            }
            const followUpText = profile
              ? [
                  `[Round ${i + 1}/${maxRounds} · ${profile}]`,
                  memoryLedger.length
                    ? "Working memory:\n" + memoryLedger.join("\n")
                    : "",
                  mode || "Updated screen after your actions.",
                ]
                  .filter(Boolean)
                  .join("\n")
              : mode || "Updated screen after your actions.";
            const content = [
              i
                ? {
                    type: "text",
                    text: followUpText,
                  }
                : prompt,
              ...(hint ? [{ type: "text", text: hint }] : []),
              { type: "image_url", image_url: { url } },
            ];
            messages.push({ role: "user", content });
          }
          this.status("Thinking…");
          const requestSignal = AbortSignal.any([
            turn.signal,
            AbortSignal.timeout(90000),
          ]);
          const sendRequest = () =>
            this.request(endpoint, {
              method: "POST",
              redirect: "error",
              signal: requestSignal,
              headers: {
                ...(this.key ? { Authorization: "Bearer " + this.key } : {}),
                "Content-Type": "application/json",
                ...this.constructor.headers,
              },
              body: JSON.stringify(this.payload(messages, dialogue)),
            }).catch((e) => {
              throw Error(this.failure(e));
            });
          let res = await sendRequest();
          if (
            !res.ok &&
            i === 0 &&
            [502, 503, 504].includes(res.status) &&
            !turn.signal.aborted
          ) {
            await require("node:timers/promises")
              .setTimeout(180, null, { signal: requestSignal })
              .catch(() => {});
            if (turn.signal.aborted) return;
            res = await sendRequest();
          }
          if (!res.ok)
            throw Error(
              {
                401: "Check your " + label + " API key.",
                402: label + " needs more credits.",
                429: label + " rate limit reached. Try again shortly.",
              }[res.status] ||
                label +
                  " returned " +
                  res.status +
                  ". Check model availability.",
            );
          const message = await this.read(
            res,
            requestSignal,
            (partial) => {
              if (!turn.signal.aborted) this.status(partial);
            },
            label,
          );
          if (turn.signal.aborted) return;
          if (!message) throw Error("No response from " + label + ".");
          if (!message.tool_calls?.length) {
            if (typeof message.content !== "string" || !message.content.trim())
              throw Error("No answer from this model.");
            this.history = [
              ...this.history,
              { role: "user", content: text || "Previous spoken request" },
              { role: "assistant", content: message.content },
            ].slice(-8);
            let answer = message.content;
            if (!dialogue && desktopAsText(answer)) {
              const hint =
                "These steps came back as text and didn’t run. Choose a model that supports native tool calls.";
              answer += "\n\n" + (this.tr?.(hint) ?? hint);
            }
            this.done(answer);
            return;
          }
          if (
            dialogue ||
            message.tool_calls.length !== 1 ||
            !message.tool_calls[0]?.id ||
            message.tool_calls[0].function?.name !== tool.name
          )
            throw Error("Unsupported tool request.");
          const call = message.tool_calls[0];
          if (typeof call.id !== "string" || seen.has(call.id))
            throw Error("Paused · Duplicate tool request.");
          seen.add(call.id);
          let parsed;
          try {
            parsed = JSON.parse(call.function.arguments);
          } catch {
            throw Error("Invalid tool arguments from " + label + ".");
          }
          let next;
          try {
            next = view.resolve(parsed?.steps);
          } catch (error) {
            const recoverableInContinuous =
              Boolean(profile) &&
              planFixes < 4 &&
              /^(?:Expected 1–|Invalid region|Invalid position|Unsupported action|Unsupported app|Unsupported shortcut|Invalid text|Wait 100|Hold 100|Drag hold)/.test(
                error?.message || "",
              );
            const recoverableOffice =
              !profile &&
              this.constructor.correctBatchSize &&
              correctionRound === undefined &&
              error instanceof InvalidStepCount;
            if (!recoverableInContinuous && !recoverableOffice) throw error;
            // Discard even a string that looks like steps. Only a fresh
            // tool call can supply actions, within the same round limit.
            correctionRound = i + 1;
            planFixes++;
            const guidance =
              profile && view.region
                ? `Nothing ran (${error.message}). You are currently viewing a close-up image: do NOT call zoom again; send ONE click or drag step (plus optional wait) within 1–999 of this close-up, or a single wait step to return to the full screen.`
                : profile
                  ? `Nothing ran (${error.message}).${error.hint ? " " + error.hint : ""} Send a valid desktop call with 1–${maxSteps} steps and coordinates within 0–1000 (prefer direct drag/click without zoom when targets are already visible).`
                  : `Nothing ran in your last call. Do not repeat earlier actions. Send a steps array with ${box ? "one step" : `1 to ${maxSteps} steps`} in the next desktop call, or answer in text if no action is needed.`;
            messages.at(-1).content.push({
              type: "text",
              text: guidance,
            });
            continue;
          }
          box = next.box;
          const result = box
            ? "Read only. No input sent."
            : await view.act(next.steps);
          if (turn.signal.aborted) return;
          messages.at(-1).content.splice(1);
          messages.push(message, {
            role: "tool",
            tool_call_id: call.id,
            content: result || "Executed",
          });
          if (profile) {
            memoryLedger = recordMemoryNote(
              memoryLedger,
              i,
              parsed?.note,
              box ? [{ action: "zoom", ...box }] : next.steps,
              result,
            );
            compactRoundMessages(messages, 10);
          }
        }
        throw Error(`Paused after ${maxRounds} steps.`);
      } finally {
        this.maxZooms = prevMaxZooms;
        this.continuousActive = prevContinuousActive;
        if (profile && !this.gameMode?.()) this.setContinuous?.(false);
      }
    } catch (e) {
      if (turn.signal.aborted) return;
      this.fail(
        e?.name === "TimeoutError" || e instanceof IncompleteResponseError
          ? this.failure(e)
          : e.message,
      );
    }
  }
  // Services with another request format replace these two.
  payload(messages, dialogue) {
    const { name, description, parameters } = desktopTool(this);
    return {
      model: this.model,
      ...(this.constructor.stream ? { stream: true } : {}),
      messages,
      tools: dialogue
        ? undefined
        : [{ type: "function", function: { name, description, parameters } }],
      ...this.options?.(),
    };
  }
  read(...args) {
    return readMessage(...args);
  }
  failure(error) {
    const text = requestFailure(error);
    const values = { provider: this.constructor.label };
    return (
      this.tr?.(text, values) ?? text.replace("{provider}", values.provider)
    );
  }
  interrupt() {
    this.turn?.abort();
    this.speech.reset();
    this.cancel();
  }
  close() {
    this.closed = true;
    this.turn?.abort();
    this.speech.reset();
    this.history = [];
  }
  fail(message) {
    if (this.closed) return;
    this.close();
    this.error(message);
  }
}
module.exports = ChatCompletions;
