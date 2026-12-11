import { spawn } from "node:child_process";
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  normalizeVinextDevArgs,
  normalizeWranglerDevArgs,
} from "./runtime-args.mjs";

const requestedCommand = process.argv[2] ?? "dev";
const command = requestedCommand === "preview" ? "start" : requestedCommand;
const commandArgs = process.argv.slice(3);
const runtimeCommandArgs =
  command === "start"
    ? normalizeWranglerDevArgs(commandArgs)
    : command === "dev"
      ? normalizeVinextDevArgs(commandArgs)
      : commandArgs;
const localRuntimeKeys = [
  "LLM_API_MODE",
  "LLM_BASE_URL",
  "LLM_MODEL",
  "LLM_PROVIDER_LABEL",
  "LLM_API_KEY",
  "OPENAI_API_KEY",
  "LLM_TIMEOUT_MS",
  "LLM_RATE_LIMIT_SALT",
  "METHODOLOGY_INTERNAL_REVIEW_ENABLED",
  "METHODOLOGY_INTERNAL_TRUST_AUTH_HEADERS",
  "METHODOLOGY_INTERNAL_REVIEWER_EMAILS",
  "METHODOLOGY_INTERNAL_REVIEW_TOKEN",
  "PAPER_VISION_API_MODE",
  "PAPER_VISION_BASE_URL",
  "PAPER_VISION_MODEL",
  "PAPER_VISION_PROVIDER_LABEL",
  "PAPER_VISION_API_KEY",
  "PAPER_AI_TIMEOUT_MS",
  "PAPER_EXTRACTION_TOTAL_TIMEOUT_MS",
  "PAPER_PDF_INPUT_MODE",
  "PAPER_OCR_MODEL",
  "PAPER_OCR_TIMEOUT_MS",
  "PAPER_OCR_MAX_TEXT_CHARS",
  "PAPER_OCR_TOTAL_TEXT_CHARS",
  "PAPER_CHAT_STRUCTURED_OUTPUT",
  "PAPER_MAX_ASSETS",
  "PAPER_MAX_ASSET_BYTES",
  "PAPER_MAX_TOTAL_BYTES",
];
const localEnv = await readLocalEnvironment(resolve(".env.local"));
const env = {
  ...localEnv,
  ...process.env,
  // The Cloudflare Vite plugin supplies the real local D1 binding. Disabling
  // it makes the UI load, but every API route fails at runtime.
  SITES_LOCAL_PREVIEW: "0",
  WRANGLER_WRITE_LOGS: process.env.WRANGLER_WRITE_LOGS ?? "false",
  WRANGLER_LOG_PATH:
    process.env.WRANGLER_LOG_PATH ?? resolve(".wrangler/logs"),
  MINIFLARE_REGISTRY_PATH:
    process.env.MINIFLARE_REGISTRY_PATH ?? resolve(".wrangler/registry"),
  XDG_CONFIG_HOME:
    process.env.XDG_CONFIG_HOME ?? resolve(".wrangler/xdg-config"),
  CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:
    process.env.CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV ??
    (command === "dev" || command === "start" ? "true" : undefined),
  ZHIJING_LOCAL_RUNTIME_KEYS:
    command === "dev" ? localRuntimeKeys.join(",") : undefined,
};

async function readLocalEnvironment(filePath) {
  let raw;
  try {
    raw = await readFile(filePath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return {};
    throw error;
  }
  const values = {};
  for (const sourceLine of raw.split(/\r?\n/)) {
    const line = sourceLine.trim();
    if (!line || line.startsWith("#")) continue;
    const normalized = line.startsWith("export ") ? line.slice(7).trim() : line;
    const separator = normalized.indexOf("=");
    if (separator <= 0) continue;
    const key = normalized.slice(0, separator).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = normalized.slice(separator + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

if (command === "migrate") {
  await prepareLocalDatabase();
  process.exit(0);
}

let previewDirectory;
if (command === "dev" || command === "start") {
  await prepareLocalDatabase();
}
if (command === "start") {
  previewDirectory = await preparePreviewSnapshot();
}

const runtimeArgs =
  command === "start"
    ? [
        "node_modules/wrangler/bin/wrangler.js",
        "dev",
        "--config",
        resolve(previewDirectory, "server/wrangler.json"),
        "--persist-to",
        resolve(".wrangler/state"),
        "--show-interactive-dev-session=false",
        ...runtimeCommandArgs,
      ]
    : ["node_modules/vinext/dist/cli.js", command, ...runtimeCommandArgs];

const child = spawn(process.execPath, runtimeArgs, { env, stdio: "inherit" });

child.on("exit", async (code, signal) => {
  if (previewDirectory) {
    await rm(previewDirectory, { recursive: true, force: true });
  }
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 1);
});

async function preparePreviewSnapshot() {
  const sourceDirectory = resolve("dist");
  const previewsDirectory = resolve(".wrangler", "previews");
  const destinationDirectory = resolve(previewsDirectory, String(process.pid));
  const deadline = Date.now() + 20_000;

  await mkdir(previewsDirectory, { recursive: true });

  while (Date.now() < deadline) {
    const first = await buildFingerprint(sourceDirectory);
    if (!first) {
      await delay(250);
      continue;
    }

    await delay(350);
    const stable = await buildFingerprint(sourceDirectory);
    if (!stable || stable.version !== first.version) continue;

    await rm(destinationDirectory, { recursive: true, force: true });
    await cp(sourceDirectory, destinationDirectory, { recursive: true });

    const [sourceAfterCopy, destination] = await Promise.all([
      buildFingerprint(sourceDirectory),
      buildFingerprint(destinationDirectory),
    ]);
    if (
      sourceAfterCopy?.version === stable.version &&
      destination?.shape === stable.shape
    ) {
      await declarePreviewRuntimeSecrets(destinationDirectory, env);
      return destinationDirectory;
    }
  }

  throw new Error(
    "The production build is missing or still changing. Wait for `npm run build` to finish, then run `npm start` again.",
  );
}

async function declarePreviewRuntimeSecrets(previewDirectory, runtimeEnvironment) {
  const configPath = resolve(previewDirectory, "server", "wrangler.json");
  const config = JSON.parse(await readFile(configPath, "utf8"));
  const configuredRuntimeKeys = localRuntimeKeys.filter((key) => key in runtimeEnvironment);
  if (runtimeEnvironment.ZHIJING_TEST_RUNTIME_VARS === "1") {
    config.vars = {
      ...config.vars,
      ...Object.fromEntries(
        configuredRuntimeKeys.map((key) => [key, runtimeEnvironment[key] ?? ""]),
      ),
    };
    config.secrets = { required: [] };
  } else {
    config.secrets = { required: configuredRuntimeKeys };
  }
  await writeFile(configPath, `${JSON.stringify(config)}\n`, "utf8");
}

async function buildFingerprint(directory) {
  try {
    const files = await collectFiles(directory);
    const required = new Set([
      "client/_headers",
      "client/platform/index.html",
      "client/platform/platform.css",
      "client/platform/platform.js",
      "client/product/index.html",
      "server/__vite_rsc_assets_manifest.js",
      "server/index.js",
      "server/ssr/__vite_rsc_assets_manifest.js",
      "server/ssr/index.js",
      "server/wrangler.json",
    ]);
    if (files.length === 0 || [...required].some((path) => !files.some((file) => file.path === path))) {
      return null;
    }

    const shape = files.map((file) => `${file.path}:${file.size}`).join("|");
    const version = files
      .map((file) => `${file.path}:${file.size}:${file.modifiedAt}`)
      .join("|");
    return { shape, version };
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
}

async function collectFiles(directory, relativeDirectory = "") {
  const absoluteDirectory = relativeDirectory
    ? resolve(directory, relativeDirectory)
    : directory;
  const entries = await readdir(absoluteDirectory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const relativePath = relativeDirectory
      ? `${relativeDirectory}/${entry.name}`
      : entry.name;
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(directory, relativePath)));
      continue;
    }
    if (!entry.isFile()) continue;
    const information = await stat(resolve(directory, relativePath));
    files.push({
      path: relativePath.replaceAll("\\", "/"),
      size: information.size,
      modifiedAt: information.mtimeMs,
    });
  }

  return files.sort((left, right) => left.path.localeCompare(right.path));
}

function delay(milliseconds) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));
}

async function prepareLocalDatabase() {
  const wranglerDirectory = resolve(".wrangler");
  const configPath = resolve(wranglerDirectory, "zhijing-local.json");
  const persistencePath = resolve(wranglerDirectory, "state");
  const migrationsDirectory = resolve("drizzle");

  await mkdir(wranglerDirectory, { recursive: true });
  await writeFile(
    configPath,
    JSON.stringify(
      {
        name: "zhijing-education-demo-local",
        main: normalizePath(resolve("worker/index.ts")),
        compatibility_date: "2026-05-15",
        compatibility_flags: ["nodejs_compat"],
        d1_databases: [
          {
            binding: "DB",
            database_name: "site-creator-d1",
            database_id: "00000000-0000-4000-8000-000000000000",
            migrations_dir: normalizePath(migrationsDirectory),
          },
        ],
      },
      null,
      2,
    ),
    "utf8",
  );

  const exitCode = await run(
    [
      "node_modules/wrangler/bin/wrangler.js",
      "d1",
      "migrations",
      "apply",
      "DB",
      "--local",
      "--config",
      configPath,
      "--persist-to",
      persistencePath,
    ],
    { ...env, CI: env.CI ?? "1" },
  );
  if (exitCode !== 0) process.exit(exitCode);
}

function run(args, childEnv) {
  return new Promise((resolveExit) => {
    const processHandle = spawn(process.execPath, args, {
      env: childEnv,
      stdio: "inherit",
    });
    processHandle.on("exit", (code, signal) => {
      if (signal) {
        process.kill(process.pid, signal);
        return;
      }
      resolveExit(code ?? 1);
    });
  });
}

function normalizePath(value) {
  return value.replaceAll("\\", "/");
}
