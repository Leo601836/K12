export const GAOKAO_REGIONS = [
  { code: "CN", name: "全国通用" },
  { code: "CN-11", name: "北京" },
  { code: "CN-12", name: "天津" },
  { code: "CN-13", name: "河北" },
  { code: "CN-14", name: "山西" },
  { code: "CN-15", name: "内蒙古" },
  { code: "CN-21", name: "辽宁" },
  { code: "CN-22", name: "吉林" },
  { code: "CN-23", name: "黑龙江" },
  { code: "CN-31", name: "上海" },
  { code: "CN-32", name: "江苏" },
  { code: "CN-33", name: "浙江" },
  { code: "CN-34", name: "安徽" },
  { code: "CN-35", name: "福建" },
  { code: "CN-36", name: "江西" },
  { code: "CN-37", name: "山东" },
  { code: "CN-41", name: "河南" },
  { code: "CN-42", name: "湖北" },
  { code: "CN-43", name: "湖南" },
  { code: "CN-44", name: "广东" },
  { code: "CN-45", name: "广西" },
  { code: "CN-46", name: "海南" },
  { code: "CN-50", name: "重庆" },
  { code: "CN-51", name: "四川" },
  { code: "CN-52", name: "贵州" },
  { code: "CN-53", name: "云南" },
  { code: "CN-54", name: "西藏" },
  { code: "CN-61", name: "陕西" },
  { code: "CN-62", name: "甘肃" },
  { code: "CN-63", name: "青海" },
  { code: "CN-64", name: "宁夏" },
  { code: "CN-65", name: "新疆" },
] as const;

export const GAOKAO_REGION_NAMES = new Set<string>(
  GAOKAO_REGIONS.map((region) => region.name),
);

export type GaokaoRegionName = (typeof GAOKAO_REGIONS)[number]["name"];

export interface ExamPaperAssignmentEvidence {
  familyId: string;
  familyName: string;
  subjectScope: string;
  verificationStatus: string;
  sourceTitle: string | null;
  sourceUrl: string | null;
}

const verifiedAssignmentStatuses = new Set([
  "verified",
  "verified_multi_source",
  "verified_official_source",
]);

const subjectTokens: Record<string, string[]> = {
  math: ["math", "mathematics"],
  chinese: ["chinese"],
  english: ["english"],
  physics: ["physics"],
  chemistry: ["chemistry"],
  biology: ["biology"],
  history: ["history"],
  geography: ["geography"],
  politics: ["politics"],
};

export function gaokaoRegion(name: string) {
  return GAOKAO_REGIONS.find((region) => region.name === name) ?? null;
}

export function assignmentCoversSubject(scope: string, subject: string) {
  const normalized = scope.toLowerCase();
  if (normalized === "all" || normalized === "all_gaokao_subjects") return true;
  return (subjectTokens[subject] ?? [subject]).some((token) =>
    normalized.split("_").includes(token),
  );
}

export function isVerifiedPaperAssignment(status: string) {
  return verifiedAssignmentStatuses.has(status);
}

export function resolveExamContext(input: {
  region: GaokaoRegionName;
  subject: string;
  examYear: number;
  assignment?: ExamPaperAssignmentEvidence | null;
}) {
  const assignment =
    input.assignment && isVerifiedPaperAssignment(input.assignment.verificationStatus)
      ? input.assignment
      : null;
  const paper = assignment
    ? {
        mode: "verified_assignment" as const,
        familyId: assignment.familyId,
        familyName: assignment.familyName,
        verificationStatus: assignment.verificationStatus,
        verified: true,
        source: assignment.sourceTitle || assignment.sourceUrl
          ? { title: assignment.sourceTitle, url: assignment.sourceUrl }
          : null,
      }
    : {
        mode: "default_standard_fallback" as const,
        familyId: null,
        familyName: "全国通用练习结构（候选）",
        verificationStatus: "not_verified_for_selected_context",
        verified: false,
        source: null,
      };
  const scoring = {
    mode: "default_standard_fallback" as const,
    label: "全国通用练习评分标准",
    formal: false,
    regionSpecific: false,
    exitRule: "仅用于平台练习反馈，不替代本省当年官方评分细则",
  };
  const notice = assignment
    ? `${input.examYear} ${input.region} ${input.subject}卷型已有来源记录；当前练习判分仍使用全国通用候选标准，不冒充本省正式评分。`
    : `${input.examYear} ${input.region} ${input.subject}卷型尚无足够核验记录；已回退到全国通用候选结构与练习评分，不作地区正式判分。`;
  return {
    region: input.region,
    regionCode: gaokaoRegion(input.region)?.code ?? "CN",
    subject: input.subject,
    examYear: input.examYear,
    paper,
    scoring,
    notice,
  };
}
