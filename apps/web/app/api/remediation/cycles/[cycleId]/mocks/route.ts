import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../../../lib/http";
import { generateRemediationMock } from "../../../../../../lib/remediation/service";
import { getOrCreateDemoSession } from "../../../../../../lib/session";

interface RouteContext {
  params: Promise<{ cycleId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝。" }, { status: 403 });
  }
  let setCookie: string | null = null;
  try {
    const { cycleId } = await context.params;
    if (!/^[A-Za-z0-9-]{8,100}$/.test(cycleId)) {
      throw new RequestBodyError("补弱循环编号无效。", 400);
    }
    const payload = await readJsonObject(request, 4_000);
    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const result = await generateRemediationMock(sessionContext.session.id, cycleId, {
      expectedCycleVersion: readOptionalVersion(payload.expectedCycleVersion),
    });
    return jsonResponse(result, {
      status: result.created ? 201 : 200,
      cookie: setCookie,
    });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message },
      { status: failure.status, cookie: setCookie },
    );
  }
}

function readOptionalVersion(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new RequestBodyError("补弱循环版本无效。", 400);
  }
  return value;
}
