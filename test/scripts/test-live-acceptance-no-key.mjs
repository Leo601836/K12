import { spawn } from "node:child_process";
import { once } from "node:events";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";

const port = 11_900 + (process.pid % 80);
const baseUrl = `http://127.0.0.1:${port}`;
const runId = `no-key-test-${process.pid}`;
const runDirectory = resolve("outputs", "live-acceptance", runId);
const environment = {
  ...process.env,
  LLM_API_KEY: "",
  OPENAI_API_KEY: "",
  PAPER_VISION_API_KEY: "",
  LLM_MODEL: "",
  PAPER_VISION_MODEL: "",
  LLM_RATE_LIMIT_SALT: "no-key-live-acceptance-test-salt-32-characters",
  CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: "false",
  ZHIJING_TEST_RUNTIME_VARS: "1",
  WRANGLER_WRITE_LOGS: "false",
  WRANGLER_LOG_PATH: resolve(".wrangler/logs"),
  XDG_CONFIG_HOME: resolve(".wrangler/xdg-live-no-key-test"),
  MINIFLARE_REGISTRY_PATH: resolve(".wrangler/registry-live-no-key-test"),
};

const server = spawn(
  process.execPath,
  ["scripts/run-vinext.mjs", "start", "--port", String(port)],
  { env: environment, stdio: ["ignore", "pipe", "pipe"] },
);
let serverOutput = "";
server.stdout.on("data", (chunk) => {
  serverOutput = `${serverOutput}${chunk}`.slice(-30_000);
});
server.stderr.on("data", (chunk) => {
  serverOutput = `${serverOutput}${chunk}`.slice(-30_000);
});

try {
  await waitForHealth(server, `${baseUrl}/api/health`, 45_000);
  const result = await runAcceptance();
  assert(result.exitCode !== 0, "live acceptance must not pass without a real key");
  assert(
    result.output.includes("[NO_GO] provider_not_configured"),
    `live acceptance must expose a stable NO-GO reason: ${result.output}`,
  );
  assert(
    !result.output.includes("[PASS]") && !result.output.includes("真实上传与真实解析已完成"),
    "no-key acceptance must not claim a real provider result",
  );
  console.log("Live provider acceptance no-key fail-closed test passed.");
} catch (error) {
  if (serverOutput) console.error(serverOutput);
  throw error;
} finally {
  if (server.exitCode === null) server.kill();
  await Promise.race([once(server, "exit"), delay(3_000)]);
  await rm(runDirectory, { recursive: true, force: true });
}

function runAcceptance() {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(
      process.execPath,
      [
        "scripts/live-provider-acceptance.mjs",
        "prepare",
        "--base-url",
        baseUrl,
        "--run-id",
        runId,
        "--file",
        resolve("outputs", "intentionally-not-read-before-health.png"),
        "--privacy-accepted",
      ],
      { env: environment, stdio: ["ignore", "pipe", "pipe"] },
    );
    let output = "";
    child.stdout.on("data", (chunk) => {
      output = `${output}${chunk}`.slice(-30_000);
    });
    child.stderr.on("data", (chunk) => {
      output = `${output}${chunk}`.slice(-30_000);
    });
    child.on("error", rejectRun);
    child.on("exit", (exitCode) => resolveRun({ exitCode, output }));
  });
}

async function waitForHealth(processHandle, url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (processHandle.exitCode !== null) {
      throw new Error(`Local Worker exited with ${processHandle.exitCode}`);
    }
    try {
      const response = await fetch(url);
      if (response.status === 200 || response.status === 503) return;
    } catch {
      // The local Worker is still starting.
    }
    await delay(250);
  }
  throw new Error("Timed out waiting for the local Worker");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function delay(milliseconds) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));
}
