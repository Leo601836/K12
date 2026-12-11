import { createHash, randomUUID } from "node:crypto";
import { cpus, freemem, homedir, platform, release, totalmem } from "node:os";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { DatabaseSync } from "node:sqlite";

const scriptPath = fileURLToPath(import.meta.url);
const scriptDirectory = dirname(scriptPath);
const repositoryRoot = resolve(scriptDirectory, "..");
const webRoot = resolve(repositoryRoot, "apps", "web");
const options = parseOptions(process.argv.slice(2));
const outputDirectory = resolve(repositoryRoot, options.outputDirectory);
const startedAt = new Date();
const runId = randomUUID();
const workDirectory = await mkdtemp(join(tmpdir(), "zhijing-100k-"));
const databasePath = join(workDirectory, "synthetic-capacity.sqlite");
const backupPath = join(workDirectory, "synthetic-capacity.backup.sqlite");
const restoredPath = join(workDirectory, "synthetic-capacity.restored.sqlite");
let database;

try {
  await mkdir(outputDirectory, { recursive: true });
  database = new DatabaseSync(databasePath);
  database.exec("PRAGMA foreign_keys=ON");
  database.exec("PRAGMA journal_mode=WAL");
  database.exec("PRAGMA synchronous=NORMAL");
  database.exec("PRAGMA temp_store=MEMORY");

  const migrationStarted = performance.now();
  const migrationNames = (await readdir(resolve(webRoot, "drizzle")))
    .filter((name) => /^\d{4}.*\.sql$/u.test(name))
    .sort((left, right) => left.localeCompare(right));
  const migrationEntries = [];
  for (const migrationName of migrationNames) {
    const content = await readFile(resolve(webRoot, "drizzle", migrationName), "utf8");
    migrationEntries.push({ name: migrationName, content });
    database.exec(content);
  }
  const migrationMs = roundMilliseconds(performance.now() - migrationStarted);
  const migrationSetSha256 = sha256FileSet(migrationEntries);
  const harnessSha256 = sha256Hex(await readFile(scriptPath));
  const schemaSha256 = sha256Hex(await readFile(resolve(webRoot, "db", "schema.ts")));

  const inserted = insertSyntheticSubjects(database, options.subjects, options.batchSize);
  const counts = readCapacityCounts(database);
  const identityIntegrity = verifyIdentityIntegrity(database, options.subjects);
  const queryEvidence = benchmarkOwnedQueries(database, options.subjects, options.querySamples);
  const isolationEvidence = verifyIsolation(database, options.subjects, options.isolationSamples);

  database.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  const bytesBeforeDeletion = (await stat(databasePath)).size;
  database.exec(`VACUUM INTO '${escapeSqlString(backupPath)}'`);
  await copyFile(backupPath, restoredPath);
  const recoveryEvidence = verifyRestoredSnapshot(restoredPath, options.subjects);

  const deletionEvidence = verifyRetentionAndDeletion(
    database,
    options.subjects,
    options.deletionSamples,
  );
  const foreignKeyViolations = database.prepare("PRAGMA foreign_key_check").all();
  const integrityCheck = database.prepare("PRAGMA integrity_check").get()?.integrity_check;
  database.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  const bytesAfterDeletion = (await stat(databasePath)).size;

  const finishedAt = new Date();
  const machine = machineEvidence(database);
  const baseEvidence = {
    evidenceVersion: "production-readiness-local-synthetic-v2",
    runId,
    generatedAt: finishedAt.toISOString(),
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    evidenceScope: "local_synthetic_single_process_sqlite",
    productionDeploymentStatus: "pending_external_environment_acceptance",
    reproductionCommand: "cd apps/web && npm.cmd run production:verify:100k",
    targetDistinctUsers: options.subjects,
    migrationCount: migrationNames.length,
    lastMigration: migrationNames.at(-1),
    migrationSetSha256,
    harnessSha256,
    schemaSha256,
    machine,
    disclaimer:
      "通过仅表示此机器上的合成 SQLite/D1 兼容模式验证；不代表 Cloudflare D1、真实身份供应商、真实流量、法规审核、云端 SLO 或公网生产已经验收。",
  };

  const capacityPassed =
    counts.productionSubjects === options.subjects &&
    counts.distinctProviderHashes === options.subjects &&
    counts.sessions === options.subjects &&
    counts.sessionLinks === options.subjects &&
    counts.profiles === options.subjects &&
    counts.learningRounds === options.subjects &&
    counts.growthProfiles === options.subjects &&
    identityIntegrity.passed;
  const isolationPassed =
    isolationEvidence.crossSubjectOwnedRows === 0 &&
    isolationEvidence.crossSubjectDeleteChanges === 0 &&
    isolationEvidence.immutableLinkRejected &&
    isolationEvidence.duplicateProviderHashRejected;
  const deletionPassed =
    deletionEvidence.deletedSubjects === options.deletionSamples &&
    deletionEvidence.remainingSessionScopedRows === 0 &&
    deletionEvidence.completedLifecycleEvents === options.deletionSamples &&
    deletionEvidence.tombstonedDeletedSubjects === options.deletionSamples &&
    deletionEvidence.remainingSessionTokenRateLimitRows === 0 &&
    deletionEvidence.remainingSessionIdRateLimitRows === 0 &&
    deletionEvidence.appendOnlyMutationRejected &&
    deletionEvidence.unaffectedControlSubjects === options.deletionSamples &&
    recoveryEvidence.passed;
  const loadPassed =
    capacityPassed &&
    isolationPassed &&
    deletionPassed &&
    foreignKeyViolations.length === 0 &&
    integrityCheck === "ok";

  const capacityPlan = {
    ...baseEvidence,
    status: capacityPassed ? "accepted" : "failed",
    architecture: {
      subjectBoundary: "production_subjects",
      sessionOwnership: "production_subject_sessions",
      contentOwnershipBoundary: "app_sessions.id plus indexed session_id filters",
      lifecycleAudit: "production_subject_lifecycle_events (append-only)",
      erasureEndpoint: "/api/data-rights/erase",
      externalIdentifierStorage:
        "keyed provider-scoped pseudonymous digest only; deleted subjects are replaced by unlinkable random tombstones",
      anonymousDemoCompatibility: true,
    },
    modeledRowsPerSyntheticSubject: inserted.rowsPerSubject,
    observedCounts: counts,
    localDatabaseBytesBeforeDeletion: bytesBeforeDeletion,
    localDatabaseMiBBeforeDeletion: roundNumber(bytesBeforeDeletion / 1024 / 1024, 2),
    explicitTradeoffs: [
      "会话数据继续用现有 session_id 索引，避免本轮重写所有业务表。",
      "外部账号可对应多个会话；匿名体验仍是一会话一主体。",
      "删除后保留最小化生命周期审计，不保留学习内容或外部身份明文。",
      "容量数字是单机合成证据，不外推为云端并发或成本承诺。",
    ],
    pendingProductionAcceptance: [
      "真实身份供应商回调、密钥轮换与账号合并流程",
      "Cloudflare D1 实例配额、备份保留和跨区域故障演练",
      "真实流量模型下的并发、队列、限流、成本与 SLO",
      "隐私、未成年人数据、监护人授权和删除政策的法律审核",
    ],
  };

  const isolationReport = {
    ...baseEvidence,
    status: isolationPassed ? "passed" : "failed",
    requesterModel: "authenticated subject -> owned session link -> session-scoped query",
    tests: isolationEvidence,
    queryOwnershipEvidence: queryEvidence,
    limitations: [
      "本轮验证数据库所有权约束和当前关键查询形状；未接入真实 OAuth/OIDC 提供方。",
      "应用代码仍须持续将已认证主体解析为自己的会话，不能接受客户端自报 session_id。",
    ],
  };

  const deletionReport = {
    ...baseEvidence,
    status: deletionPassed ? "passed" : "failed",
    policyUnderTest: {
      anonymousRetention: "24 hours in existing session policy",
      externalAccountRetention: "account managed; explicit erasure required",
      legalHold: "separate review state; not simulated as an automatic bypass",
      deletionSemantics:
        "delete subject-owned app_sessions and cascaded learning data; retain only minimized append-only lifecycle evidence",
    },
    tests: deletionEvidence,
    recoveryDrill: recoveryEvidence,
    backupArtifactCleanup: "temporary backup and restored copies removed in finally",
    limitations: [
      "对象存储删除仍依赖现有 deletePaperObjects 路径；本负载未生成真实 R2 对象。",
      "云端备份中的删除传播时限、法律保留和恢复审批仍待真实环境演练。",
    ],
  };

  const loadReport = {
    ...baseEvidence,
    status: loadPassed ? "passed" : "failed",
    workload: {
      distinctSyntheticSubjects: options.subjects,
      insertBatchSize: options.batchSize,
      ownedQuerySamples: options.querySamples,
      crossSubjectSamples: options.isolationSamples,
      deletionSamples: options.deletionSamples,
      rowsPerSubject: inserted.rowsPerSubject,
    },
    timingsMs: {
      migrations: migrationMs,
      inserts: inserted.elapsedMs,
      deletion: deletionEvidence.elapsedMs,
      total: roundMilliseconds(finishedAt.getTime() - startedAt.getTime()),
    },
    throughput: {
      subjectBundlesInsertedPerSecond: inserted.subjectBundlesPerSecond,
      rowsInsertedPerSecond: inserted.rowsPerSecond,
      subjectBundlesDeletedPerSecond: deletionEvidence.subjectsPerSecond,
    },
    queryLatencyMs: queryEvidence,
    countsBeforeDeletion: counts,
    localDatabaseBytesBeforeDeletion: bytesBeforeDeletion,
    localDatabaseBytesAfterDeletion: bytesAfterDeletion,
    integrity: {
      sqliteIntegrityCheck: integrityCheck,
      foreignKeyViolationCount: foreignKeyViolations.length,
      identityIntegrity,
      isolationPassed,
      deletionPassed,
      recoveryPassed: recoveryEvidence.passed,
    },
    noSloClaim:
      "本测试只有完整性通过条件，没有用本机延迟制定公网 SLO；云端并发和尾延迟仍待部署环境验收。",
  };

  await Promise.all([
    writeJson(resolve(outputDirectory, "100k-capacity-plan.json"), capacityPlan),
    writeJson(
      resolve(outputDirectory, "multi-user-isolation-acceptance.json"),
      isolationReport,
    ),
    writeJson(
      resolve(outputDirectory, "retention-deletion-acceptance.json"),
      deletionReport,
    ),
    writeJson(resolve(outputDirectory, "100k-load-test.json"), loadReport),
    writeFile(
      resolve(outputDirectory, "README.md"),
      renderMarkdown({ capacityPlan, isolationReport, deletionReport, loadReport }),
      "utf8",
    ),
  ]);

  process.stdout.write(
    `${JSON.stringify({
      status: loadReport.status,
      targetDistinctUsers: options.subjects,
      insertedSubjects: counts.productionSubjects,
      insertionSeconds: roundNumber(inserted.elapsedMs / 1000, 3),
      subjectBundlesPerSecond: inserted.subjectBundlesPerSecond,
      databaseMiB: roundNumber(bytesBeforeDeletion / 1024 / 1024, 2),
      isolationPassed,
      deletionPassed,
      recoveryPassed: recoveryEvidence.passed,
      runId,
      outputDirectory: relativeToRepository(outputDirectory),
    }, null, 2)}\n`,
  );

  if (!loadPassed) process.exitCode = 1;
} finally {
  database?.close();
  await rm(workDirectory, { recursive: true, force: true });
}

function insertSyntheticSubjects(databaseHandle, subjectCount, batchSize) {
  const statements = {
    subject: databaseHandle.prepare(`
      INSERT INTO production_subjects
        (id,identity_kind,provider_key,provider_subject_hash,status,retention_class,created_at,updated_at)
      VALUES (?,?,?,?, 'active','account_managed',?,?)
    `),
    session: databaseHandle.prepare(`
      INSERT INTO app_sessions
        (id,token_hash,status,consent_version,last_seen_at,expires_at,created_at)
      VALUES (?,?,'active','synthetic-load-v1',?,?,?)
    `),
    link: databaseHandle.prepare(`
      INSERT INTO production_subject_sessions (session_id,subject_id,linked_at)
      VALUES (?,?,?)
    `),
    profile: databaseHandle.prepare(`
      INSERT INTO profiles
        (id,session_id,experience_role,onboarding_completed,grade,track,subject,region,display_name,created_at,updated_at)
      VALUES (?,?,'student',1,'高三','gaokao','math','全国通用','合成用户',?,?)
    `),
    space: databaseHandle.prepare(`
      INSERT INTO spaces (id,owner_session_id,kind,name,status,created_at,updated_at)
      VALUES (?,?,'personal','合成个人学习空间','active',?,?)
    `),
    member: databaseHandle.prepare(`
      INSERT INTO space_members (space_id,session_id,role,status,joined_at)
      VALUES (?,?,'owner','active',?)
    `),
    round: databaseHandle.prepare(`
      INSERT INTO learning_rounds
        (id,session_id,profile_id,round_number,round_kind,grade,track,subject,region,paper_regime,grading_context_status,title,status,summary_json,started_at,completed_at,created_at,updated_at)
      VALUES (?,?,?,1,'paper_loop','高三','gaokao','math','全国通用','全国通用','general_standard_fallback','合成容量轮次','completed',?,?,?, ?,?)
    `),
    roundEvent: databaseHandle.prepare(`
      INSERT INTO learning_round_events
        (id,round_id,session_id,event_order,event_type,resource_type,resource_id,payload_json,occurred_at,created_at)
      VALUES (?,?,?,1,'round.completed','synthetic_capacity',?,'{"formalMastery":false}',?,?)
    `),
    growth: databaseHandle.prepare(`
      INSERT INTO learner_growth_profiles
        (id,session_id,profile_id,status,agent_version,analyzed_round_count,latest_round_id,growth_path_json,next_steps_json,learning_style_json,threshold_policy_json,confidence_bps,disclaimer,created_at,updated_at)
      VALUES (?,?,?,'demo_candidate','synthetic-capacity-v1',1,?,'[]','[]','{}','{"mode":"synthetic"}',0,'仅用于本机合成容量验证',?,?)
    `),
  };
  const started = performance.now();
  const baseTimestamp = Math.floor(Date.now() / 1000);

  for (let batchStart = 0; batchStart < subjectCount; batchStart += batchSize) {
    const batchEnd = Math.min(subjectCount, batchStart + batchSize);
    databaseHandle.exec("BEGIN IMMEDIATE");
    try {
      for (let index = batchStart; index < batchEnd; index += 1) {
        const suffix = String(index).padStart(6, "0");
        const subjectId = `synthetic-subject-${suffix}`;
        const sessionId = `synthetic-session-${suffix}`;
        const profileId = `synthetic-profile-${suffix}`;
        const spaceId = `synthetic-space-${suffix}`;
        const roundId = `synthetic-round-${suffix}`;
        const timestamp = baseTimestamp + (index % 3600);
        const providerHash = sha256Hex(`synthetic-provider:${index}`);
        const tokenHash = sha256Hex(`synthetic-session-token:${index}`);
        const summary = JSON.stringify({
          score: 105 + (index % 16),
          correctRate: 70 + (index % 19),
          formalMastery: false,
          synthetic: true,
        });

        statements.subject.run(
          subjectId,
          "external",
          "synthetic-provider-v1",
          providerHash,
          timestamp,
          timestamp,
        );
        statements.session.run(
          sessionId,
          tokenHash,
          timestamp,
          timestamp + 86_400,
          timestamp,
        );
        statements.link.run(sessionId, subjectId, timestamp);
        statements.profile.run(profileId, sessionId, timestamp, timestamp);
        statements.space.run(spaceId, sessionId, timestamp, timestamp);
        statements.member.run(spaceId, sessionId, timestamp);
        statements.round.run(
          roundId,
          sessionId,
          profileId,
          summary,
          timestamp,
          timestamp,
          timestamp,
          timestamp,
        );
        statements.roundEvent.run(
          `synthetic-round-event-${suffix}`,
          roundId,
          sessionId,
          roundId,
          timestamp,
          timestamp,
        );
        statements.growth.run(
          `synthetic-growth-${suffix}`,
          sessionId,
          profileId,
          roundId,
          timestamp,
          timestamp,
        );
      }
      databaseHandle.exec("COMMIT");
    } catch (error) {
      databaseHandle.exec("ROLLBACK");
      throw error;
    }
  }

  const elapsedMs = performance.now() - started;
  const rowsPerSubject = 10;
  return {
    rowsPerSubject,
    elapsedMs: roundMilliseconds(elapsedMs),
    subjectBundlesPerSecond: roundNumber((subjectCount * 1000) / elapsedMs, 2),
    rowsPerSecond: roundNumber((subjectCount * rowsPerSubject * 1000) / elapsedMs, 2),
  };
}

function readCapacityCounts(databaseHandle) {
  return {
    productionSubjects: scalar(databaseHandle, "SELECT count(*) FROM production_subjects"),
    distinctProviderHashes: scalar(
      databaseHandle,
      "SELECT count(DISTINCT provider_key || ':' || provider_subject_hash) FROM production_subjects",
    ),
    sessions: scalar(databaseHandle, "SELECT count(*) FROM app_sessions"),
    sessionLinks: scalar(databaseHandle, "SELECT count(*) FROM production_subject_sessions"),
    profiles: scalar(databaseHandle, "SELECT count(*) FROM profiles"),
    spaces: scalar(databaseHandle, "SELECT count(*) FROM spaces"),
    spaceMembers: scalar(databaseHandle, "SELECT count(*) FROM space_members"),
    learningRounds: scalar(databaseHandle, "SELECT count(*) FROM learning_rounds"),
    learningRoundEvents: scalar(databaseHandle, "SELECT count(*) FROM learning_round_events"),
    growthProfiles: scalar(databaseHandle, "SELECT count(*) FROM learner_growth_profiles"),
    lifecycleEvents: scalar(
      databaseHandle,
      "SELECT count(*) FROM production_subject_lifecycle_events",
    ),
  };
}

function verifyIdentityIntegrity(databaseHandle, target) {
  const duplicateSessionOwners = scalar(
    databaseHandle,
    `SELECT count(*) FROM (
       SELECT session_id FROM production_subject_sessions
       GROUP BY session_id HAVING count(*)<>1
     )`,
  );
  const plaintextLikeSyntheticIds = scalar(
    databaseHandle,
    `SELECT count(*) FROM production_subjects
     WHERE provider_subject_hash LIKE 'synthetic-provider:%'
        OR provider_subject_hash LIKE '%@%'
        OR length(provider_subject_hash)<>64`,
  );
  const activeWithoutSession = scalar(
    databaseHandle,
    `SELECT count(*) FROM production_subjects subject
     LEFT JOIN production_subject_sessions link ON link.subject_id=subject.id
     WHERE subject.status='active' AND link.session_id IS NULL`,
  );
  return {
    expectedSubjects: target,
    duplicateSessionOwners,
    plaintextLikeSyntheticIds,
    activeWithoutSession,
    passed:
      duplicateSessionOwners === 0 &&
      plaintextLikeSyntheticIds === 0 &&
      activeWithoutSession === 0,
  };
}

function benchmarkOwnedQueries(databaseHandle, subjectCount, requestedSamples) {
  const samples = Math.min(subjectCount, requestedSamples);
  const ownership = databaseHandle.prepare(`
    SELECT session.id, profile.region
    FROM production_subject_sessions link
    JOIN app_sessions session ON session.id=link.session_id
    JOIN profiles profile ON profile.session_id=session.id
    WHERE link.subject_id=? AND session.status='active'
  `);
  const latestRound = databaseHandle.prepare(`
    SELECT round.id, round.round_number, round.summary_json
    FROM production_subject_sessions link
    JOIN learning_rounds round ON round.session_id=link.session_id
    WHERE link.subject_id=?
    ORDER BY round.round_number DESC
    LIMIT 20
  `);
  const growth = databaseHandle.prepare(`
    SELECT profile.status, profile.threshold_policy_json
    FROM production_subject_sessions link
    JOIN learner_growth_profiles profile ON profile.session_id=link.session_id
    WHERE link.subject_id=?
  `);
  return {
    ownedSessionLookup: measureQueries(samples, subjectCount, ownership),
    latestLearningRounds: measureQueries(samples, subjectCount, latestRound),
    growthProfileLookup: measureQueries(samples, subjectCount, growth),
  };
}

function measureQueries(samples, subjectCount, statement) {
  const latencies = [];
  let returnedRows = 0;
  const started = performance.now();
  for (let sample = 0; sample < samples; sample += 1) {
    const index = (sample * 7_919) % subjectCount;
    const subjectId = `synthetic-subject-${String(index).padStart(6, "0")}`;
    const queryStarted = performance.now();
    returnedRows += statement.all(subjectId).length;
    latencies.push(performance.now() - queryStarted);
  }
  const elapsedMs = performance.now() - started;
  latencies.sort((left, right) => left - right);
  return {
    samples,
    returnedRows,
    totalMs: roundMilliseconds(elapsedMs),
    queriesPerSecond: roundNumber((samples * 1000) / elapsedMs, 2),
    p50: roundMilliseconds(percentile(latencies, 0.5)),
    p95: roundMilliseconds(percentile(latencies, 0.95)),
    max: roundMilliseconds(latencies.at(-1) ?? 0),
  };
}

function verifyIsolation(databaseHandle, subjectCount, requestedSamples) {
  const samples = Math.min(subjectCount - 1, requestedSamples);
  const owned = databaseHandle.prepare(`
    SELECT count(*) AS value FROM production_subject_sessions
    WHERE subject_id=? AND session_id=?
  `);
  const constrainedDelete = databaseHandle.prepare(`
    DELETE FROM app_sessions
    WHERE id=? AND id IN (
      SELECT session_id FROM production_subject_sessions WHERE subject_id=?
    )
  `);
  let crossSubjectOwnedRows = 0;
  let crossSubjectDeleteChanges = 0;
  for (let sample = 0; sample < samples; sample += 1) {
    const requester = sample;
    const target = sample + 1;
    const requesterSubject = `synthetic-subject-${String(requester).padStart(6, "0")}`;
    const targetSession = `synthetic-session-${String(target).padStart(6, "0")}`;
    crossSubjectOwnedRows += Number(owned.get(requesterSubject, targetSession)?.value ?? 0);
    crossSubjectDeleteChanges += Number(
      constrainedDelete.run(targetSession, requesterSubject).changes ?? 0,
    );
  }

  let immutableLinkRejected = false;
  try {
    databaseHandle.prepare(`
      UPDATE production_subject_sessions SET subject_id=? WHERE session_id=?
    `).run("synthetic-subject-000001", "synthetic-session-000000");
  } catch (error) {
    immutableLinkRejected = /ownership is immutable/u.test(String(error));
  }

  let duplicateProviderHashRejected = false;
  try {
    const existingHash = databaseHandle
      .prepare("SELECT provider_subject_hash FROM production_subjects WHERE id=?")
      .get("synthetic-subject-000000")?.provider_subject_hash;
    databaseHandle.prepare(`
      INSERT INTO production_subjects
        (id,identity_kind,provider_key,provider_subject_hash,retention_class)
      VALUES ('synthetic-duplicate','external','synthetic-provider-v1',?,'account_managed')
    `).run(existingHash);
  } catch (error) {
    duplicateProviderHashRejected = /UNIQUE constraint failed/u.test(String(error));
  }

  return {
    samples,
    crossSubjectOwnedRows,
    crossSubjectDeleteChanges,
    immutableLinkRejected,
    duplicateProviderHashRejected,
  };
}

function verifyRetentionAndDeletion(databaseHandle, subjectCount, requestedSamples) {
  const samples = Math.min(subjectCount, requestedSamples);
  const startIndex = subjectCount - samples;
  const requestedAt = Math.floor(Date.now() / 1000);
  const insertRequest = databaseHandle.prepare(`
    INSERT INTO production_subject_lifecycle_events
      (id,subject_id,event_type,actor_type,session_count,evidence_json,occurred_at)
    VALUES (?,?,'deletion_requested','subject',1,'{"requestSource":"synthetic-acceptance"}',?)
  `);
  const markRequested = databaseHandle.prepare(`
    UPDATE production_subjects
    SET status='deletion_requested',deletion_requested_at=?,updated_at=?
    WHERE id=? AND status='active'
  `);
  const addAudit = databaseHandle.prepare(`
    INSERT INTO audit_events
      (id,session_id,action,resource_type,resource_id,outcome,metadata_json,created_at)
    VALUES (?,?,'synthetic.personal.event','profile',?,'success','{"synthetic":true}',?)
  `);
  const addRateLimit = databaseHandle.prepare(`
    INSERT INTO rate_limit_buckets
      (subject_hash,action,bucket,request_count,updated_at)
    VALUES (?,'synthetic','capacity',1,?)
  `);
  const deleteAudit = databaseHandle.prepare("DELETE FROM audit_events WHERE session_id=?");
  const deleteRate = databaseHandle.prepare(
    "DELETE FROM rate_limit_buckets WHERE subject_hash=?",
  );
  const deleteSession = databaseHandle.prepare("DELETE FROM app_sessions WHERE id=?");

  const started = performance.now();
  databaseHandle.exec("BEGIN IMMEDIATE");
  try {
    for (let offset = 0; offset < samples; offset += 1) {
      const index = startIndex + offset;
      const suffix = String(index).padStart(6, "0");
      const subjectId = `synthetic-subject-${suffix}`;
      const sessionId = `synthetic-session-${suffix}`;
      const tokenHash = sha256Hex(`synthetic-session-token:${index}`);
      const tokenRateLimitSubject = `session:${tokenHash}`;
      const sessionIdRateLimitSubject = `session-id:${sha256Hex(sessionId)}`;
      addAudit.run(
        `synthetic-audit-${suffix}`,
        sessionId,
        `synthetic-profile-${suffix}`,
        requestedAt,
      );
      addRateLimit.run(tokenRateLimitSubject, requestedAt);
      addRateLimit.run(sessionIdRateLimitSubject, requestedAt);
      insertRequest.run(
        `lifecycle:requested:${subjectId}`,
        subjectId,
        requestedAt,
      );
      markRequested.run(requestedAt, requestedAt, subjectId);
      deleteAudit.run(sessionId);
      deleteRate.run(tokenRateLimitSubject);
      deleteRate.run(sessionIdRateLimitSubject);
      deleteSession.run(sessionId);
    }
    databaseHandle.exec("COMMIT");
  } catch (error) {
    databaseHandle.exec("ROLLBACK");
    throw error;
  }
  const elapsedMs = performance.now() - started;

  const deletedSubjects = scalar(
    databaseHandle,
    "SELECT count(*) FROM production_subjects WHERE status='deleted'",
  );
  const completedLifecycleEvents = scalar(
    databaseHandle,
    "SELECT count(*) FROM production_subject_lifecycle_events WHERE event_type='deletion_completed'",
  );
  const tombstonedDeletedSubjects = scalar(
    databaseHandle,
    `SELECT count(*) FROM production_subjects
     WHERE status='deleted'
       AND provider_key='deleted-tombstone-v1'
       AND length(provider_subject_hash)=64`,
  );
  const remainingSessionScopedRows = countDeletedSubjectDataRows(
    databaseHandle,
    startIndex,
    subjectCount,
  );
  const remainingRateLimitRows = countDeletedRateLimitRows(
    databaseHandle,
    startIndex,
    subjectCount,
  );
  const controlStart = Math.max(0, startIndex - samples);
  const unaffectedControlSubjects = scalar(
    databaseHandle,
    `SELECT count(*) FROM production_subjects
     WHERE status='active' AND id>=? AND id<?`,
    `synthetic-subject-${String(controlStart).padStart(6, "0")}`,
    `synthetic-subject-${String(startIndex).padStart(6, "0")}`,
  );

  let appendOnlyMutationRejected = false;
  try {
    databaseHandle.prepare(`
      DELETE FROM production_subject_lifecycle_events
      WHERE id=?
    `).run(`lifecycle:requested:synthetic-subject-${String(startIndex).padStart(6, "0")}`);
  } catch (error) {
    appendOnlyMutationRejected = /append-only/u.test(String(error));
  }

  return {
    requestedSubjects: samples,
    deletedSubjects,
    completedLifecycleEvents,
    tombstonedDeletedSubjects,
    remainingSessionScopedRows,
    remainingSessionTokenRateLimitRows:
      remainingRateLimitRows.remainingSessionTokenRateLimitRows,
    remainingSessionIdRateLimitRows:
      remainingRateLimitRows.remainingSessionIdRateLimitRows,
    unaffectedControlSubjects,
    appendOnlyMutationRejected,
    elapsedMs: roundMilliseconds(elapsedMs),
    subjectsPerSecond: roundNumber((samples * 1000) / elapsedMs, 2),
  };
}

function countDeletedRateLimitRows(databaseHandle, startIndex, subjectCount) {
  const count = databaseHandle.prepare(
    "SELECT count(*) AS value FROM rate_limit_buckets WHERE subject_hash=?",
  );
  let remainingSessionTokenRateLimitRows = 0;
  let remainingSessionIdRateLimitRows = 0;
  for (let index = startIndex; index < subjectCount; index += 1) {
    const suffix = String(index).padStart(6, "0");
    const sessionId = `synthetic-session-${suffix}`;
    const tokenHash = sha256Hex(`synthetic-session-token:${index}`);
    remainingSessionTokenRateLimitRows += Number(
      count.get(`session:${tokenHash}`)?.value ?? 0,
    );
    remainingSessionIdRateLimitRows += Number(
      count.get(`session-id:${sha256Hex(sessionId)}`)?.value ?? 0,
    );
  }
  return {
    remainingSessionTokenRateLimitRows,
    remainingSessionIdRateLimitRows,
  };
}

function countDeletedSubjectDataRows(databaseHandle, startIndex, subjectCount) {
  let remaining = 0;
  for (let index = startIndex; index < subjectCount; index += 1) {
    const suffix = String(index).padStart(6, "0");
    const sessionId = `synthetic-session-${suffix}`;
    const profileId = `synthetic-profile-${suffix}`;
    const roundId = `synthetic-round-${suffix}`;
    const spaceId = `synthetic-space-${suffix}`;
    remaining += scalar(
      databaseHandle,
      `SELECT
         (SELECT count(*) FROM app_sessions WHERE id=?)+
         (SELECT count(*) FROM production_subject_sessions WHERE session_id=?)+
         (SELECT count(*) FROM profiles WHERE id=?)+
         (SELECT count(*) FROM learning_rounds WHERE id=?)+
         (SELECT count(*) FROM learning_round_events WHERE round_id=?)+
         (SELECT count(*) FROM learner_growth_profiles WHERE session_id=?)+
         (SELECT count(*) FROM spaces WHERE id=?)+
         (SELECT count(*) FROM space_members WHERE space_id=?)+
         (SELECT count(*) FROM audit_events WHERE session_id=?)`,
      sessionId,
      sessionId,
      profileId,
      roundId,
      roundId,
      sessionId,
      spaceId,
      spaceId,
      sessionId,
    );
  }
  return remaining;
}

function verifyRestoredSnapshot(restoredDatabasePath, target) {
  const restored = new DatabaseSync(restoredDatabasePath, { readOnly: true });
  try {
    const subjectCount = scalar(restored, "SELECT count(*) FROM production_subjects");
    const roundCount = scalar(restored, "SELECT count(*) FROM learning_rounds");
    const integrity = restored.prepare("PRAGMA integrity_check").get()?.integrity_check;
    return {
      snapshotCreated: true,
      restoredCopyOpened: true,
      restoredSubjectCount: subjectCount,
      restoredLearningRoundCount: roundCount,
      sqliteIntegrityCheck: integrity,
      passed: subjectCount === target && roundCount === target && integrity === "ok",
    };
  } finally {
    restored.close();
  }
}

function machineEvidence(databaseHandle) {
  const cpuList = cpus();
  return {
    osPlatform: platform(),
    osRelease: release(),
    architecture: process.arch,
    nodeVersion: process.version,
    sqliteVersion: databaseHandle.prepare("SELECT sqlite_version() AS version").get()?.version,
    cpuModel: cpuList[0]?.model ?? "unavailable",
    logicalCpuCount: cpuList.length,
    totalMemoryBytes: totalmem(),
    freeMemoryBytesAtReport: freemem(),
    homeDirectoryRecorded: homedir() ? "present_not_disclosed" : "unavailable",
  };
}

function renderMarkdown({ capacityPlan, isolationReport, deletionReport, loadReport }) {
  const query = loadReport.queryLatencyMs;
  return `# 100k 本机合成生产准备验证\n\n` +
    `结论：${loadReport.status === "passed" ? "本机合成数据完整性验证通过" : "本机合成验证失败"}。这不是公网生产或云端 SLO 验收。\n\n` +
    `## 验证范围\n\n` +
    `- 不同合成主体：${loadReport.targetDistinctUsers.toLocaleString("zh-CN")}\n` +
    `- 身份：只保存带密钥的 provider 范围伪名摘要；删除后替换为不可关联随机墓碑，不保存姓名、手机号或外部账号明文。\n` +
    `- 每个主体：会话、个人资料、个人空间、学习轮次、轮次事件、成长档案。\n` +
    `- 删除抽样：${deletionReport.tests.requestedSubjects} 个主体。\n` +
    `- 证据范围：${loadReport.evidenceScope}。\n\n` +
    `- 同次运行 ID：${loadReport.runId}。\n` +
    `- 当前迁移摘要：${loadReport.migrationSetSha256}。\n\n` +
    `复现命令：\`${loadReport.reproductionCommand}\`\n\n` +
    `## 结果\n\n` +
    `| 检查 | 状态 | 关键证据 |\n` +
    `| --- | --- | --- |\n` +
    `| 10 万容量模型 | ${capacityPlan.status.toUpperCase()} | ${capacityPlan.observedCounts.productionSubjects.toLocaleString("zh-CN")} 个主体，${capacityPlan.localDatabaseMiBBeforeDeletion} MiB |\n` +
    `| 多用户隔离 | ${isolationReport.status.toUpperCase()} | ${isolationReport.tests.samples} 次交叉检查，越权返回 ${isolationReport.tests.crossSubjectOwnedRows} 行，越权删除 ${isolationReport.tests.crossSubjectDeleteChanges} 行 |\n` +
    `| 留存和删除 | ${deletionReport.status.toUpperCase()} | 删除 ${deletionReport.tests.deletedSubjects} 个，残留业务行 ${deletionReport.tests.remainingSessionScopedRows}，token/session-id 限流残留 ${deletionReport.tests.remainingSessionTokenRateLimitRows}/${deletionReport.tests.remainingSessionIdRateLimitRows} |\n` +
    `| 备份恢复演练 | ${deletionReport.recoveryDrill.passed ? "PASS" : "FAIL"} | 恢复副本含 ${deletionReport.recoveryDrill.restoredSubjectCount.toLocaleString("zh-CN")} 个主体，integrity=${deletionReport.recoveryDrill.sqliteIntegrityCheck} |\n` +
    `| 全量负载 | ${loadReport.status.toUpperCase()} | 插入 ${loadReport.throughput.subjectBundlesInsertedPerSecond.toLocaleString("zh-CN")} 主体包/秒，外键违规 ${loadReport.integrity.foreignKeyViolationCount} |\n\n` +
    `## 本机查询观测\n\n` +
    `| 查询 | 样本 | P50 ms | P95 ms | 最大 ms |\n` +
    `| --- | ---: | ---: | ---: | ---: |\n` +
    `| 主体到会话 | ${query.ownedSessionLookup.samples} | ${query.ownedSessionLookup.p50} | ${query.ownedSessionLookup.p95} | ${query.ownedSessionLookup.max} |\n` +
    `| 最近学习轮次 | ${query.latestLearningRounds.samples} | ${query.latestLearningRounds.p50} | ${query.latestLearningRounds.p95} | ${query.latestLearningRounds.max} |\n` +
    `| 成长档案 | ${query.growthProfileLookup.samples} | ${query.growthProfileLookup.p50} | ${query.growthProfileLookup.p95} | ${query.growthProfileLookup.max} |\n\n` +
    `## 仍需公网前完成\n\n` +
    capacityPlan.pendingProductionAcceptance.map((item) => `- ${item}`).join("\n") +
    `\n\n> ${loadReport.disclaimer}\n`;
}

function parseOptions(args) {
  const readInteger = (name, fallback) => {
    const raw = args.find((argument) => argument.startsWith(`--${name}=`))?.split("=")[1];
    const value = raw === undefined ? fallback : Number(raw);
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new Error(`--${name} must be a positive integer`);
    }
    return value;
  };
  const subjects = readInteger("subjects", 100_000);
  const outputDirectory =
    args.find((argument) => argument.startsWith("--output-dir="))?.slice(13) ??
    "reports/production-readiness";
  return {
    subjects,
    outputDirectory,
    batchSize: Math.min(subjects, readInteger("batch-size", 1_000)),
    querySamples: Math.min(subjects, readInteger("query-samples", 2_000)),
    isolationSamples: Math.min(Math.max(1, subjects - 1), readInteger("isolation-samples", 1_000)),
    deletionSamples: Math.min(subjects, readInteger("deletion-samples", 100)),
  };
}

function scalar(databaseHandle, sql, ...parameters) {
  const row = databaseHandle.prepare(sql).get(...parameters);
  return Number(row ? Object.values(row)[0] ?? 0 : 0);
}

function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

function sha256FileSet(entries) {
  const digest = createHash("sha256");
  for (const entry of entries) {
    digest.update(entry.name, "utf8");
    digest.update("\0", "utf8");
    digest.update(String(Buffer.byteLength(entry.content, "utf8")), "utf8");
    digest.update("\0", "utf8");
    digest.update(entry.content, "utf8");
    digest.update("\0", "utf8");
  }
  return digest.digest("hex");
}

function percentile(sortedValues, ratio) {
  if (sortedValues.length === 0) return 0;
  return sortedValues[Math.min(sortedValues.length - 1, Math.floor(sortedValues.length * ratio))];
}

function roundMilliseconds(value) {
  return roundNumber(value, 3);
}

function roundNumber(value, digits) {
  return Number(value.toFixed(digits));
}

function escapeSqlString(value) {
  return value.replaceAll("'", "''");
}

function relativeToRepository(value) {
  return value.slice(repositoryRoot.length + 1).replaceAll("\\", "/");
}

async function writeJson(path, value) {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}
