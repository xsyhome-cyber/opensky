const test = require("node:test");
const assert = require("node:assert/strict");
const { OpenRouter, quick } = require("../app/openrouter");
const { CustomGateway } = require("../app/vercel");
const {
  sampleFingerprint,
  framesNearlyIdentical,
} = require("../app/screen-sample");

test("OpenRouter lowers reasoning effort across fast GUI model families", () => {
  for (const model of [
    "google/gemini-2.5-pro",
    "google/gemini-3.5-flash",
    "google/gemini-4-neon",
    "openai/gpt-6.1-terra",
    "openai/o4-mini",
    "qwen/qwen3-vl-32b",
    "deepseek/deepseek-r1",
  ]) {
    assert.deepEqual(quick(model), { reasoning: { effort: "low" } }, model);
  }
  assert.deepEqual(quick("meta-llama/llama-4-maverick"), {});
});

test("CustomGateway enables SSE streaming and recovers from transient 502/503 on initial round", async () => {
  let attempts = 0;
  const answers = [];
  const bodies = [];
  const client = new CustomGateway(
    "sample-key",
    {
      baseUrl: "http://127.0.0.1:8088/v1",
      model: "qwen3-vl",
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      frame: async () => "data:image/jpeg;base64,AA==",
      act: assert.fail,
      error: assert.fail,
      done: (text) => answers.push(text),
    },
    async (_url, init) => {
      attempts++;
      bodies.push(JSON.parse(init.body));
      if (attempts === 1) return new Response("bad gateway", { status: 502 });
      return Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: { role: "assistant", content: "Ready" },
          },
        ],
      });
    },
  );
  await client.ask("Check status");
  assert.equal(attempts, 2);
  assert.equal(bodies[0].stream, true);
  assert.deepEqual(answers, ["Ready"]);
});

test("OpenRouter executes a batched click + type + enter combo in one round-trip", async () => {
  const executed = [];
  const answers = [];
  let calls = 0;
  const combo = [
    { action: "click", x: 400, y: 200, effect: "none" },
    { action: "type", text: "Opensky Windows", effect: "none" },
    { action: "press", text: "enter", effect: "none" },
  ];
  const client = new OpenRouter(
    "sk-or-v1-test",
    {
      model: "openai/gpt-6.1-terra",
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      frame: async () => "data:image/jpeg;base64,AA==",
      act: async (steps) => {
        executed.push(steps);
        return "Executed";
      },
      error: assert.fail,
      done: (text) => answers.push(text),
    },
    async () => {
      calls++;
      if (calls === 1) {
        return Response.json({
          choices: [
            {
              finish_reason: "tool_calls",
              message: {
                role: "assistant",
                tool_calls: [
                  {
                    id: "combo-1",
                    type: "function",
                    function: {
                      name: "desktop",
                      arguments: JSON.stringify({ steps: combo }),
                    },
                  },
                ],
              },
            },
          ],
        });
      }
      return Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: { role: "assistant", content: "Searched" },
          },
        ],
      });
    },
  );
  await client.ask("Search for Opensky Windows");
  assert.equal(calls, 2);
  assert.deepEqual(executed, [combo]);
  assert.deepEqual(answers, ["Searched"]);
});

test("perceptual frame fingerprint ignores tiny noise and detects real UI changes", () => {
  const w = 64,
    h = 36;
  const a = new Uint8Array(w * h * 4).fill(120);
  const b = new Uint8Array(a);
  b[0] = 122; // tiny 2-level noise
  const sigA = sampleFingerprint(a, w, h);
  const sigB = sampleFingerprint(b, w, h);
  assert.equal(framesNearlyIdentical(sigA, sigB), true);

  // Real modal/window change in center
  const c = new Uint8Array(a);
  for (let i = (18 * w + 32) * 4; i < (19 * w + 40) * 4; i++) c[i] = 240;
  const sigC = sampleFingerprint(c, w, h);
  assert.equal(framesNearlyIdentical(sigA, sigC), false);
});
