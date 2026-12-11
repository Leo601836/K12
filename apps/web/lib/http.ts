export const jsonHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
} as const;

export function jsonResponse(
  data: unknown,
  init: ResponseInit & { cookie?: string | null } = {},
) {
  const headers = new Headers(init.headers);
  for (const [key, value] of Object.entries(jsonHeaders)) {
    headers.set(key, value);
  }
  if (init.cookie) headers.append("Set-Cookie", init.cookie);
  return Response.json(data, { ...init, headers });
}

export function verifySameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") return false;
  if (!origin) return true;
  return origin === new URL(request.url).origin;
}

export async function readJsonObject(
  request: Request,
  maxBytes = 32_000,
): Promise<Record<string, unknown>> {
  const mediaType = request.headers
    .get("content-type")
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();
  if (mediaType !== "application/json") {
    throw new RequestBodyError("请求必须使用 application/json", 415);
  }
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new RequestBodyError("请求内容过长", 413);
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
    throw new RequestBodyError("请求内容过长", 413);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new RequestBodyError("请求不是有效 JSON", 400);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new RequestBodyError("请求必须是 JSON 对象", 400);
  }
  return parsed as Record<string, unknown>;
}

export class RequestBodyError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export function publicError(error: unknown) {
  if (error instanceof RequestBodyError) {
    return { status: error.status, message: error.message };
  }
  const message = error instanceof Error ? error.message : "未知错误";
  if (message.includes("D1 binding") || message.includes("no such table")) {
    return {
      status: 503,
      message: "数据库服务尚未完成配置，请先应用 D1 迁移后重试。",
    };
  }
  return { status: 500, message: "服务暂时不可用，请稍后重试。" };
}
