import { sql } from "drizzle-orm";
import { env } from "cloudflare:workers";

import { getDb } from "../../../db";
import { jsonResponse } from "../../../lib/http";
import { getRuntimeValue } from "../../../lib/runtime-env";

export async function GET() {
  try {
    const db = getDb();
    await db.run(sql`select 1`);
    const llmConfigured = Boolean(
      (getRuntimeValue("LLM_API_KEY") || getRuntimeValue("OPENAI_API_KEY")) &&
        getRuntimeValue("LLM_MODEL") &&
        getRuntimeValue("LLM_RATE_LIMIT_SALT"),
    );
    const paperVisionConfigured = Boolean(
      (getRuntimeValue("PAPER_VISION_API_KEY") ||
        getRuntimeValue("LLM_API_KEY") ||
        getRuntimeValue("OPENAI_API_KEY")) &&
        (getRuntimeValue("PAPER_VISION_MODEL") || getRuntimeValue("LLM_MODEL")),
    );
    const storageConfigured = Boolean(env.PAPER_FILES);
    const ready = llmConfigured && paperVisionConfigured && storageConfigured;
    return jsonResponse({
      status: ready ? "ready" : "degraded",
      database: "ready",
      storage: storageConfigured ? "configured" : "not_configured",
      llm: llmConfigured ? "configured" : "not_configured",
      paperVision: paperVisionConfigured ? "configured" : "not_configured",
    });
  } catch {
    return jsonResponse(
      {
        status: "unavailable",
        database: "unavailable",
        storage: "unknown",
        llm: "unknown",
        paperVision: "unknown",
      },
      { status: 503 },
    );
  }
}
