import assert from "node:assert/strict";
import test from "node:test";

import {
  normalizeVinextDevArgs,
  normalizeWranglerDevArgs,
} from "../scripts/runtime-args.mjs";

test("Vinext development accepts the familiar --host alias", () => {
  assert.deepEqual(
    normalizeVinextDevArgs(["--host", "127.0.0.1", "--port", "8788"]),
    ["--hostname", "127.0.0.1", "--port", "8788"],
  );
  assert.deepEqual(normalizeVinextDevArgs(["--host=0.0.0.0"]), [
    "--hostname=0.0.0.0",
  ]);
});

test("Wrangler preview maps bind aliases to --ip, not upstream --host", () => {
  assert.deepEqual(
    normalizeWranglerDevArgs(["--host", "127.0.0.1", "-p", "8788"]),
    ["--ip", "127.0.0.1", "--port", "8788"],
  );
  assert.deepEqual(normalizeWranglerDevArgs(["--hostname=localhost"]), [
    "--ip=localhost",
  ]);
});
