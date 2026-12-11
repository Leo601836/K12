import { asc, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../../db";
import {
  auditEvents,
  learnerGrowthAnalysisRuns,
  learnerGrowthProfiles,
  learningRoundEvents,
  learningRounds,
  profiles,
} from "../../../../db/schema";
import {
  analyzeLearnerGrowth,
  learnerGrowthAgentVersion,
  type GrowthRoundEvidence,
} from "../../../../lib/growth/agent";
import {
  jsonResponse,
  publicError,
  readJsonObject,
  verifySameOrigin,
} from "../../../../lib/http";
import { getOrCreateDemoSession, sha256 } from "../../../../lib/session";

export async function GET(request: Request) {
  try {
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();
    const [profile] = await db
      .select()
      .from(learnerGrowthProfiles)
      .where(eq(learnerGrowthProfiles.sessionId, sessionContext.session.id))
      .limit(1);
    const runs = profile
      ? await db
          .select({
            id: learnerGrowthAnalysisRuns.id,
            status: learnerGrowthAnalysisRuns.status,
            inputRoundCount: learnerGrowthAnalysisRuns.inputRoundCount,
            agentVersion: learnerGrowthAnalysisRuns.agentVersion,
            humanReviewStatus: learnerGrowthAnalysisRuns.humanReviewStatus,
            createdAt: learnerGrowthAnalysisRuns.createdAt,
          })
          .from(learnerGrowthAnalysisRuns)
          .where(eq(learnerGrowthAnalysisRuns.sessionId, sessionContext.session.id))
          .orderBy(desc(learnerGrowthAnalysisRuns.createdAt))
          .limit(10)
      : [];
    return jsonResponse(
      {
        profile: profile ? growthProfileDto(profile) : null,
        runs: runs.map((run) => ({
          ...run,
          createdAt: run.createdAt.toISOString(),
        })),
        canAnalyze: true,
        demoBoundary:
          "当前仅验证一个匿名体验用户；公网多用户隔离与 10 万用户容量尚未验收。",
      },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

export async function POST(request: Request) {
  try {
    if (!verifySameOrigin(request)) {
      return jsonResponse({ error: "请求来源不被允许" }, { status: 403 });
    }
    await readJsonObject(request, 2_000);
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();
    const [studentProfile, roundRows] = await Promise.all([
      db.query.profiles.findFirst({
        where: eq(profiles.sessionId, sessionContext.session.id),
      }),
      db
        .select()
        .from(learningRounds)
        .where(eq(learningRounds.sessionId, sessionContext.session.id))
        .orderBy(asc(learningRounds.roundNumber))
        .limit(200),
    ]);
    const eventRows = roundRows.length
      ? await db
          .select()
          .from(learningRoundEvents)
          .where(
            inArray(
              learningRoundEvents.roundId,
              roundRows.map((round) => round.id),
            ),
          )
          .orderBy(asc(learningRoundEvents.eventOrder))
      : [];
    const eventMap = new Map<string, typeof eventRows>();
    for (const event of eventRows) {
      const current = eventMap.get(event.roundId) ?? [];
      current.push(event);
      eventMap.set(event.roundId, current);
    }
    const evidence: GrowthRoundEvidence[] = roundRows.map((round) => ({
      id: round.id,
      roundNumber: round.roundNumber,
      roundKind: round.roundKind,
      title: round.title,
      status: round.status,
      startedAt: round.startedAt.toISOString(),
      summary: safeObject(round.summaryJson),
      events: (eventMap.get(round.id) ?? []).map((event) => ({
        type: event.eventType,
        payload: safeObject(event.payloadJson),
      })),
    }));
    const result = analyzeLearnerGrowth(evidence);
    const now = new Date();
    const existing = await db.query.learnerGrowthProfiles.findFirst({
      where: eq(learnerGrowthProfiles.sessionId, sessionContext.session.id),
    });
    const growthProfileId = existing?.id ?? crypto.randomUUID();
    const runId = crypto.randomUUID();
    const latestRoundId = roundRows.at(-1)?.id ?? null;
    const inputDigest = await sha256(
      JSON.stringify(
        evidence.map((round) => ({
          id: round.id,
          status: round.status,
          summary: round.summary,
          events: round.events,
        })),
      ),
    );
    await db.batch([
      db
        .insert(learnerGrowthProfiles)
        .values({
          id: growthProfileId,
          sessionId: sessionContext.session.id,
          profileId: studentProfile?.id ?? null,
          status: "demo_candidate",
          agentVersion: learnerGrowthAgentVersion,
          analyzedRoundCount: evidence.length,
          latestRoundId,
          growthPathJson: JSON.stringify(result.growthPath),
          nextStepsJson: JSON.stringify(result.nextSteps),
          learningStyleJson: JSON.stringify(result.learningStyle),
          thresholdPolicyJson: JSON.stringify(result.thresholdPolicy),
          confidenceBps: result.confidenceBps,
          disclaimer: result.disclaimer,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: learnerGrowthProfiles.sessionId,
          set: {
            profileId: studentProfile?.id ?? null,
            status: "demo_candidate",
            agentVersion: learnerGrowthAgentVersion,
            analyzedRoundCount: evidence.length,
            latestRoundId,
            growthPathJson: JSON.stringify(result.growthPath),
            nextStepsJson: JSON.stringify(result.nextSteps),
            learningStyleJson: JSON.stringify(result.learningStyle),
            thresholdPolicyJson: JSON.stringify(result.thresholdPolicy),
            confidenceBps: result.confidenceBps,
            disclaimer: result.disclaimer,
            updatedAt: now,
          },
        }),
      db.insert(learnerGrowthAnalysisRuns).values({
        id: runId,
        sessionId: sessionContext.session.id,
        growthProfileId,
        inputThroughRoundId: latestRoundId,
        inputRoundCount: evidence.length,
        inputDigest,
        agentVersion: learnerGrowthAgentVersion,
        status: result.status,
        resultJson: JSON.stringify(result),
        humanReviewStatus: "not_requested",
        completedAt: now,
      }),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        sessionId: sessionContext.session.id,
        action: "learner_growth.analyze",
        resourceType: "learner_growth_profile",
        resourceId: growthProfileId,
        outcome: "succeeded",
        metadataJson: JSON.stringify({
          runId,
          inputRoundCount: evidence.length,
          status: result.status,
          formalMastery: false,
        }),
      }),
    ]);
    return jsonResponse(
      {
        profile: {
          id: growthProfileId,
          status: "demo_candidate",
          agentVersion: learnerGrowthAgentVersion,
          analyzedRoundCount: evidence.length,
          latestRoundId,
          growthPath: result.growthPath,
          nextSteps: result.nextSteps,
          learningStyle: result.learningStyle,
          thresholdPolicy: result.thresholdPolicy,
          confidenceBps: result.confidenceBps,
          disclaimer: result.disclaimer,
          formalMastery: false,
          updatedAt: now.toISOString(),
        },
        runId,
      },
      { cookie: sessionContext.setCookie },
    );
  } catch (error) {
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}

function growthProfileDto(profile: typeof learnerGrowthProfiles.$inferSelect) {
  return {
    id: profile.id,
    status: profile.status,
    agentVersion: profile.agentVersion,
    analyzedRoundCount: profile.analyzedRoundCount,
    latestRoundId: profile.latestRoundId,
    growthPath: safeArray(profile.growthPathJson),
    nextSteps: safeArray(profile.nextStepsJson),
    learningStyle: safeObject(profile.learningStyleJson),
    thresholdPolicy: safeObject(profile.thresholdPolicyJson),
    confidenceBps: profile.confidenceBps,
    disclaimer: profile.disclaimer,
    formalMastery: false,
    updatedAt: profile.updatedAt.toISOString(),
  };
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

function safeArray(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
