import { GAOKAO_REGION_NAMES, type GaokaoRegionName } from "../exam-context";
import { RequestBodyError } from "../http";
import { directIdentifierError } from "../privacy";

export interface PaperMetadata {
  title: string;
  grade: "高三";
  track: "gaokao";
  subject: "math";
  region: GaokaoRegionName;
  examYear: string | null;
  paperType: string | null;
  examDate: string | null;
  totalPointsX100: number | null;
}

export function readPaperMetadata(form: FormData): PaperMetadata {
  if (readString(form, "privacyAccepted", 8) !== "true") {
    throw new RequestBodyError(
      "请先确认试卷已经去除姓名、学校、班级、学号和联系方式。",
      422,
    );
  }
  const title = readString(form, "title", 100);
  if (!title) throw new RequestBodyError("请填写试卷标题。", 400);

  const grade = readString(form, "grade", 20);
  const track = readString(form, "track", 20);
  const subject = readString(form, "subject", 20);
  const region = readString(form, "region", 40);
  if (
    grade !== "高三" ||
    track !== "gaokao" ||
    subject !== "math" ||
    !GAOKAO_REGION_NAMES.has(region as GaokaoRegionName)
  ) {
    throw new RequestBodyError(
      "当前试卷闭环只开放高三、普通高考、数学；地区必须从全国省级列表中选择。",
      422,
    );
  }

  const examYear = optionalString(form, "examYear", 20);
  if (examYear && !/^20\d{2}$/.test(examYear)) {
    throw new RequestBodyError("考试年份格式无效。", 400);
  }
  const examDate = optionalString(form, "examDate", 20);
  if (examDate && !/^20\d{2}-\d{2}-\d{2}$/.test(examDate)) {
    throw new RequestBodyError("考试日期格式无效。", 400);
  }
  const paperType = optionalString(form, "paperType", 80);
  const identifierError = directIdentifierError(title, paperType ?? "");
  if (identifierError) {
    throw new RequestBodyError(identifierError, 422);
  }
  const totalScore = optionalString(form, "totalScore", 20);
  let totalPointsX100: number | null = null;
  if (totalScore) {
    const parsed = Number(totalScore);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1000) {
      throw new RequestBodyError("试卷总分格式无效。", 400);
    }
    totalPointsX100 = Math.round(parsed * 100);
  }

  return {
    title,
    grade,
    track,
    subject,
    region: region as GaokaoRegionName,
    examYear,
    paperType,
    examDate,
    totalPointsX100,
  };
}

function readString(form: FormData, key: string, maxLength: number) {
  const value = form.get(key);
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new RequestBodyError(`${key} 内容过长。`, 400);
  }
  return trimmed;
}

function optionalString(form: FormData, key: string, maxLength: number) {
  return readString(form, key, maxLength) || null;
}
