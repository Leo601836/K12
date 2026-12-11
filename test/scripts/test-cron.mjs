import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";

const port = 10_800 + (process.pid % 800);
const baseUrl = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  WRANGLER_WRITE_LOGS: "false",
  WRANGLER_LOG_PATH: resolve(".wrangler/logs"),
  XDG_CONFIG_HOME: resolve(".wrangler/xdg-cron-test"),
  MINIFLARE_REGISTRY_PATH: resolve(".wrangler/registry-cron-test"),
};

await runToCompletion(
  process.execPath,
  ["scripts/run-vinext.mjs", "migrate"],
  env,
);

const child = spawn(
  process.execPath,
  [
    "node_modules/wrangler/bin/wrangler.js",
    "dev",
    "--config",
    "wrangler.cron-test.json",
    "--persist-to",
    resolve(".wrangler/state"),
    "--port",
    String(port),
    "--test-scheduled",
    "--show-interactive-dev-session=false",
  ],
  { env, stdio: ["ignore", "pipe", "pipe"] },
);

let output = "";
const appendOutput = (chunk) => {
  output = `${output}${chunk.toString()}`.slice(-40_000);
};
child.stdout.on("data", appendOutput);
child.stderr.on("data", appendOutput);

try {
  await waitForHealth(child, `${baseUrl}/api/health`, 45_000);
  const response = await fetch(
    `${baseUrl}/__scheduled?cron=17+*+*+*+*`,
  );
  const body = await response.text();
  if (!response.ok || !body.includes("Ran scheduled event")) {
    throw new Error(
      `Scheduled cleanup smoke test failed (${response.status}): ${body}`,
    );
  }
  console.log("Scheduled D1 cleanup smoke test passed.");
} catch (error) {
  if (output) console.error(output);
  throw error;
} finally {
  if (child.exitCode === null) child.kill();
  await Promise.race([once(child, "exit"), delay(3_000)]);
}

async function waitForHealth(processHandle, url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (processHandle.exitCode !== null) {
      throw new Error(`Cron smoke Worker exited with ${processHandle.exitCode}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The local Worker is still starting.
    }
    await delay(250);
  }
  throw new Error("Timed out waiting for the cron smoke Worker");
}

function runToCompletion(command, args, childEnv) {
  return new Promise((resolveRun, rejectRun) => {
    const processHandle = spawn(command, args, {
      env: childEnv,
      stdio: "inherit",
    });
    processHandle.on("error", rejectRun);
    processHandle.on("exit", (code, signal) => {
      if (signal) {
        rejectRun(new Error(`Migration process stopped by ${signal}`));
      } else if (code === 0) {
        resolveRun();
      } else {
        rejectRun(new Error(`Migration process exited with ${code}`));
      }
    });
  });
}

function delay(milliseconds) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));
}
