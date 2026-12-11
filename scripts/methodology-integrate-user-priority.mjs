import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const researchDirectory = path.resolve(
  argumentValue("--research-dir")
    ?? path.join(workspaceRoot, "tmp", "methodology-research"),
);
const methodologyRoot = path.join(workspaceRoot, "data", "methodology");
const manifestDirectory = path.join(methodologyRoot, "manifests");
const priorityDirectory = path.join(methodologyRoot, "priority");
const reviewsDirectory = path.join(methodologyRoot, "reviews");
const matrixPath = path.join(methodologyRoot, "matrix", "knowledge-points.jsonl");
const teacherRegistryPath = path.join(priorityDirectory, "teachers.jsonl");
const identityOutputPath = path.join(priorityDirectory, "identities.jsonl");
const tagOutputPath = path.join(priorityDirectory, "content-tags.jsonl");
const manifestOutputPath = path.resolve(
  argumentValue("--manifest-output")
    ?? path.join(manifestDirectory, "screened-bilibili-user-priority-2026-07-23.jsonl"),
);
const auditOutputPath = path.resolve(
  argumentValue("--audit-output")
    ?? path.join(reviewsDirectory, "user-priority-screening-2026-07-23.jsonl"),
);
const quarantineOutputPath = path.resolve(
  argumentValue("--quarantine-output")
    ?? path.join(reviewsDirectory, "user-priority-discovery-quarantine-2026-07-23.jsonl"),
);
const summaryOutputPath = path.resolve(
  argumentValue("--summary-output")
    ?? path.join(workspaceRoot, "reports", "methodology-user-priority-2026-07-23.json"),
);
const asOf = parseAsOf(requiredArgument("--as-of"));
const windowStart = new Date("2023-07-22T16:00:00Z");
const teacherFiles = listFiles(researchDirectory)
  .filter((file) => /user-priority-.*-teachers\.jsonl$/i.test(file));
const contentFiles = listFiles(researchDirectory)
  .filter((file) => /user-priority-.*-content\.jsonl$/i.test(file));
const summaryFiles = listFiles(researchDirectory)
  .filter((file) => /user-priority-.*-summary\.json$/i.test(file));
const scratchQuarantineFiles = listFiles(researchDirectory)
  .filter((file) => /user-priority-.*-quarantine\.jsonl$/i.test(file));

if (teacherFiles.length === 0 || contentFiles.length === 0) {
  throw new Error("缺少 user-priority 教师或内容 scratch 文件");
}

const priorityTeachers = readJsonLines(teacherRegistryPath);
const discoveredTeachers = teacherFiles.flatMap(readJsonLines);
const rawContent = contentFiles.flatMap(readJsonLines);
const researchSummaries = summaryFiles.map(readJson);
const scratchQuarantine = scratchQuarantineFiles
  .flatMap((file) => readJsonLines(file).map((row) => ({
    ...row,
    audit_stage: row.audit_stage ?? "discovery_secondary_review",
  })));
const existingContent = listFiles(manifestDirectory)
  .filter((file) => file.endsWith(".jsonl") && path.resolve(file) !== manifestOutputPath)
  .flatMap(readJsonLines);
const topicKeys = loadTopicKeys();
const priorityBySubjectAndName = new Map(
  priorityTeachers.map((teacher) => [
    `${teacher.subject}\0${teacher.supplied_name.toLocaleLowerCase("zh-CN")}`,
    teacher,
  ]),
);
const discoveredBySourceKey = new Map(
  discoveredTeachers.map((teacher) => [teacher.teacher_registry_key, teacher]),
);
const existingById = new Map(existingContent.map((record) => [record.id, record]));
const existingByUrl = new Map(existingContent.map((record) => [canonicalizeUrl(record.canonical_url), record]));
const existingByNative = new Map(existingContent
  .filter((record) => record.native_content_id)
  .map((record) => [`${record.platform}\0${record.native_content_id}`, record]));

validateTeacherCoverage();
const identityEvents = discoveredTeachers.map(buildIdentityEvent);
const contentDecisions = [];
const formalContentByUrl = new Map();
const targetingCandidates = [];

for (const record of rawContent) {
  const reasons = strictContentReasons(record);
  const existing = findExisting(record);
  if (existing) {
    if (!existing.screening) {
      contentDecisions.push(auditRecord(record, "quarantine", [
        "existing_manifest_unscreened",
        "已有正式记录属于 legacy unscreened；用户优先级不能替代中高质筛选。",
      ], existing.id));
      continue;
    }
    if (reasons.length > 0) {
      contentDecisions.push(auditRecord(record, "quarantine", reasons, existing.id));
      continue;
    }
    contentDecisions.push(auditRecord(record, "existing_match", [], existing.id));
    targetingCandidates.push({ record, content: existing });
    continue;
  }
  if (reasons.length > 0) {
    contentDecisions.push(auditRecord(record, "quarantine", reasons));
    continue;
  }
  const canonicalUrl = canonicalizeUrl(record.canonical_url);
  const formalRecord = stripTargeting(record);
  const previous = formalContentByUrl.get(canonicalUrl);
  if (previous && stableStringify(previous) !== stableStringify(formalRecord)) {
    throw new Error(`批内相同 URL 内容冲突：${record.canonical_url}`);
  }
  formalContentByUrl.set(canonicalUrl, formalRecord);
  contentDecisions.push(auditRecord(record, "retain_new", []));
  targetingCandidates.push({ record, content: formalRecord });
}

const existingDeclarations = [
  ...discoveredTeachers.flatMap((teacher) =>
    (teacher.existing_matches ?? []).map((match) => ({
      ...match,
      supplied_teacher_names: [teacher.supplied_name],
    }))),
  ...researchSummaries.flatMap((summary) => summary.existing_matches ?? []),
];
const seenExistingDeclarations = new Set();
for (const declaration of existingDeclarations) {
  const suppliedNames = declaration.supplied_teacher_names ?? [];
  const suppliedName = suppliedNames[0];
  if (!suppliedName) continue;
  const teacher = discoveredTeachers.find((candidate) =>
    candidate.supplied_name === suppliedName);
  if (!teacher) throw new Error(`现有匹配引用未知教师：${suppliedName}`);
  const declarationKey = `${declaration.native_content_id ?? declaration.content_id}\0${suppliedName}`;
  if (seenExistingDeclarations.has(declarationKey)) continue;
  seenExistingDeclarations.add(declarationKey);
  {
    const match = declaration;
    const content = findExistingMatch(match);
    if (!content) {
      contentDecisions.push({
        supplied_name: teacher.supplied_name,
        subject: teacher.subject,
        decision: "quarantine",
        content_id: null,
        native_content_id: match.native_content_id ?? null,
        canonical_url: null,
        reasons: ["declared_existing_match_not_found"],
      });
      continue;
    }
    const alreadyTargeted = targetingCandidates.some(({ content: candidate, record }) =>
      candidate.id === content.id && suppliedNameFor(record) === teacher.supplied_name);
    if (alreadyTargeted) continue;
    if (!content.screening) {
      contentDecisions.push({
        supplied_name: teacher.supplied_name,
        subject: teacher.subject,
        decision: "quarantine",
        content_id: content.id,
        native_content_id: content.native_content_id,
        canonical_url: content.canonical_url,
        reasons: [
          "existing_manifest_unscreened",
          "已有正式记录属于 legacy unscreened；等待重新筛选。",
        ],
      });
      continue;
    }
    const synthetic = {
      ...content,
      targeting: match.targeting
        ? {
          ...match.targeting,
          supplied_teacher_name: suppliedName,
          label_evidence: match.label_evidence ?? [],
          tagged_at: normalizeEventTime(teacher.checked_at),
        }
        : targetingFromExisting(content, teacher),
    };
    contentDecisions.push({
      supplied_name: teacher.supplied_name,
      subject: teacher.subject,
      decision: "existing_match",
      content_id: content.id,
      native_content_id: content.native_content_id,
      canonical_url: content.canonical_url,
      reasons: [],
    });
    targetingCandidates.push({ record: synthetic, content });
  }
}

const tagEvents = targetingCandidates.map(({ record, content }) =>
  buildTargetingEvent(record, content));
const duplicateTagKeys = new Set();
for (const tag of tagEvents) {
  const key = `${tag.content_id}\0${tag.teacher_priority_event_id}\0${tag.tagged_at}`;
  if (duplicateTagKeys.has(key)) throw new Error(`内容目标标签重复：${key}`);
  duplicateTagKeys.add(key);
}

const formalContent = [...formalContentByUrl.values()]
  .sort((left, right) => left.id.localeCompare(right.id, "en"));
writeNewOrIdentical(manifestOutputPath, formalContent);
writeNewOrIdentical(auditOutputPath, contentDecisions);
const integrationAuditQuarantine = contentDecisions
  .filter((decision) => decision.decision === "quarantine")
  .map((row) => ({
    ...row,
    audit_stage: row.audit_stage ?? "formal_integration_gate",
  }));
const knownQuarantine = dedupeQuarantine([
  ...scratchQuarantine,
  ...integrationAuditQuarantine,
]);
writeNewOrIdentical(quarantineOutputPath, knownQuarantine);
appendJsonLines(identityOutputPath, identityEvents);
appendJsonLines(tagOutputPath, tagEvents);

const summary = {
  version: "methodology-user-priority-batch-v1",
  as_of: asOf.toISOString(),
  window_from: "2023-07-23",
  window_to: "2026-07-23",
  supplied_teacher_directives: priorityTeachers.length,
  discovered_teacher_rows: discoveredTeachers.length,
  unique_resolved_accounts: new Set(identityEvents
    .filter((event) => event.decision === "resolved")
    .map((event) => `${event.platform}\0${event.external_creator_id}`)).size,
  identity_status: countBy(identityEvents, (event) => event.decision),
  new_content_retained: formalContent.length,
  existing_content_tagged: new Set(contentDecisions
    .filter((decision) => decision.decision === "existing_match")
    .map((decision) => decision.content_id)
    .filter(Boolean)).size,
  quarantine: knownQuarantine.length,
  integration_audit_quarantine: integrationAuditQuarantine.length,
  known_quarantine_unique: knownQuarantine.length,
  content_targeting_events: tagEvents.length,
  current_content_targeting_mappings: tagEvents.length,
  targeting_event_history: readJsonLines(tagOutputPath).length,
  by_subject_new: countBy(formalContent, (record) => record.topic_refs[0].subject),
  by_teacher_new: countBy(
    contentDecisions.filter((decision) => decision.decision === "retain_new"),
    (decision) => decision.supplied_name,
  ),
  by_candidate_band_new: countBy(formalContent, (record) => record.screening.candidate_band),
  by_grade_stage: countArrayValues(tagEvents, "grade_stages"),
  by_revision_round: countArrayValues(tagEvents, "revision_rounds"),
  by_content_role: countArrayValues(tagEvents, "content_roles"),
  by_detailed_label: countArrayValues(tagEvents, "detailed_labels"),
  pending_review_new: formalContent.filter((record) =>
    record.recommendation_status === "pending_review").length,
  automatic_approval: false,
  files: {
    manifest: manifestOutputPath,
    identities: identityOutputPath,
    content_tags: tagOutputPath,
    screening_audit: auditOutputPath,
    quarantine_audit: quarantineOutputPath,
  },
};
mkdirSync(path.dirname(summaryOutputPath), { recursive: true });
writeFileSync(summaryOutputPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ ...summary, summary: summaryOutputPath }, null, 2));

function validateTeacherCoverage() {
  const discoveredKeys = new Set();
  for (const teacher of discoveredTeachers) {
    const key = `${teacher.subject}\0${teacher.supplied_name.toLocaleLowerCase("zh-CN")}`;
    if (discoveredKeys.has(key)) throw new Error(`教师消歧结果重复：${key}`);
    discoveredKeys.add(key);
    if (!priorityBySubjectAndName.has(key)) {
      throw new Error(`scratch 教师未登记在用户优先队列：${key}`);
    }
  }
  const missing = [...priorityBySubjectAndName.keys()].filter((key) => !discoveredKeys.has(key));
  if (missing.length > 0) {
    throw new Error(`指定教师尚无身份核验事件：${missing.join(", ")}`);
  }
}

function buildIdentityEvent(teacher) {
  const priority = priorityFor(teacher.subject, teacher.supplied_name);
  const rawIdentityStatus = teacher.resolution_status ?? teacher.identity_status;
  const decision = normalizeIdentityDecision(rawIdentityStatus);
  const platform = teacher.platform ?? "unknown";
  const externalCreatorId = teacher.external_id ?? teacher.external_creator_id ?? null;
  const profileUrl = teacher.profile_url ?? null;
  const resolvedDisplayName = teacher.resolved_display_name ?? null;
  const confidenceBps = teacher.identity_confidence_bps
    ?? ({ high: 9000, medium: 7000, low: 4000 }[teacher.identity_confidence] ?? 0);
  if (decision === "resolved") {
    if (platform === "unknown" || !externalCreatorId || !profileUrl || !resolvedDisplayName) {
      throw new Error(`${teacher.supplied_name} 标为 resolved 但缺少稳定公开账号字段`);
    }
  }
  const checkedAt = normalizeEventTime(teacher.checked_at);
  return {
    id: `methodology-identity-${shortHash([
      priority.id,
      platform,
      externalCreatorId ?? "none",
      decision,
      checkedAt,
    ].join("|"))}`,
    teacher_priority_event_id: priority.id,
    source_registry_id: platform === "unknown" ? null : `methodology-source-${platform}`,
    creator_id: null,
    platform,
    external_creator_id: externalCreatorId,
    resolved_display_name: resolvedDisplayName,
    profile_url: profileUrl,
    decision,
    confidence_bps: confidenceBps,
    evidence: {
      supplied_name: teacher.supplied_name,
      public_identity_basis: teacher.public_identity_basis
        ?? teacher.public_identity_evidence
        ?? [],
      evidence_urls: teacher.evidence_urls ?? [],
      alternative_accounts_excluded: teacher.alternative_accounts_excluded ?? [],
      aliases: teacher.aliases ?? [],
      source_identity_status: rawIdentityStatus,
      profile_bio: teacher.profile_bio ?? null,
      follower_count: teacher.follower_count ?? null,
      source_scratch_key: teacher.teacher_registry_key ?? null,
      public_metadata_only: true,
    },
    checked_at: checkedAt,
  };
}

function buildTargetingEvent(record, content) {
  const suppliedName = suppliedNameFor(record);
  const subject = record.topic_refs?.[0]?.subject;
  const priority = priorityFor(subject, suppliedName);
  const raw = record.targeting ?? {};
  const rawRoles = uniqueStrings(raw.content_roles ?? ["unknown"]);
  const canonicalRoles = canonicalContentRoles(rawRoles);
  const evidence = normalizeLabelEvidence(raw.label_evidence ?? []);
  if (rawRoles.length > 0) {
    evidence.push(`原始详细标签：${rawRoles.join("、")}`);
  }
  const taggedAt = normalizeEventTime(raw.tagged_at ?? record.observed_at);
  return {
    id: `methodology-target-${shortHash([
      content.id,
      priority.id,
      taggedAt,
      rawRoles.join(","),
    ].join("|"))}`,
    content_id: content.id,
    teacher_priority_event_id: priority.id,
    track: "gaokao",
    grade_stages: validateVocabularyArray(
      raw.grade_stages ?? ["unknown"],
      new Set(["g1", "g2", "g3", "all", "unknown"]),
      `${content.id}.grade_stages`,
    ),
    revision_rounds: validateVocabularyArray(
      raw.revision_rounds ?? ["unknown"],
      new Set(["daily", "first_round", "second_round", "third_round", "sprint", "unknown"]),
      `${content.id}.revision_rounds`,
    ),
    content_roles: canonicalRoles,
    detailed_labels: rawRoles,
    label_evidence: uniqueStrings(evidence).slice(0, 8),
    priority_level: "highest",
    priority_source: priority.priority_source,
    decision: "candidate",
    tagger_type: "model",
    tagged_at: taggedAt,
  };
}

function strictContentReasons(record) {
  const reasons = [];
  if (record.platform !== "bilibili") reasons.push("priority batch currently accepts bilibili only");
  if (record.source_registry_id !== "methodology-source-bilibili") {
    reasons.push("source_registry_id mismatch");
  }
  if (!record.id || !record.native_content_id || !record.canonical_url) {
    reasons.push("missing stable content identity");
  }
  const publishedAt = new Date(record.published_at);
  const observedAt = new Date(record.observed_at);
  if (!Number.isFinite(publishedAt.getTime())
    || publishedAt < windowStart
    || publishedAt > asOf) {
    reasons.push("published_at outside three-year window");
  }
  if (!Number.isFinite(observedAt.getTime()) || observedAt > asOf || observedAt < publishedAt) {
    reasons.push("observed_at invalid");
  }
  const screening = record.screening;
  if (!screening || screening.version !== "methodology-screening-v1") {
    reasons.push("missing methodology-screening-v1");
  } else {
    if (!new Set(["medium", "high"]).has(screening.candidate_band)) {
      reasons.push("candidate band is not medium/high");
    }
    if (!new Set(["explicit_steps", "explicit_framework"]).has(screening.method_specificity)) {
      reasons.push("public metadata lacks explicit steps/framework");
    }
    if (screening.metric_gate !== "passed") reasons.push("public metric gate not passed");
    const exclusions = screening.exclusion_checks ?? {};
    if (["marketing", "reupload", "title_only", "raw_comments_used"]
      .some((key) => exclusions[key] !== false)) {
      reasons.push("one or more exclusion checks did not pass");
    }
    const evidenceText = (screening.quality_evidence ?? []).join(" ").toLowerCase();
    if (!evidenceText.includes("bili video") || !evidenceText.includes("view api")) {
      reasons.push("missing bili video + public view API dual verification");
    }
  }
  if (!Array.isArray(record.methods) || record.methods.length === 0) {
    reasons.push("missing method candidate");
  } else {
    for (const [index, method] of record.methods.entries()) {
      if (!Array.isArray(method.steps) || method.steps.length < 3 || method.steps.length > 6) {
        reasons.push(`method[${index}] lacks 3-6 public-evidence steps`);
      }
    }
  }
  if (!Array.isArray(record.topic_refs) || record.topic_refs.length === 0) {
    reasons.push("missing topic mappings");
  } else {
    for (const reference of record.topic_refs) {
      const key = `${reference.subject}\0${reference.grade}\0${reference.major_title}\0${reference.leaf_title}`;
      if (!topicKeys.has(key)) reasons.push(`unknown topic mapping: ${key.replaceAll("\0", "/")}`);
    }
  }
  const metrics = record.metrics ?? {};
  const views = metrics.view_count ?? 0;
  const favorites = metrics.favorite_count ?? 0;
  const coins = metrics.coin_count ?? 0;
  const duration = record.duration_seconds ?? 0;
  const engagementGate = views > 0
    && (favorites / views >= 0.005 || coins / views >= 0.003);
  const reachGate = (views >= 30_000 && favorites >= 500)
    || (duration >= 1_800 && views >= 15_000 && favorites >= 500);
  const nicheHighEngagementGate = views >= 15_000
    && favorites >= 500
    && favorites / views >= 0.02
    && coins / views >= 0.005;
  if (!((reachGate && engagementGate) || nicheHighEngagementGate)) {
    reasons.push("does not meet screened Bilibili medium metric gate");
  }
  if (screening?.candidate_band === "high" && !(views >= 100_000 && favorites >= 1_500)) {
    reasons.push("does not meet strict high metric gate");
  }
  if (record.rights_class !== "link_only"
    || stableStringify(record.rights_permissions) !== '["link"]') {
    reasons.push("rights boundary is not link_only");
  }
  if (record.content_review_status !== "not_reviewed"
    || record.recommendation_status !== "pending_review") {
    reasons.push("unreviewed content must remain pending_review");
  }
  try {
    const suppliedName = suppliedNameFor(record);
    priorityFor(record.topic_refs?.[0]?.subject, suppliedName);
  } catch (error) {
    reasons.push(error.message);
  }
  return uniqueStrings(reasons);
}

function canonicalContentRoles(rawRoles) {
  const canonical = new Set();
  for (const rawRole of rawRoles) {
    const value = rawRole.toLowerCase();
    if (/(concept|knowledge|overview|extension|genre_|system_course|foundation_course)/.test(value)) {
      canonical.add("concept_explanation");
    }
    if (/(method|framework|strategy|learning_path|systematic_course|modeling)/.test(value)) {
      canonical.add("method_strategy");
    }
    if (/(problem|practice|worked|drill|true_question|question|cloze|seven_choice|grammar|modeling)/.test(value)) {
      canonical.add("problem_solving");
    }
    if (/(error|mistake|prevention|diagnostic)/.test(value)) {
      canonical.add("mistake_prevention");
    }
    if (/(exam|paper|scoring|time_management|sprint|trend)/.test(value)) {
      canonical.add("exam_strategy");
    }
    if (/(plan|course|learning_path|tiered|deliberate)/.test(value)) {
      canonical.add("study_planning");
    }
    if (/(review|system_course|course|overview)/.test(value)) {
      canonical.add("review_system");
    }
    if (/(writing|genre_expository|genre_narrative)/.test(value)) {
      canonical.add("writing_framework");
    }
    if (/(memory|memor|vocabulary)/.test(value)) canonical.add("memorization");
    if (/experiment/.test(value)) canonical.add("experiment");
  }
  if (canonical.size === 0) canonical.add("unknown");
  return [...canonical].sort();
}

function normalizeLabelEvidence(values) {
  return values.map((value) => {
    if (typeof value === "string") return value;
    if (!value || typeof value !== "object") return String(value);
    const label = value.label ? `${value.label}：` : "";
    const evidence = value.evidence ?? value.reason ?? stableStringify(value);
    const surface = value.surface ? `（证据面：${value.surface}）` : "";
    return `${label}${evidence}${surface}`;
  }).filter(Boolean);
}

function targetingFromExisting(content, teacher) {
  const primary = content.topic_refs.find((reference) => reference.is_primary)
    ?? content.topic_refs[0];
  const title = content.title ?? "";
  const revisionRound = /三轮/.test(title)
    ? "third_round"
    : /二轮/.test(title)
      ? "second_round"
      : /一轮/.test(title)
        ? "first_round"
        : /(冲刺|考前|最后|押题|临门)/.test(title)
          ? "sprint"
          : "unknown";
  const methodCategories = content.methods.map((method) => method.category).filter(Boolean);
  const taggedAt = new Date(new Date(teacher.checked_at).getTime() + 1_000).toISOString();
  return {
    track: "gaokao",
    grade_stages: primary?.grade ? [primary.grade] : ["unknown"],
    revision_rounds: [revisionRound],
    content_roles: methodCategories.length > 0 ? methodCategories : ["unknown"],
    supplied_teacher_name: teacher.supplied_name,
    label_evidence: [
      `正式 manifest 的创作者、公开账号和用户指定教师匹配：${teacher.resolved_display_name}`,
      `正式 manifest 质量带：${content.screening.candidate_band}`,
      `正式知识点年级标签：${primary?.grade ?? "unknown"}`,
      revisionRound === "unknown"
        ? "标题未明确复习轮次，保留 unknown"
        : `标题直接支持复习轮次：${revisionRound}`,
    ],
    tagged_at: normalizeEventTime(taggedAt),
  };
}

function dedupeQuarantine(rows) {
  const byIdentity = new Map();
  for (const row of rows) {
    const key = row.canonical_url
      ?? row.native_content_id
      ?? row.content_id
      ?? stableStringify(row);
    if (!byIdentity.has(key)) byIdentity.set(key, row);
  }
  return [...byIdentity.values()].sort((left, right) => {
    const leftKey = left.canonical_url ?? left.native_content_id ?? left.content_id ?? stableStringify(left);
    const rightKey = right.canonical_url ?? right.native_content_id ?? right.content_id ?? stableStringify(right);
    return leftKey.localeCompare(rightKey, "en");
  });
}

function suppliedNameFor(record) {
  const targeting = record.targeting ?? {};
  if (targeting.supplied_teacher_name) return targeting.supplied_teacher_name;
  const discovered = discoveredBySourceKey.get(targeting.teacher_registry_key);
  if (discovered) return discovered.supplied_name;
  const externalId = record.creator?.external_id;
  const matches = discoveredTeachers.filter((teacher) =>
    teacher.platform === record.platform
    && (teacher.external_id ?? teacher.external_creator_id) === externalId);
  if (matches.length === 1) return matches[0].supplied_name;
  throw new Error(`${record.id ?? record.canonical_url} 无法唯一确定用户指定教师`);
}

function priorityFor(subject, suppliedName) {
  const key = `${subject}\0${String(suppliedName).toLocaleLowerCase("zh-CN")}`;
  const priority = priorityBySubjectAndName.get(key);
  if (!priority) throw new Error(`找不到用户优先教师：${key.replace("\0", "/")}`);
  return priority;
}

function normalizeIdentityDecision(value) {
  const normalized = {
    resolved: "resolved",
    alias_resolved_with_indirect_public_evidence: "resolved",
    ambiguous: "ambiguous",
    no_match: "no_match",
    rejected: "rejected",
    pending: "pending",
  }[value];
  if (!normalized) throw new Error(`未知身份核验状态：${value}`);
  return normalized;
}

function findExisting(record) {
  return existingById.get(record.id)
    ?? existingByUrl.get(canonicalizeUrl(record.canonical_url))
    ?? existingByNative.get(`${record.platform}\0${record.native_content_id}`);
}

function findExistingMatch(match) {
  if (match.content_id && existingById.has(match.content_id)) {
    return existingById.get(match.content_id);
  }
  if (match.native_content_id) {
    return existingByNative.get(`bilibili\0${match.native_content_id}`) ?? null;
  }
  return null;
}

function stripTargeting(record) {
  const allowed = new Set([
    "id",
    "source_registry_id",
    "platform",
    "native_content_id",
    "content_type",
    "canonical_url",
    "title",
    "summary",
    "published_at",
    "date_precision",
    "duration_seconds",
    "creator",
    "topic_refs",
    "methods",
    "rights_class",
    "rights_permissions",
    "privacy_class",
    "access_status",
    "metadata_review_status",
    "content_review_status",
    "recommendation_status",
    "source_surface",
    "metrics",
    "observed_at",
    "screening",
  ]);
  const formal = Object.fromEntries(
    Object.entries(record).filter(([key]) => allowed.has(key)),
  );
  const exclusions = record.screening?.exclusion_checks;
  if (record.screening && exclusions) {
    const qualityEvidence = [...(record.screening.quality_evidence ?? [])];
    if (exclusions.promotional_disclosure_present === true) {
      qualityEvidence.push("公开元数据显示存在推广披露；教学内容仍为主体，未按纯营销排除。");
    }
    formal.screening = {
      ...record.screening,
      quality_evidence: qualityEvidence.slice(0, 5),
      exclusion_checks: {
        marketing: exclusions.marketing,
        reupload: exclusions.reupload,
        title_only: exclusions.title_only,
        raw_comments_used: exclusions.raw_comments_used,
      },
    };
  }
  return formal;
}

function auditRecord(record, decision, reasons, existingId = null) {
  let suppliedName = null;
  try {
    suppliedName = suppliedNameFor(record);
  } catch {
    suppliedName = record.targeting?.supplied_teacher_name ?? null;
  }
  return {
    supplied_name: suppliedName,
    subject: record.topic_refs?.[0]?.subject ?? null,
    decision,
    content_id: existingId ?? record.id ?? null,
    native_content_id: record.native_content_id ?? null,
    canonical_url: record.canonical_url ?? null,
    candidate_band: record.screening?.candidate_band ?? null,
    method_specificity: record.screening?.method_specificity ?? null,
    reasons,
  };
}

function validateVocabularyArray(values, vocabulary, label) {
  const unique = uniqueStrings(values);
  if (unique.length === 0 || unique.some((value) => !vocabulary.has(value))) {
    throw new Error(`${label} 包含无效值`);
  }
  if (unique.length > 1 && unique.includes("unknown")) {
    throw new Error(`${label} 的 unknown 不能与已知值并存`);
  }
  return unique;
}

function normalizeEventTime(value) {
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || parsed > asOf) {
    throw new Error(`事件时间无效或晚于 --as-of：${value}`);
  }
  return parsed.toISOString().replace(".000Z", "Z");
}

function loadTopicKeys() {
  const points = readJsonLines(matrixPath);
  const byId = new Map(points.map((point) => [point.id, point]));
  return new Set(points
    .filter((point) => point.topic_level === "leaf")
    .map((leaf) => {
      const parent = byId.get(leaf.parent_id);
      return `${leaf.subject}\0${leaf.grade}\0${parent.title}\0${leaf.title}`;
    }));
}

function writeNewOrIdentical(filePath, rows) {
  const text = rows.length === 0
    ? ""
    : `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`;
  mkdirSync(path.dirname(filePath), { recursive: true });
  if (existsSync(filePath)) {
    const current = readFileSync(filePath, "utf8");
    if (current !== text) throw new Error(`只追加模式禁止覆盖不同文件：${filePath}`);
    return;
  }
  writeFileSync(filePath, text, { encoding: "utf8", flag: "wx" });
}

function appendJsonLines(filePath, rows) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  if (!existsSync(filePath)) writeFileSync(filePath, "", { encoding: "utf8", flag: "wx" });
  const existing = new Map(readJsonLines(filePath).map((row) => [row.id, row]));
  const newRows = [];
  for (const row of rows) {
    const previous = existing.get(row.id);
    if (previous) {
      if (stableStringify(previous) !== stableStringify(row)) {
        throw new Error(`追加事件 ID 冲突：${row.id}`);
      }
      continue;
    }
    existing.set(row.id, row);
    newRows.push(row);
  }
  if (newRows.length > 0) {
    appendFileSync(
      filePath,
      `${newRows.map((row) => JSON.stringify(row)).join("\n")}\n`,
      "utf8",
    );
  }
}

function readJsonLines(filePath) {
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    throw new Error(`missing JSONL: ${filePath}`);
  }
  return readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`${filePath}:${index + 1} JSON 无效：${error.message}`);
      }
    });
}

function readJson(filePath) {
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    throw new Error(`missing JSON: ${filePath}`);
  }
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    throw new Error(`${filePath} JSON 无效：${error.message}`);
  }
}

function listFiles(directory) {
  if (!existsSync(directory) || !statSync(directory).isDirectory()) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const resolved = path.join(directory, entry.name);
    return entry.isDirectory() ? listFiles(resolved) : [resolved];
  }).sort();
}

function canonicalizeUrl(value) {
  const url = new URL(value);
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(?:spm_id_from|vd_source|from|share_source|share_medium|share_plat|share_session_id|timestamp|unique_k|up_id)$/i.test(key)) {
      url.searchParams.delete(key);
    }
  }
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}

function parseAsOf(value) {
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T23:59:59.999+08:00`
    : value;
  const parsed = new Date(normalized);
  if (!Number.isFinite(parsed.getTime())) throw new Error(`--as-of 无效：${value}`);
  return parsed;
}

function requiredArgument(name) {
  const value = argumentValue(name);
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
  return value;
}

function uniqueStrings(values) {
  return [...new Set(values.filter((value) =>
    typeof value === "string" && value.trim()).map((value) => value.trim()))];
}

function countBy(values, keyFor) {
  const counts = {};
  for (const value of values) {
    const key = keyFor(value) ?? "unknown";
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([left], [right]) =>
    left.localeCompare(right, "en")));
}

function countArrayValues(values, key) {
  return countBy(values.flatMap((value) => value[key] ?? []), (value) => value);
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) =>
      `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function shortHash(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}
