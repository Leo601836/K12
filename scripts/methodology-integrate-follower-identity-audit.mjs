import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const apply = process.argv.includes("--apply");
const sourcePaths = argumentValues("--source").map((value) => path.resolve(value));
if (sourcePaths.length === 0) {
  throw new Error("至少提供一个 --source 粉丝核验 JSONL");
}

const scopePath = path.resolve(
  argumentValue("--scopes")
    ?? path.join(workspaceRoot, "data", "methodology", "teacher-videos", "scopes.jsonl"),
);
const priorityPath = path.resolve(
  argumentValue("--priorities")
    ?? path.join(workspaceRoot, "data", "methodology", "priority", "teachers.jsonl"),
);
const identityPath = path.resolve(
  argumentValue("--identities")
    ?? path.join(workspaceRoot, "data", "methodology", "priority", "identities.jsonl"),
);
const auditPath = path.resolve(
  argumentValue("--audit-output")
    ?? path.join(
      workspaceRoot,
      "data",
      "methodology",
      "teacher-videos",
      "platform-audits",
      "2026-07-24",
      "bilibili-follower-matches.jsonl",
    ),
);
const summaryPath = path.resolve(
  argumentValue("--summary-output")
    ?? path.join(
      workspaceRoot,
      "data",
      "methodology",
      "teacher-videos",
      "platform-audits",
      "2026-07-24",
      "bilibili-follower-matches-summary.json",
    ),
);

const scopes = readJsonLines(scopePath);
const priorities = readJsonLines(priorityPath);
const identities = readJsonLines(identityPath);
const sourceRows = sourcePaths.flatMap(readJsonLines);
const priorityById = new Map(priorities.map((row) => [row.id, row]));
const scopesByName = new Map(
  scopes.flatMap((scope) => scope.supplied_names.map((name) => [name, scope])),
);
const normalizedByName = normalizeSourceRows(sourceRows);

const expectedNames = [...scopesByName.keys()];
const missingNames = expectedNames.filter((name) => !normalizedByName.has(name));
const unexpectedNames = [...normalizedByName.keys()].filter((name) => !scopesByName.has(name));
if (missingNames.length > 0 || unexpectedNames.length > 0) {
  throw new Error(
    `粉丝核验姓名覆盖不一致；missing=${JSON.stringify(missingNames)} unexpected=${JSON.stringify(unexpectedNames)}`,
  );
}

const audits = expectedNames.map((name) => {
  const source = normalizedByName.get(name);
  const scope = scopesByName.get(name);
  validateSelection(source, scope);
  return {
    audit_version: "methodology-teacher-account-follower-match-v1",
    observed_at: source.observed_at,
    platform: "bilibili",
    user_supplied_name: name,
    subjects: scope.subjects,
    acquisition_priority: "highest",
    grading_mode: "none",
    selection_policy: "highest_public_follower_count_among_subject_compatible_candidates",
    selected_account: {
      external_creator_id: source.selected.external_creator_id,
      display_name: source.selected.display_name,
      profile_url: source.selected.profile_url,
      follower_count: source.selected.follower_count,
      follower_count_status: "observed",
      public_video_count: source.selected.public_video_count,
    },
    candidate_comparisons: source.candidates,
    scope_uid_before: scope.external_creator_id,
    scope_uid_after: source.selected.external_creator_id,
    scope_changed: false,
    video_collection_action: "reuse_existing_ten_year_scope_no_duplicate_reenumeration",
    recommendation_status: "pending_review",
    follower_count_is_quality_grade: false,
    public_metadata_only: true,
  };
});

const latestIdentityByPriority = new Map();
for (const identity of identities) {
  const current = latestIdentityByPriority.get(identity.teacher_priority_event_id);
  if (!current || new Date(identity.checked_at) > new Date(current.checked_at)) {
    latestIdentityByPriority.set(identity.teacher_priority_event_id, identity);
  }
}

const identityEvents = [];
for (const audit of audits) {
  const scope = scopesByName.get(audit.user_supplied_name);
  const matchingPriorityIds = scope.teacher_priority_event_ids.filter(
    (priorityId) => priorityById.get(priorityId)?.supplied_name === audit.user_supplied_name,
  );
  if (matchingPriorityIds.length === 0) {
    throw new Error(`${audit.user_supplied_name} 的范围没有匹配原名的教师优先事件`);
  }
  for (const priorityId of matchingPriorityIds) {
    const priority = priorityById.get(priorityId);
    if (!priority) throw new Error(`范围引用未知教师优先事件：${priorityId}`);
    const previous = latestIdentityByPriority.get(priorityId);
    if (!previous || previous.decision !== "resolved") {
      throw new Error(`${priorityId} 缺少可继承的 resolved 身份事件`);
    }
    if (previous.external_creator_id !== audit.selected_account.external_creator_id) {
      throw new Error(`${priorityId} 的既有身份与粉丝核验主账号不一致`);
    }
    const eventId = `methodology-identity-${shortHash([
      priorityId,
      audit.platform,
      audit.observed_at,
      audit.selection_policy,
    ].join("\0"))}`;
    identityEvents.push({
      id: eventId,
      teacher_priority_event_id: priorityId,
      source_registry_id: "methodology-source-bilibili",
      creator_id: previous.creator_id ?? null,
      platform: "bilibili",
      external_creator_id: audit.selected_account.external_creator_id,
      resolved_display_name: audit.selected_account.display_name,
      profile_url: audit.selected_account.profile_url,
      decision: "resolved",
      confidence_bps: previous.confidence_bps,
      evidence: {
        supplied_name: priority.supplied_name,
        policy_version: "user-priority-teacher-policy-v3",
        selection_policy: audit.selection_policy,
        public_identity_basis: [
          "用户指示同名候选优先选择公开粉丝数最多的高中同学科账号。",
          "本轮先排除人物、学科、学段、原创或授权关系冲突，再在相容候选中比较同一时点公开粉丝数。",
          `选中 UID ${audit.selected_account.external_creator_id}，公开粉丝数 ${audit.selected_account.follower_count}。`,
        ],
        follower_count: audit.selected_account.follower_count,
        follower_snapshot_observed_at: audit.observed_at,
        candidate_comparisons: audit.candidate_comparisons,
        previous_identity_event_id: previous.id,
        scope_changed: false,
        public_metadata_only: true,
        follower_count_is_quality_grade: false,
        recommendation_status: "pending_review",
      },
      checked_at: audit.observed_at,
    });
  }
}

const existingIdentityIds = new Set(identities.map((row) => row.id));
const newIdentityEvents = identityEvents.filter((row) => !existingIdentityIds.has(row.id));
if (new Set(identityEvents.map((row) => row.id)).size !== identityEvents.length) {
  throw new Error("本轮身份事件 ID 重复");
}

const uniqueSelectedAccounts = new Set(
  audits.map((row) => row.selected_account.external_creator_id),
);
const incompatibleHigherFollowerCandidates = audits.flatMap((row) =>
  row.candidate_comparisons
    .filter((candidate) =>
      !candidate.subject_stage_compatible
      && candidate.follower_count !== null
      && candidate.follower_count > row.selected_account.follower_count)
    .map((candidate) => ({
      user_supplied_name: row.user_supplied_name,
      selected_uid: row.selected_account.external_creator_id,
      selected_followers: row.selected_account.follower_count,
      excluded_uid: candidate.external_creator_id,
      excluded_followers: candidate.follower_count,
      reason: candidate.reason,
    })));

const latestAuditObservation = new Date(Math.max(
  ...audits.map((row) => new Date(row.observed_at).getTime()),
)).toISOString();

const summary = {
  version: "methodology-teacher-account-follower-match-v1",
  generated_at: latestAuditObservation,
  user_supplied_names: audits.length,
  unique_selected_accounts: uniqueSelectedAccounts.size,
  subject_directives: identityEvents.length,
  candidate_accounts_compared: audits.reduce(
    (total, row) => total + row.candidate_comparisons.length,
    0,
  ),
  exact_public_follower_snapshots: audits.filter(
    (row) => row.selected_account.follower_count_status === "observed",
  ).length,
  scope_changes: audits.filter((row) => row.scope_changed).length,
  new_ten_year_account_enumerations_required: audits.filter((row) => row.scope_changed).length,
  identity_events_existing: 0,
  identity_events_to_append: identityEvents.length,
  incompatible_higher_follower_candidates: incompatibleHigherFollowerCandidates,
  selection_policy: "highest_public_follower_count_among_subject_compatible_candidates",
  quality_and_approval_boundary: {
    follower_count_is_quality_grade: false,
    acquisition_priority: "highest",
    grading_mode: "none",
    recommendation_status: "pending_review",
  },
  source_files: sourcePaths,
  exhaustive_claim: false,
};

if (apply) {
  writeNewOrIdentical(auditPath, audits.map((row) => JSON.stringify(row)).join("\n") + "\n");
  writeNewOrIdentical(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);
  if (newIdentityEvents.length > 0) {
    const prefix = readFileSync(identityPath, "utf8").endsWith("\n") ? "" : "\n";
    appendFileSync(
      identityPath,
      `${prefix}${newIdentityEvents.map((row) => JSON.stringify(row)).join("\n")}\n`,
      "utf8",
    );
  }
}

console.log(JSON.stringify({
  ...summary,
  runtime_identity_events_existing: identityEvents.length - newIdentityEvents.length,
  runtime_identity_events_to_append: newIdentityEvents.length,
  applied: apply,
  audit_output: auditPath,
  summary_output: summaryPath,
  identity_registry: identityPath,
}, null, 2));

function normalizeSourceRows(rows) {
  const result = new Map();
  const humanities = rows.filter((row) =>
    row.record_type === "account_candidate" && row.platform === "bilibili");
  const humanitiesByName = groupBy(humanities, (row) => row.supplied_name);
  for (const [name, candidates] of humanitiesByName) {
    const selected = candidates.find((candidate) => candidate.selected_as_platform_main);
    if (!selected) throw new Error(`${name} 缺少 B站 selected_as_platform_main`);
    result.set(name, {
      observed_at: selected.observed_at,
      selected: canonicalSelected({
        external_creator_id: selected.stable_id,
        display_name: selected.account_name,
        follower_count: selected.public_follower_count,
        public_video_count: selected.public_video_count_snapshot ?? null,
      }),
      candidates: candidates.map((candidate) => canonicalCandidate({
        external_creator_id: candidate.stable_id,
        display_name: candidate.account_name,
        follower_count: candidate.public_follower_count,
        observed_at: candidate.observed_at,
        compatible: candidate.selection_status === "selected"
          || candidate.selection_status === "rejected_lower_reach",
        selected: candidate.selected_as_platform_main,
        reason: candidate.selection_basis,
      })),
    });
  }

  for (const row of rows.filter((value) => value.bilibili?.selected)) {
    const selected = row.bilibili.selected;
    result.set(row.user_supplied_name, {
      observed_at: row.observed_at,
      selected: canonicalSelected({
        external_creator_id: selected.uid,
        display_name: selected.display_name,
        follower_count: selected.public_followers,
        public_video_count: selected.public_video_count ?? null,
      }),
      candidates: row.bilibili.candidates.map((candidate) => canonicalCandidate({
        external_creator_id: candidate.uid,
        display_name: candidate.display_name,
        follower_count: candidate.public_followers,
        observed_at: row.observed_at,
        compatible: candidate.compatible,
        selected: candidate.selected,
        reason: candidate.reason,
      })),
    });
  }

  for (const row of rows.filter((value) =>
    value.platform === "bilibili" && value.selected_uid)) {
    result.set(row.user_supplied_name, {
      observed_at: row.observed_at,
      selected: canonicalSelected({
        external_creator_id: row.selected_uid,
        display_name: row.selected_display_name,
        follower_count: row.followers,
        public_video_count: null,
      }),
      candidates: row.candidates.map((candidate) => canonicalCandidate({
        external_creator_id: candidate.uid,
        display_name: candidate.display_name,
        follower_count: candidate.followers,
        observed_at: row.observed_at,
        compatible: candidate.compatible,
        selected: candidate.uid === row.selected_uid,
        reason: candidate.reason,
      })),
    });
  }
  return result;
}

function canonicalSelected({
  external_creator_id,
  display_name,
  follower_count,
  public_video_count,
}) {
  return {
    external_creator_id: String(external_creator_id),
    display_name,
    profile_url: `https://space.bilibili.com/${external_creator_id}`,
    follower_count,
    public_video_count,
  };
}

function canonicalCandidate({
  external_creator_id,
  display_name,
  follower_count,
  observed_at,
  compatible,
  selected,
  reason,
}) {
  return {
    external_creator_id: String(external_creator_id),
    display_name,
    profile_url: `https://space.bilibili.com/${external_creator_id}`,
    follower_count,
    follower_count_status: Number.isSafeInteger(follower_count) ? "observed" : "unavailable",
    observed_at,
    source_surface: "agent-reach:bili-cli user search",
    subject_stage_compatible: Boolean(compatible),
    selection_outcome: selected ? "selected" : "excluded",
    reason: reason || "未提供候选选择理由。",
  };
}

function validateSelection(source, scope) {
  if (!source || !scope) throw new Error("缺少粉丝核验或账号范围");
  if (source.selected.external_creator_id !== scope.external_creator_id) {
    throw new Error(`${scope.supplied_name} 的粉丝核验要求切换账号，必须先建立新范围`);
  }
  if (!Number.isSafeInteger(source.selected.follower_count)
    || source.selected.follower_count < 0) {
    throw new Error(`${scope.supplied_name} 主账号缺少精确公开粉丝数`);
  }
  const selectedCandidates = source.candidates.filter(
    (candidate) => candidate.selection_outcome === "selected");
  if (selectedCandidates.length !== 1
    || selectedCandidates[0].external_creator_id !== source.selected.external_creator_id) {
    throw new Error(`${scope.supplied_name} 的候选比较必须且只能选中范围账号`);
  }
  const winner = selectedCandidates[0];
  if (!winner.subject_stage_compatible) {
    throw new Error(`${scope.supplied_name} 选中了学科/学段不相容账号`);
  }
  const largerCompatible = source.candidates.find((candidate) =>
    candidate.subject_stage_compatible
    && candidate.follower_count !== null
    && candidate.follower_count > winner.follower_count);
  if (largerCompatible) {
    throw new Error(`${scope.supplied_name} 未选择相容候选中粉丝数最高账号`);
  }
}

function readJsonLines(filePath) {
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    throw new Error(`缺少 JSONL：${filePath}`);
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

function writeNewOrIdentical(filePath, content) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  if (existsSync(filePath)) {
    if (readFileSync(filePath, "utf8") !== content) {
      throw new Error(`拒绝覆盖不同的既有审计文件：${filePath}`);
    }
    return;
  }
  writeFileSync(filePath, content, "utf8");
}

function groupBy(values, keyFor) {
  const grouped = new Map();
  for (const value of values) {
    const key = keyFor(value);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(value);
  }
  return grouped;
}

function shortHash(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 20);
}

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
  return value;
}

function argumentValues(name) {
  const values = [];
  for (let index = 0; index < process.argv.length; index += 1) {
    if (process.argv[index] !== name) continue;
    const value = process.argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
    values.push(value);
  }
  return values;
}
