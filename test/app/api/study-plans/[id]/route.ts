import { and, eq, sql } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  auditEvents,
  paperAnalyses,
  paperCases,
  studyPlanItems,
  studyPlans,
} from "../../../../db/schema";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  RequestBodyError,
  verifySameOrigin,
} from "../../../../lib/http";
import { directIdentifierError } from "../../../../lib/privacy";
import { getOrCreateDemoSession } from "../../../../lib/session";
import { loadPlans } from "../route";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const sessionContext = await getOrCreateDemoSession(request);
    const [plan] = await loadPlans(sessionContext.session.id, undefined, id);
    if (!plan) {
      return jsonResponse(
        { error: "计划不存在或不属于当前会话。" },
        { status: 404, cookie: sessionContext.setCookie },
      );
    }
    return jsonResponse({ plan }, { cookie: sessionContext.setCookie });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "跨站请求已被拒绝。" }, { status: 403 });
  }

  let setCookie: string | null = null;
  try {
    const { id } = await context.params;
    const payload = await readJsonObject(request, 64_000);
    const action = typeof payload.action === "string" ? payload.action : "";
    if (action !== "activate" && action !== "update") {
      throw new RequestBodyError("计划操作无效。", 400);
    }
    const sessionContext = await getOrCreateDemoSession(request);
    setCookie = sessionContext.setCookie;
    const db = getDb();
    const [owned] = await db
      .select({ plan: studyPlans, analysis: paperAnalyses, paper: paperCases })
      .from(studyPlans)
      .innerJoin(paperAnalyses, eq(studyPlans.analysisId, paperAnalyses.id))
      .innerJoin(paperCases, eq(studyPlans.paperId, paperCases.id))
      .where(
        and(
          eq(studyPlans.id, id),
          eq(studyPlans.sessionId, sessionContext.session.id),
          eq(paperAnalyses.sessionId, sessionContext.session.id),
          eq(paperCases.sessionId, sessionContext.session.id),
        ),
      )
      .limit(1);
    if (!owned) {
      return jsonResponse(
        { error: "计划不存在或不属于当前会话。" },
        { status: 404, cookie: setCookie },
      );
    }
    const plan = owned.plan;
    if (plan.status !== "draft") {
      throw new RequestBodyError("只有草稿计划可以编辑或启动。", 409);
    }
    if (
      owned.analysis.status !== "succeeded" ||
      owned.analysis.staleAt !== null ||
      owned.analysis.parseVersion !== owned.paper.currentParseVersion
    ) {
      throw new RequestBodyError("计划来源报告已失效，请基于最新分析重新生成计划。", 409);
    }
    const expectedVersion = readExpectedVersion(payload.expectedVersion, plan.version);
    if (expectedVersion !== plan.version) {
      throw new RequestBodyError("计划已被其他操作更新，请刷新后重试。", 409);
    }
    const items = await db
      .select()
      .from(studyPlanItems)
      .where(eq(studyPlanItems.planId, plan.id))
      .orderBy(studyPlanItems.itemOrder);
    if (items.length === 0) {
      throw new RequestBodyError("计划没有可执行任务，不能启动。", 409);
    }

    const now = new Date();
    if (action === "activate") {
      const activated = await db
        .update(studyPlans)
        .set({ status: "active", activatedAt: now, updatedAt: now })
        .where(
          and(
            eq(studyPlans.id, plan.id),
            eq(studyPlans.sessionId, sessionContext.session.id),
            eq(studyPlans.status, "draft"),
            eq(studyPlans.version, expectedVersion),
          ),
        )
        .returning({ id: studyPlans.id });
      if (activated.length === 0) {
        throw new RequestBodyError("计划已被其他操作更新，请刷新后重试。", 409);
      }
      await db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: sessionContext.session.id,
        action: "study_plan.activate",
        resourceType: "study_plan",
        resourceId: plan.id,
        outcome: "succeeded",
        metadataJson: JSON.stringify({
          paperId: plan.paperId,
          itemCount: items.length,
          version: expectedVersion,
        }),
      });
    } else {
      const update = readPlanUpdate(payload, items.map((item) => item.id));
      const identifierError = directIdentifierError(
        update.title,
        ...update.items.flatMap((item) => [
          item.title,
          item.instructions,
          item.evidenceRequirement,
        ]),
      );
      if (identifierError) throw new RequestBodyError(identifierError, 422);
      const claimedVersion = expectedVersion + 1;
      const claimToken =
        1_000_000_000 + crypto.getRandomValues(new Uint32Array(1))[0];
      const revisionIsCurrent = sql`exists (
        select 1 from study_plans as current_plan
        where current_plan.id = ${plan.id}
          and current_plan.session_id = ${sessionContext.session.id}
          and current_plan.status = 'draft'
          and current_plan.version = ${claimToken}
      )`;
      const [claimResult] = await db.batch([
        db
          .update(studyPlans)
          .set({ title: update.title, version: claimToken, updatedAt: now })
          .where(
            and(
              eq(studyPlans.id, plan.id),
              eq(studyPlans.sessionId, sessionContext.session.id),
              eq(studyPlans.status, "draft"),
              eq(studyPlans.version, expectedVersion),
            ),
          )
          .returning({ id: studyPlans.id }),
        db
          .update(studyPlanItems)
          .set({ itemOrder: sql`${studyPlanItems.itemOrder} + 1000` })
          .where(
            and(
              eq(studyPlanItems.planId, plan.id),
              revisionIsCurrent,
            ),
          ),
        ...update.items.map((item, index) =>
          db
            .update(studyPlanItems)
            .set({
              itemOrder: index + 1,
              title: item.title,
              instructions: item.instructions,
              evidenceRequirement: item.evidenceRequirement,
              updatedAt: now,
            })
            .where(
              and(
                eq(studyPlanItems.id, item.id),
                eq(studyPlanItems.planId, plan.id),
                revisionIsCurrent,
              ),
            ),
        ),
        db
          .update(studyPlans)
          .set({ version: claimedVersion, updatedAt: now })
          .where(
            and(
              eq(studyPlans.id, plan.id),
              eq(studyPlans.sessionId, sessionContext.session.id),
              eq(studyPlans.status, "draft"),
              eq(studyPlans.version, claimToken),
            ),
          ),
      ]);
      if (!Array.isArray(claimResult) || claimResult.length === 0) {
        throw new RequestBodyError("计划已被其他操作更新，请刷新后重试。", 409);
      }
      await db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: sessionContext.session.id,
        action: "study_plan.update",
        resourceType: "study_plan",
        resourceId: plan.id,
        outcome: "succeeded",
        metadataJson: JSON.stringify({
          itemCount: update.items.length,
          fromVersion: expectedVersion,
          toVersion: claimedVersion,
        }),
      });
    }

    const [updated] = await loadPlans(sessionContext.session.id, undefined, plan.id);
    return jsonResponse({ plan: updated }, { cookie: setCookie });
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse(
      { error: failure.message },
      { status: failure.status, cookie: setCookie },
    );
  }
}

function readPlanUpdate(payload: Record<string, unknown>, existingIds: string[]) {
  const title = readText(payload.title, "计划标题", 160);
  if (!Array.isArray(payload.items) || payload.items.length !== existingIds.length) {
    throw new RequestBodyError("计划任务必须完整保留；可以调整顺序和内容。", 400);
  }
  const seen = new Set<string>();
  const items = payload.items.map((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new RequestBodyError("计划任务格式无效。", 400);
    }
    const item = value as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id : "";
    if (!existingIds.includes(id) || seen.has(id)) {
      throw new RequestBodyError("计划任务编号无效或重复。", 400);
    }
    seen.add(id);
    return {
      id,
      title: readText(item.title, "任务标题", 160),
      instructions: readText(item.instructions, "任务说明", 2_000),
      evidenceRequirement: readText(item.evidenceRequirement, "验证证据", 1_000),
    };
  });
  return { title, items };
}

function readText(value: unknown, label: string, maxLength: number) {
  if (typeof value !== "string") {
    throw new RequestBodyError(`${label}不能为空。`, 400);
  }
  const text = value.trim();
  if (!text || text.length > maxLength) {
    throw new RequestBodyError(`${label}长度无效。`, 400);
  }
  return text;
}

function readExpectedVersion(value: unknown, fallback: number) {
  if (value === undefined) return fallback;
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > Number.MAX_SAFE_INTEGER
  ) {
    throw new RequestBodyError("计划版本无效。", 400);
  }
  return value;
}
