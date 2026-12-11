import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../../../lib/http";
import { submitRemediationTargetAttempt } from "../../../../../../lib/remediation/service";
import { getOrCreateDemoSession } from "../../../../../../lib/session";

interface RouteContext {
  params: Promise<{ targetId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝。" }, { status: 403 });
  }
  let setCookie: string | null = null;
  try {
    const { targetId } = await context.params;
    if (!/^[A-Za-z0-9-]{8,100}$/.test(targetId)) {
      throw new RequestBodyError("补弱知识点编号无效。", 400);
    }
    const payload = await readJsonObject(request, 8_000);
    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const result = await submitRemediationTargetAttempt(
      sessionContext.session.id,
      targetId,
      {
        exerciseId: readId(payload.exerciseId, "练习"),
        answer: readAnswer(payload.answer),
        expectedCycleVersion: readOptionalVersion(payload.expectedCycleVersion),
      },
    );
    return jsonResponse(result, { status: 201, cookie: setCookie });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message },
      { status: failure.status, cookie: setCookie },
    );
  }
}

function readId(value: unknown, label: string) {
  if (typeof value !== "string" || !/^[A-Za-z0-9-]{8,100}$/.test(value)) {
    throw new RequestBodyError(`${label}编号无效。`, 400);
  }
  return value;
}

function readAnswer(value: unknown) {
  if (typeof value !== "string") throw new RequestBodyError("答案必须是文本。", 400);
  return value;
}

function readOptionalVersion(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new RequestBodyError("补弱循环版本无效。", 400);
  }
  return value;
}
