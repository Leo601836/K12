import { and, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../db";
import {
  attempts,
  auditEvents,
  paperCases,
  studyPlanItems,
  studyPlans,
} from "../../../db/schema";
import { jsonResponse, publicError } from "../../../lib/http";
import { getOrCreateDemoSession } from "../../../lib/session";

const visibleActions = [
  "paper.upload",
  "paper.extract",
  "paper.parse.confirm",
  "paper.analyze",
  "study_plan.create",
  "study_plan.activate",
  "study_plan.complete",
];

export async function GET(request: Request) {
  try {
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();
    const [audits, practiceAttempts, completedPlanItems, papers] = await Promise.all([
      db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.sessionId, sessionContext.session.id),
            inArray(auditEvents.action, visibleActions),
          ),
        )
        .orderBy(desc(auditEvents.createdAt))
        .limit(100),
      db
        .select()
        .from(attempts)
        .where(eq(attempts.sessionId, sessionContext.session.id))
        .orderBy(desc(attempts.createdAt))
        .limit(100),
      db
        .select({ item: studyPlanItems, plan: studyPlans })
        .from(studyPlanItems)
        .innerJoin(studyPlans, eq(studyPlanItems.planId, studyPlans.id))
        .where(
          and(
            eq(studyPlans.sessionId, sessionContext.session.id),
            eq(studyPlanItems.status, "completed"),
          ),
        )
        .orderBy(desc(studyPlanItems.completedAt))
        .limit(100),
      db
        .select({ id: paperCases.id, title: paperCases.title })
        .from(paperCases)
        .where(eq(paperCases.sessionId, sessionContext.session.id)),
    ]);
    const paperTitles = new Map(papers.map((paper) => [paper.id, paper.title]));
    const auditRecords = audits
      .filter(
        (audit) =>
          visibleActions.includes(audit.action) && audit.outcome === "succeeded",
      )
      .map((audit) => {
        const metadata = safeObject(audit.metadataJson);
        const paperId = stringValue(metadata.paperId) ??
          (audit.resourceType === "paper_case" ? audit.resourceId : null);
        return {
          id: audit.id,
          type: audit.action,
          title: actionTitle(audit.action, metadata),
          detail: actionDetail(audit.action, metadata),
          paperId,
          paperTitle: paperId ? paperTitles.get(paperId) ?? null : null,
          resourceId: audit.resourceId,
          planId: stringValue(metadata.planId) ??
            (audit.resourceType === "study_plan" ? audit.resourceId : null),
          evidence: null,
          createdAt: audit.createdAt.toISOString(),
        };
      });
    const planCompletionRecords = completedPlanItems.map(({ item, plan }) => ({
      id: `plan-item:${item.id}`,
      type: "study_plan.item.complete",
      title: item.title,
      detail: "已提交完成证据",
      paperId: plan.paperId,
      paperTitle: paperTitles.get(plan.paperId) ?? null,
      resourceId: item.id,
      planId: plan.id,
      evidence: item.completionEvidenceText,
      createdAt: (item.completedAt ?? item.updatedAt).toISOString(),
    }));
    const practiceRecords = practiceAttempts.map((attempt) => ({
      id: attempt.id,
      type: "practice.attempt",
      title: "完成一次专项练习",
      detail: `${attempt.questionKey} · ${attempt.isCorrect === true ? "作答正确" : attempt.isCorrect === false ? "需要订正" : "等待判断"}`,
      paperId: null,
      paperTitle: null,
      resourceId: attempt.questionId,
      planId: null,
      evidence: attempt.reasoning,
      createdAt: attempt.createdAt.toISOString(),
    }));
    const records = [...auditRecords, ...planCompletionRecords, ...practiceRecords]
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, 100);
    return jsonResponse({ records }, { cookie: sessionContext.setCookie });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function actionTitle(action: string, metadata: Record<string, unknown>) {
  return {
    "paper.upload": "上传并保存试卷",
    "paper.extract": "完成试卷解析",
    "paper.parse.confirm": "确认人工校正版本",
    "paper.analyze": "生成证据诊断报告",
    "study_plan.create": "生成补弱计划草稿",
    "study_plan.activate": "启动补弱计划",
    "study_plan.item.complete": stringValue(metadata.title) ?? "完成计划任务",
    "study_plan.complete": "完成整份补弱计划",
  }[action] ?? "学习记录";
}

function actionDetail(action: string, metadata: Record<string, unknown>) {
  if (action === "paper.upload") {
    const count = numberValue(metadata.assetCount);
    return count ? `安全保存 ${count} 个文件` : "文件已进入私有存储";
  }
  if (action === "study_plan.create" || action === "study_plan.activate") {
    const count = numberValue(metadata.itemCount);
    return count ? `共 ${count} 个行动项` : "计划状态已更新";
  }
  if (action === "study_plan.item.complete") return "已提交完成证据";
  return "状态来自本地数据库";
}

function safeObject(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function stringValue(value: unknown) {
  return typeof value === "string" && value.length <= 2_000 ? value : null;
}

function numberValue(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
