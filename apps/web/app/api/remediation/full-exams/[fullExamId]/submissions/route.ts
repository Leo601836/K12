import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../../../lib/http";
import { submitRemediationFullExam } from "../../../../../../lib/remediation/service";
import { getOrCreateDemoSession } from "../../../../../../lib/session";

interface RouteContext {
  params: Promise<{ fullExamId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝。" }, { status: 403 });
  }
  let setCookie: string | null = null;
  try {
    const { fullExamId } = await context.params;
    if (!/^[A-Za-z0-9-]{8,100}$/.test(fullExamId)) {
      throw new RequestBodyError("完整演示卷编号无效。", 400);
    }
    const payload = await readJsonObject(request, 256_000);
    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const result = await submitRemediationFullExam(
      sessionContext.session.id,
      fullExamId,
      {
        answers: payload.answers as Array<{
          itemId: string;
          answer: string | string[] | Record<string, string>;
        }>,
        expectedCycleVersion: readOptionalVersion(payload.expectedCycleVersion),
        expectedFullExamVersion: readOptionalVersion(
          payload.expectedFullExamVersion,
        ),
      },
    );
    return jsonResponse(result, { status: result.reused ? 200 : 201, cookie: setCookie });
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
    throw new RequestBodyError("提交版本无效。", 400);
  }
  return value;
}
