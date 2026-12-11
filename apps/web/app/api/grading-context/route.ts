import { GAOKAO_REGION_NAMES, type GaokaoRegionName } from "../../../lib/exam-context";
import { loadProductGradingContext } from "../../../lib/grading-context";
import { jsonResponse, publicError, RequestBodyError } from "../../../lib/http";

const supportedSubjects = new Set([
  "math",
  "chinese",
  "english",
  "physics",
  "chemistry",
  "biology",
  "history",
  "geography",
  "politics",
]);

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const region = url.searchParams.get("region") ?? "全国通用";
    const subject = url.searchParams.get("subject") ?? "math";
    const examYear = Number(url.searchParams.get("examYear") ?? "2026");
    const gradeStage = url.searchParams.get("gradeStage") ?? "g3";
    if (!GAOKAO_REGION_NAMES.has(region as GaokaoRegionName)) {
      throw new RequestBodyError("地区无效。", 400);
    }
    if (!supportedSubjects.has(subject)) {
      throw new RequestBodyError("学科无效。", 400);
    }
    if (!Number.isSafeInteger(examYear) || examYear < 2012 || examYear > 2100) {
      throw new RequestBodyError("考试年份无效。", 400);
    }
    if (gradeStage !== "g1" && gradeStage !== "g2" && gradeStage !== "g3") {
      throw new RequestBodyError("年级阶段无效。", 400);
    }

    return jsonResponse({
      context: await loadProductGradingContext({
        region: region as GaokaoRegionName,
        subject,
        examYear,
        gradeStage,
      }),
    });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}
