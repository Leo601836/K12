import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const candidates = [
  process.env.FOUNDATION_PYTHON,
  process.env.USERPROFILE
    ? path.join(
        process.env.USERPROFILE,
        ".cache",
        "codex-runtimes",
        "codex-primary-runtime",
        "dependencies",
        "python",
        process.platform === "win32" ? "python.exe" : "bin/python3",
      )
    : null,
  process.platform === "win32" ? "python" : "python3",
].filter(Boolean);

let python = null;
for (const candidate of candidates) {
  if (path.isAbsolute(candidate) && !existsSync(candidate)) continue;
  const probe = spawnSync(candidate, ["-c", "import pypdf"], { stdio: "ignore" });
  if (probe.status === 0) {
    python = candidate;
    break;
  }
}

if (!python) {
  throw new Error("未找到包含 pypdf 的 Python。可通过 FOUNDATION_PYTHON 指定解释器路径。");
}

const result = spawnSync(python, [path.join(workspaceRoot, "scripts", "foundation-extract.py"), ...process.argv.slice(2)], {
  cwd: workspaceRoot,
  stdio: "inherit",
});
process.exit(result.status ?? 1);
