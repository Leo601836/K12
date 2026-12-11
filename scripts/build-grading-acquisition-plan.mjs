import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const migrationPath = "apps/web/drizzle/0017_nifty_bucky.sql";
const outputPath =
  "data/foundation/sources/gaokao-grading-acquisition-unbounded-plan.json";
const reportPath =
  "reports/official-source-research/grading-acquisition-unbounded-plan-2026-08-28.md";
const builtAt = "2026-08-28T20:00:00+08:00";
const yearFrom = 2017;
const yearTo = 2026;

const artifactQueries = [
  ["marking_process", "高考评卷现场 网上评卷 双评 试评"],
  ["math_marking_process", "高考数学评卷 数学阅卷 得分点 多种解法"],
  ["scoring_policy", "高考评分参考 评分细则 保密 评卷规定"],
  ["answering_guidance", "高考数学规范答题 答题卡 扫描 失分"],
  ["score_review_policy", "高考成绩复核 复查 评卷 评分细则"],
  ["grader_selection", "高考评卷教师 选聘 培训 考核 数学"],
  ["paper_answer_index", "高考数学真题 参考答案 地方卷 全国卷"],
  ["step_scoring_claim", "高考数学分步给分 评分细则 典型扣分"],
];

export function buildPlan(sql) {
  const regions = parseRegions(sql);
  const targets = [];
  for (const region of regions) {
    for (let year = yearFrom; year <= yearTo; year += 1) {
      for (const [artifactType, phrase] of artifactQueries) {
        targets.push({
          id: `grading-acquisition-${region.code.toLowerCase()}-${year}-${artifactType}`,
          regionCode: region.code,
          regionName: region.name,
          year,
          subject: "math",
          track: "gaokao",
          artifactType,
          query: `${region.searchName} ${year} ${phrase}`,
          sourceTierOrder: [
            "official_primary",
            "school_or_teaching_research",
            "commercial_question_bank",
            "community",
          ],
          status: "planned",
          recordLimit: null,
          stableCursor: null,
          lastAttemptAt: null,
          acceptedUniqueUrlCount: 0,
          rejectedUrlCount: 0,
        });
      }
    }
  }
  return {
    schemaVersion: "gaokao-grading-acquisition-unbounded-plan-v1",
    builtAt,
    scope: {
      track: "gaokao",
      subject: "math",
      yearFrom,
      yearTo,
      regionCount: regions.length,
      artifactTypeCount: artifactQueries.length,
    },
    policy: {
      recordLimit: null,
      appendOnly: true,
      exactUrlDeduplicationRequired: true,
      normalizedUrlDeduplicationRequired: true,
      rejectedAndQuarantinedNeverAutoApproved: true,
      copyrightedFullContentCaptureAllowed: false,
      internalPreviewApprovalDoesNotGrantAcademicRightsOrProductApproval: true,
      continuation:
        "continue_append_only_passes_until_three_consecutive_passes_find_no_new_unique_public_urls",
    },
    summary: {
      targetCount: targets.length,
      acceptedSourceCount: 0,
      note:
        "targetCount is a search-work queue, not an acquired-source or formal-coverage claim",
    },
    targets,
  };
}

export function parseRegions(sql) {
  const rows = [
    {
      code: "CN",
      name: "全国/卷型通用",
      searchName: "全国 高考",
    },
  ];
  for (const match of sql.matchAll(
    /\('([^']+)'\s*,\s*'province'\s*,\s*'(CN-\d{2})'\s*,\s*'([^']+)'/gu,
  )) {
    rows.push({
      code: match[2],
      name: match[3].replace(/基础资料库$/u, ""),
      searchName: match[3].replace(/[省市]|自治区|壮族|回族|维吾尔|基础资料库/gu, ""),
    });
  }
  if (rows.length !== 32) {
    throw new Error(`expected national plus 31 province regions, found ${rows.length}`);
  }
  return rows;
}

function renderReport(plan) {
  return `# 高考数学评卷资料无上限采集计划

生成时间：${plan.builtAt}

本计划建立 ${plan.summary.targetCount} 个持续搜索单元：全国加 31 个省级地区、2017—2026 十年、8 类资料。每个单元的 \`recordLimit=null\`，没有人为数量上限。

## 重要边界

- ${plan.summary.targetCount} 是搜索工作队列，不是已经获得的资料数，也不是正式地区覆盖。
- 新资料必须按 URL 去重、核验来源、记录权利边界，并只追加保存。
- 只有通过合同校验的候选才能进入内部研究；被拒绝、隔离或权利禁止的资料永不自动批准。
- 内部使用批准不等于教师学术审核、版权授权、正式评分权威、学生产品批准或公网发布。
- 不保存受版权保护的整套试卷、完整答案、完整评分细则或视频正文。

## 搜索维度

| 维度 | 数量 |
|---|---:|
| 全国与省级地区 | ${plan.scope.regionCount} |
| 年份 | ${plan.scope.yearTo - plan.scope.yearFrom + 1} |
| 资料类型 | ${plan.scope.artifactTypeCount} |
| 搜索单元 | ${plan.summary.targetCount} |

采集以连续三轮没有发现新的唯一公开 URL 作为“当前公开面暂时饱和”的信号，而不是设置记录数量上限。
`;
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : null;
if (invokedPath === fileURLToPath(import.meta.url)) {
  const sql = readFileSync(resolve(root, migrationPath), "utf8");
  const plan = buildPlan(sql);
  if (process.argv.includes("--write")) {
    write(outputPath, `${JSON.stringify(plan, null, 2)}\n`);
    write(reportPath, renderReport(plan));
  }
  process.stdout.write(
    `${JSON.stringify({
      status: "ok",
      targetCount: plan.summary.targetCount,
      regionCount: plan.scope.regionCount,
      yearCount: plan.scope.yearTo - plan.scope.yearFrom + 1,
      artifactTypeCount: plan.scope.artifactTypeCount,
      recordLimit: plan.policy.recordLimit,
      output: process.argv.includes("--write") ? outputPath : null,
      report: process.argv.includes("--write") ? reportPath : null,
    })}\n`,
  );
}

function write(path, content) {
  const target = resolve(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}
