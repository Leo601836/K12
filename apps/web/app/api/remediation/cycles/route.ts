import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../lib/http";
import {
  createRemediationCycle,
  listRemediationCycles,
} from "../../../../lib/remediation/service";
import { getOrCreateDemoSession } from "../../../../lib/session";

export async function GET(request: Request) {
  let setCookie: string | null = null;
  try {
    const studyPlanId = readId(
      new URL(request.url).searchParams.get("planId"),
      "补弱计划",
    );
    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const cycles = await listRemediationCycles(
      sessionContext.session.id,
      studyPlanId,
    );
    return jsonResponse({ cycles }, { cookie: setCookie });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message },
      { status: failure.status, cookie: setCookie },
    );
  }
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝。" }, { status: 403 });
  }
  let setCookie: string | null = null;
  try {
    const payload = await readJsonObject(request, 8_000);
    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const result = await createRemediationCycle(sessionContext.session.id, {
      paperId: readId(payload.paperId, "试卷"),
      analysisId: readId(payload.analysisId, "分析报告"),
      studyPlanId: readId(payload.studyPlanId, "补弱计划"),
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

function readId(value: unknown, label: string) {
  if (typeof value !== "string" || !/^[A-Za-z0-9-]{8,100}$/.test(value)) {
    throw new RequestBodyError(`${label}编号无效。`, 400);
  }
  return value;
}
