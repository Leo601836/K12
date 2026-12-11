export const PRODUCT_WORKFLOW_STAGE_IDS = [
  "step-1",
  "step-2",
  "step-3",
  "step-4",
  "step-5",
] as const;

export type ProductWorkflowStageId =
  (typeof PRODUCT_WORKFLOW_STAGE_IDS)[number];

export const PRODUCT_GRADES = new Set(["g1", "g2", "g3"]);
export const PRODUCT_TRACKS = new Set([
  "gaokao",
  "qiangji",
  "competition",
]);
export const PRODUCT_SUBJECTS = new Set([
  "math",
  "chinese",
  "english",
  "physics",
  "chemistry",
  "biology",
  "history",
  "geography",
  "politics",
  "informatics",
]);
export const PRODUCT_REGIONS = new Set([
  "河南",
  "全国通用",
  "北京",
  "上海",
  "浙江",
  "山东",
  "广东",
  "江苏",
  "四川",
  "其他地区",
]);

export type ProductLearningContext = {
  grade: string;
  track: string;
  subject: string;
  region: string;
  programStage: number;
};

export function parseProductLearningContext(
  input: Record<string, unknown>,
): ProductLearningContext | null {
  const grade = typeof input.grade === "string" ? input.grade : "";
  const track = typeof input.track === "string" ? input.track : "";
  const subject = typeof input.subject === "string" ? input.subject : "";
  const region = typeof input.region === "string" ? input.region : "";
  const rawProgramStage = input.programStage;
  const programStage =
    typeof rawProgramStage === "number"
      ? rawProgramStage
      : typeof rawProgramStage === "string" && /^\d+$/.test(rawProgramStage)
        ? Number(rawProgramStage)
        : Number.NaN;
  if (
    !PRODUCT_GRADES.has(grade) ||
    !PRODUCT_TRACKS.has(track) ||
    !PRODUCT_SUBJECTS.has(subject) ||
    !PRODUCT_REGIONS.has(region) ||
    !Number.isInteger(programStage) ||
    programStage < 0 ||
    programStage > 2
  ) {
    return null;
  }
  return { grade, track, subject, region, programStage };
}

export function productLearningPathKey(context: ProductLearningContext) {
  return [
    "product",
    context.grade,
    context.track,
    context.subject,
    context.region,
    `p${context.programStage + 1}`,
  ].join(":");
}

export function completedStagePrefix(stageIds: Iterable<string>) {
  const completed = new Set(stageIds);
  const prefix: ProductWorkflowStageId[] = [];
  for (const stageId of PRODUCT_WORKFLOW_STAGE_IDS) {
    if (!completed.has(stageId)) break;
    prefix.push(stageId);
  }
  return prefix;
}

export function nextProductStageId(completedStageIds: Iterable<string>) {
  const prefix = completedStagePrefix(completedStageIds);
  return PRODUCT_WORKFLOW_STAGE_IDS[prefix.length] ?? null;
}
