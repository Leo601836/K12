/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  PAPER_FILES: R2Bucket;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface ScheduledController {
  scheduledTime: number;
  cron: string;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (
      url.pathname === "/" &&
      (request.method === "GET" || request.method === "HEAD")
    ) {
      return withSecurityHeaders(
        new Response(null, {
          status: 307,
          headers: { Location: "/platform/" },
        }),
        request,
      );
    }

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      const imageResponse = await handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
      return withSecurityHeaders(imageResponse, request);
    }

    const response = await handler.fetch(request, env, ctx);
    return withSecurityHeaders(response, request);
  },
  async scheduled(
    _controller: ScheduledController,
    env: Env,
  ) {
    // Await the cleanup so Cron success/failure reflects the actual D1 result.
    await cleanExpiredDemoData(env.DB, env.PAPER_FILES);
  },
};

async function cleanExpiredDemoData(database: D1Database, paperFiles: R2Bucket) {
  const nowSeconds = Math.floor(Date.now() / 1_000);
  const bucketCutoffSeconds = nowSeconds - 2 * 24 * 60 * 60;
  const auditCutoffSeconds = nowSeconds - 30 * 24 * 60 * 60;
  await database
    .prepare("DELETE FROM rate_limit_buckets WHERE updated_at < ?")
    .bind(bucketCutoffSeconds)
    .run();
  const expiredAssets = await database
    .prepare(
      `SELECT paper_assets.object_key
       FROM paper_assets
       INNER JOIN paper_cases ON paper_cases.id = paper_assets.paper_id
       INNER JOIN app_sessions ON app_sessions.id = paper_cases.session_id
       WHERE app_sessions.expires_at <= ?`,
    )
    .bind(nowSeconds)
    .all<{ object_key: string }>();
  for (let index = 0; index < expiredAssets.results.length; index += 1000) {
    await paperFiles.delete(
      expiredAssets.results
        .slice(index, index + 1000)
        .map((row) => row.object_key),
    );
  }
  // Service lifecycle rows intentionally use RESTRICT between request, order,
  // outcome, feedback and attempt evidence. Delete the expired session's
  // dependent rows in lifecycle order before the app_sessions CASCADE fires,
  // otherwise SQLite evaluates RESTRICT before the sibling session cascades.
  for (const table of [
    "platform_service_attempt_links",
    "platform_service_feedback",
    "platform_service_outcomes",
    "platform_service_orders",
    "platform_service_requests",
  ]) {
    await database
      .prepare(
        `DELETE FROM ${table}
         WHERE session_id IN (
           SELECT id FROM app_sessions WHERE expires_at <= ?
         )`,
      )
      .bind(nowSeconds)
      .run();
  }
  await database
    .prepare("DELETE FROM app_sessions WHERE expires_at <= ?")
    .bind(nowSeconds)
    .run();
  await database
    .prepare("DELETE FROM audit_events WHERE created_at < ?")
    .bind(auditCutoffSeconds)
    .run();
}

function withSecurityHeaders(response: Response, request: Request) {
  const secured = new Response(response.body, response);
  secured.headers.set("X-Content-Type-Options", "nosniff");
  secured.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  secured.headers.set("X-Frame-Options", "DENY");
  secured.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  secured.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );
  secured.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: blob:; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'",
  );
  if (new URL(request.url).protocol === "https:") {
    secured.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }
  return secured;
}

export default worker;
