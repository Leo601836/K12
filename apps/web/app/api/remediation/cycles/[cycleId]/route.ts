import { jsonResponse, publicError, RequestBodyError } from "../../../../../lib/http";
import { loadRemediationCycleDetail } from "../../../../../lib/remediation/service";
import { getOrCreateDemoSession } from "../../../../../lib/session";

interface RouteContext {
  params: Promise<{ cycleId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  let setCookie: string | null = null;
  try {
    const { cycleId } = await context.params;
    if (!/^[A-Za-z0-9-]{8,100}$/.test(cycleId)) {
      throw new RequestBodyError("补弱循环编号无效。", 400);
    }
    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const cycle = await loadRemediationCycleDetail(
      sessionContext.session.id,
      cycleId,
    );
    return jsonResponse({ cycle }, { cookie: setCookie });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message },
      { status: failure.status, cookie: setCookie },
    );
  }
}
