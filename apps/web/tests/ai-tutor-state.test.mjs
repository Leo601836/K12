import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Script } from "node:vm";
import test from "node:test";

async function loadState() {
  const context = {};
  for (const file of ["analysis-cooldown.js", "ai-tutor-state.js"]) {
    const source = await readFile(new URL(`../public/product/${file}`, import.meta.url), "utf8");
    new Script(source, { filename: file }).runInNewContext(context);
  }
  return context.ZhijingTutorState;
}

function storageFixture() {
  const entries = new Map();
  return { entries, getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: (key) => entries.delete(key) };
}

test("tutor respects Retry-After across refresh and never shortens a previous cooldown", async () => {
  const api = await loadState();
  const storage = storageFixture();
  let now = 1_000_000;
  const first = api.createController(storage, { now: () => now });
  assert.equal(first.recordFailure("provider_account_rate_limit", 120).seconds, 120);
  now += 10_000;
  const refreshed = api.createController(storage, { now: () => now });
  assert.equal(refreshed.state().seconds, 110);
  assert.equal(refreshed.recordFailure("provider_overloaded", 1).seconds, 110);
  assert.equal(refreshed.state().code, "provider_account_rate_limit");
  now += 110_000;
  assert.equal(refreshed.state().seconds, 0);
});

test("tutor cooldown stays in memory when browser storage is unavailable", async () => {
  const api = await loadState();
  let now = 1_000_000;
  const controller = api.createController({ getItem() { throw new Error("disabled"); }, setItem() { throw new Error("disabled"); }, removeItem() {} }, { now: () => now });
  assert.equal(controller.recordFailure("provider_overloaded", 0).seconds, 60);
  now += 60_000;
  assert.equal(controller.state().seconds, 0);
});

test("non-limit failures do not lock the tutor and daily limits retain their longer wait", async () => {
  const api = await loadState();
  const storage = storageFixture();
  const controller = api.createController(storage, { now: () => 1_000_000 });
  assert.equal(controller.recordFailure("timeout", 120).seconds, 0);
  assert.equal(controller.recordFailure("provider_unavailable", 120).seconds, 0);
  assert.equal(controller.recordFailure("platform_daily_limit", null).seconds, 86400);
  const stored = JSON.parse([...storage.entries.values()][0]);
  assert.deepEqual(Object.keys(stored).sort(), ["code", "until"]);
});

test("tutor distinguishes account limits, model overload, and network failures", async () => {
  const api = await loadState();
  assert.match(api.failureMessage("provider_account_rate_limit"), /账户.*频率/);
  assert.match(api.failureMessage("provider_overloaded"), /模型.*过载/);
  assert.match(api.failureMessage("provider_unavailable"), /连接/);
  assert.match(api.failureMessage("timeout"), /超时/);
});

test("the tutor UI retains failed questions and never resubmits when cooldown expires", async () => {
  let now = 1_000_000;
  let interval = null;
  let requests = 0;
  const elements = new Map();
  const element = (id) => {
    if (!elements.has(id)) elements.set(id, { value: "", hidden: false, disabled: false, textContent: "", innerHTML: "", addEventListener() {}, setAttribute() {}, removeAttribute() {}, focus() {} });
    return elements.get(id);
  };
  const runtime = { health: {}, busy: null, aiMessages: [] };
  const context = {
    Date: { now: () => now },
    window: { sessionStorage: storageFixture() },
    document: { body: { children: [] }, addEventListener() {} },
    $: element, runtime, state: { region: "全国通用" }, activeStep: null,
    isMvpSlice: () => true, modelReady: () => true,
    latestAnalysis: () => null, latestPlan: () => null,
    currentRemediationTarget: () => null, currentRemediationCycle: () => null,
    tutorSection: () => "ai", tutorQuestionId: () => undefined,
    esc: String, refreshAiQuota: async () => {},
    setInterval(callback) { interval = callback; return 1; },
    clearInterval() { interval = null; },
    async apiRequest() {
      requests += 1;
      if (requests === 1) throw Object.assign(new Error("provider limited"), { code: "provider_account_rate_limit", retryAfterSeconds: 90 });
      return { feedback: { strengths: ["已收到问题"], gaps: [], nextAction: { text: "请继续核对条件" } } };
    },
  };
  for (const file of ["analysis-cooldown.js", "ai-tutor-state.js"]) {
    new Script(await readFile(new URL(`../public/product/${file}`, import.meta.url), "utf8")).runInNewContext(context);
  }
  context.window.ZhijingTutorState = context.ZhijingTutorState;
  const product = await readFile(new URL("../public/product/index.html", import.meta.url), "utf8");
  const start = product.indexOf('const aiFab=$("aiFab")');
  const end = product.indexOf('window.addEventListener("focus"', start);
  assert.ok(start >= 0 && end > start);
  new Script(product.slice(start, end)).runInNewContext(context);
  element("aiInput").value = "合成问题：如何核对导数？";
  await context.sendAiQuestion();
  assert.equal(requests, 1);
  assert.equal(element("aiInput").value, "合成问题：如何核对导数？");
  assert.equal(element("aiSend").disabled, true);
  assert.match(element("aiStatusLabel").textContent, /账户限流/);
  await context.sendAiQuestion();
  assert.equal(requests, 1);
  now += 91_000;
  interval();
  assert.equal(requests, 1, "a timer must never send another provider request");
  assert.equal(element("aiSend").disabled, false);
  await context.sendAiQuestion();
  assert.equal(requests, 2, "only a new explicit action may resubmit");
  assert.equal(runtime.aiMessages.at(-1).role, "assistant");
});
