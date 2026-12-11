import { and, eq, ne } from "drizzle-orm";

import { getDb } from "../../../../../../../db";
import {
  auditEvents,
  remediationCycles,
  studyPlanItems,
  studyPlans,
} from "../../../../../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../../../../lib/http";
import { directIdentifierError } from "../../../../../../../lib/privacy";
import { getOrCreateDemoSession } from "../../../../../../../lib/session";

interface RouteContext {
  params: Promise<{ id: string; itemId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝。" }, { status: 403 });
  }

  let setCookie: string | null = null;
  try {
    const { id, itemId } = await context.params;
    const payload = await readJsonObject(request, 6_000);
    const evidence = readEvidence(payload.evidence);
    const identifierError = directIdentifierError(evidence);
    if (identifierError) throw new RequestBodyError(identifierError, 422);
    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const db = getDb();
    const [owned] = await db
      .select({ plan: studyPlans, item: studyPlanItems })
      .from(studyPlanItems)
      .innerJoin(studyPlans, eq(studyPlanItems.planId, studyPlans.id))
      .where(
        and(
          eq(studyPlans.id, id),
          eq(studyPlans.sessionId, sessionContext.session.id),
          eq(studyPlanItems.id, itemId),
        ),
      )
      .limit(1);
    if (!owned) {
      return jsonResponse(
        { error: "计划任务不存在或不属于当前会话。" },
        { status: 404, cookie: setCookie },
      );
    }
    if (owned.item.status === "completed") {
      return jsonResponse(
        {
          completed: true,
          planCompleted: owned.plan.status === "completed",
          completedAt: owned.item.completedAt?.toISOString() ?? null,
          evidence: owned.item.completionEvidenceText,
        },
        { cookie: setCookie },
      );
    }
    if (owned.plan.status !== "active") {
      throw new RequestBodyError("请先确认并启动计划。", 409);
    }
    if (owned.item.actionType !== "targeted_review") {
      throw new RequestBodyError(
        "逐点补弱任务不能用文字证据直接完成，请进入当前知识点并依次完成易、中、高练习。",
        409,
      );
    }
    const remediationCycle = await db.query.remediationCycles.findFirst({
      where: and(
        eq(remediationCycles.studyPlanId, owned.plan.id),
        eq(remediationCycles.sessionId, sessionContext.session.id),
      ),
    });
    if (remediationCycle) {
      throw new RequestBodyError(
        "该计划已经进入逐点补弱流程，完成状态只能由服务端练习与 Demo 掌握规则生成。",
        409,
      );
    }

    const now = new Date();
    const completedItem = await db
      .update(studyPlanItems)
      .set({
        status: "completed",
        completionEvidenceText: evidence,
        completedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(studyPlanItems.id, owned.item.id),
          eq(studyPlanItems.planId, owned.plan.id),
          eq(studyPlanItems.status, "pending"),
        ),
      )
      .returning({ id: studyPlanItems.id });
    if (completedItem.length === 0) {
      const latest = await db.query.studyPlanItems.findFirst({
        where: and(
          eq(studyPlanItems.id, owned.item.id),
          eq(studyPlanItems.planId, owned.plan.id),
        ),
      });
      if (latest?.status === "completed") {
        const latestPlan = await db.query.studyPlans.findFirst({
          where: and(
            eq(studyPlans.id, owned.plan.id),
            eq(studyPlans.sessionId, sessionContext.session.id),
          ),
        });
        return jsonResponse(
          {
            completed: true,
            planCompleted: latestPlan?.status === "completed",
            completedAt: latest.completedAt?.toISOString() ?? null,
            evidence: latest.completionEvidenceText,
          },
          { cookie: setCookie },
        );
      }
      throw new RequestBodyError("任务状态已变化，请刷新后重试。", 409);
    }
    await db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      sessionId: sessionContext.session.id,
      action: "study_plan.item.complete",
      resourceType: "study_plan_item",
      resourceId: owned.item.id,
      outcome: "succeeded",
      metadataJson: JSON.stringify({
        planId: owned.plan.id,
        paperId: owned.plan.paperId,
        title: owned.item.title,
        evidence,
      }),
    });

    const remaining = await db
      .select({ id: studyPlanItems.id })
      .from(studyPlanItems)
      .where(
        and(
          eq(studyPlanItems.planId, owned.plan.id),
          ne(studyPlanItems.status, "completed"),
        ),
      )
      .limit(1);
    const planCompleted = remaining.length === 0;
    if (planCompleted) {
      const completedPlan = await db
        .update(studyPlans)
        .set({ status: "completed", completedAt: now, updatedAt: now })
        .where(
          and(
            eq(studyPlans.id, owned.plan.id),
            eq(studyPlans.sessionId, sessionContext.session.id),
            eq(studyPlans.status, "active"),
          ),
        )
        .returning({ id: studyPlans.id });
      if (completedPlan.length > 0) {
        await db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          sessionId: sessionContext.session.id,
          action: "study_plan.complete",
          resourceType: "study_plan",
          resourceId: owned.plan.id,
          outcome: "succeeded",
          metadataJson: JSON.stringify({ paperId: owned.plan.paperId }),
        });
      }
    }

    return jsonResponse(
      {
        completed: true,
        planCompleted,
        completedAt: now.toISOString(),
        evidence,
      },
      { cookie: setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message },
      { status: failure.status, cookie: setCookie },
    );
  }
}

function readEvidence(value: unknown) {
  if (typeof value !== "string") {
    throw new RequestBodyError("请填写完成证据。", 400);
  }
  const evidence = value.trim();
  if (evidence.length < 3 || evidence.length > 1_000) {
    throw new RequestBodyError("完成证据需为 3—1000 个字符。", 400);
  }
  return evidence;
}
