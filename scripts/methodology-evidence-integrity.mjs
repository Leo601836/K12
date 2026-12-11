import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REQUIRED_INTEGRITY_FIELDS = Object.freeze([
  "observedAt",
  "sourceUrl",
  "sourceLocator",
  "rightsClass",
  "privacyClass",
  "authorizationBasis",
  "sourceTextLength",
  "sourceTextSha256",
  "summarySha256",
  "observationSha256",
]);

const SHA256_HEX = /^[a-f0-9]{64}$/;
const TIMEZONE_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

const FORBIDDEN_LINK_ONLY_FIELD_PATTERNS = Object.freeze([
  /^sourcetext$/,
  /^(?:raw|page)?html(?:content|body)?$/,
  /^(?:raw|full)(?:text|content|body)$/,
  /^(?:article|page)(?:body|fulltext|fullcontent)$/,
  /^(?:transcript|transcripts|transcripttext|asr|asrtext|ocr|ocrtext)$/,
  /^(?:subtitle|subtitles|subtitletext|caption|captions|captiontext)$/,
  /^(?:comment|comments|commenttext|commentbody|commentbodies|replies)$/,
  /^(?:danmaku|danmakutext)$/,
  /^(?:contact|contacts|contactinfo|contactdetails)$/,
  /^(?:email|emailaddress|phone|phonenumber|mobile|wechat|wechatid|qq|qqid)$/,
]);

const FORBIDDEN_LINK_ONLY_CHINESE_FIELDS = new Set([
  "原始html",
  "全文",
  "正文全文",
  "字幕",
  "逐字稿",
  "评论",
  "弹幕",
  "联系方式",
  "联系信息",
  "邮箱",
  "电话",
  "微信",
  "qq",
]);

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertValidUnicode(value, label) {
  for (let index = 0; index < value.length; index += 1) {
    const unit = value.charCodeAt(index);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) {
        throw new TypeError(`${label} contains an unpaired UTF-16 surrogate`);
      }
      index += 1;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      throw new TypeError(`${label} contains an unpaired UTF-16 surrogate`);
    }
  }
}

/**
 * Normalize evidence text before hashing.
 *
 * The operation is intentionally narrow and deterministic: remove one leading
 * UTF-8 BOM marker, convert CRLF/CR to LF, normalize Unicode to NFC, and remove
 * at most one trailing LF. Whitespace and additional trailing LFs are retained.
 */
export function normalizeEvidenceText(value, label = "evidence text") {
  if (typeof value !== "string") {
    throw new TypeError(`${label} must be a string`);
  }
  assertValidUnicode(value, label);
  let normalized = value.startsWith("\uFEFF") ? value.slice(1) : value;
  normalized = normalized.replace(/\r\n?/g, "\n").normalize("NFC");
  if (normalized.endsWith("\n")) normalized = normalized.slice(0, -1);
  return normalized;
}

export function utf8ByteLength(value) {
  if (typeof value !== "string") {
    throw new TypeError("utf8ByteLength input must be a string");
  }
  assertValidUnicode(value, "utf8ByteLength input");
  return Buffer.byteLength(value, "utf8");
}

export function sha256Hex(value) {
  const bytes = Buffer.isBuffer(value)
    ? value
    : Buffer.from(String(value), "utf8");
  return createHash("sha256").update(bytes).digest("hex");
}

function canonicalJsonInner(value, location, ancestors) {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new TypeError(`${location} contains a non-finite number`);
    }
    return JSON.stringify(value);
  }
  if (typeof value !== "object") {
    throw new TypeError(`${location} contains a non-JSON value`);
  }
  if (ancestors.has(value)) {
    throw new TypeError(`${location} contains a circular reference`);
  }
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      const items = [];
      for (let index = 0; index < value.length; index += 1) {
        if (!Object.hasOwn(value, index)) {
          throw new TypeError(`${location}[${index}] is a sparse array entry`);
        }
        items.push(canonicalJsonInner(value[index], `${location}[${index}]`, ancestors));
      }
      return `[${items.join(",")}]`;
    }
    if (!isPlainObject(value)) {
      throw new TypeError(`${location} must contain only plain JSON objects`);
    }
    return `{${Object.keys(value)
      .sort()
      .map((key) => {
        const item = canonicalJsonInner(value[key], `${location}.${key}`, ancestors);
        return `${JSON.stringify(key)}:${item}`;
      })
      .join(",")}}`;
  } finally {
    ancestors.delete(value);
  }
}

/** Stable JSON with recursively sorted object keys and no insignificant space. */
export function canonicalJson(value) {
  return canonicalJsonInner(value, "$", new Set());
}

function normalizedScalar(value, label) {
  const normalized = normalizeEvidenceText(value, label).trim();
  if (!normalized) throw new TypeError(`${label} must be a non-empty string`);
  return normalized;
}

function normalizeCanonicalStrings(value, label, ancestors = new Set()) {
  if (typeof value === "string") return normalizeEvidenceText(value, label);
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new TypeError(`${label} contains a non-finite number`);
    }
    return value;
  }
  if (typeof value !== "object") {
    throw new TypeError(`${label} contains a non-JSON value`);
  }
  if (ancestors.has(value)) {
    throw new TypeError(`${label} contains a circular reference`);
  }
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item, index) =>
        normalizeCanonicalStrings(item, `${label}[${index}]`, ancestors));
    }
    if (!isPlainObject(value)) {
      throw new TypeError(`${label} must contain only plain JSON objects`);
    }
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        normalizeCanonicalStrings(item, `${label}.${key}`, ancestors),
      ]),
    );
  } finally {
    ancestors.delete(value);
  }
}

function normalizedSourceLocator(value) {
  if (typeof value === "string") {
    const locator = normalizeEvidenceText(value, "sourceLocator").trim();
    if (!locator) throw new TypeError("sourceLocator must not be empty");
    return locator;
  }
  if (
    (!isPlainObject(value) || Object.keys(value).length === 0)
    && (!Array.isArray(value) || value.length === 0)
  ) {
    throw new TypeError("sourceLocator must be a non-empty string, object, or array");
  }
  const normalized = normalizeCanonicalStrings(value, "sourceLocator");
  canonicalJson(normalized);
  return normalized;
}

function validateObservedAt(value) {
  const observedAt = normalizedScalar(value, "observedAt");
  if (!TIMEZONE_TIMESTAMP.test(observedAt) || Number.isNaN(Date.parse(observedAt))) {
    throw new TypeError("observedAt must be an ISO-8601 timestamp with timezone");
  }
  return observedAt;
}

function validateSourceUrl(value) {
  const sourceUrl = normalizedScalar(value, "sourceUrl");
  let parsed;
  try {
    parsed = new URL(sourceUrl);
  } catch {
    throw new TypeError("sourceUrl must be an absolute HTTP(S) URL");
  }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new TypeError("sourceUrl must be an absolute HTTP(S) URL without credentials");
  }
  return sourceUrl;
}

export function observationPayload(packet, integrity) {
  return {
    authorizationBasis: normalizedScalar(
      packet.authorizationBasis,
      "authorizationBasis",
    ),
    observedAt: validateObservedAt(packet.observedAt),
    privacyClass: normalizedScalar(packet.privacyClass, "privacyClass"),
    rightsClass: normalizedScalar(packet.rightsClass, "rightsClass"),
    sourceLocator: normalizedSourceLocator(packet.sourceLocator),
    sourceTextLength: integrity.sourceTextLength,
    sourceTextSha256: integrity.sourceTextSha256,
    sourceUrl: validateSourceUrl(packet.sourceUrl),
    summarySha256: integrity.summarySha256,
  };
}

/**
 * Compute integrity fields without adding or inferring evidence content.
 * sourceTextLength is the UTF-8 byte length of normalized sourceText.
 */
export function computeEvidenceIntegrity(
  packet,
  { sourceText = packet?.sourceText } = {},
) {
  if (!isPlainObject(packet)) throw new TypeError("evidence packet must be an object");
  const normalizedSourceText = normalizeEvidenceText(
    sourceText,
    "detached sourceText",
  );
  const summary = normalizeEvidenceText(packet.summary, "summary");
  if (!normalizedSourceText) {
    throw new TypeError("detached sourceText must not be empty");
  }
  if (!summary) throw new TypeError("summary must not be empty");
  const integrity = {
    sourceTextLength: utf8ByteLength(normalizedSourceText),
    sourceTextSha256: sha256Hex(normalizedSourceText),
    summarySha256: sha256Hex(summary),
  };
  return {
    ...integrity,
    observationSha256: sha256Hex(
      canonicalJson(observationPayload(packet, integrity)),
    ),
  };
}

function computeStoredEvidenceIntegrity(packet) {
  const summary = normalizeEvidenceText(packet.summary, "summary");
  if (!summary) throw new TypeError("summary must not be empty");
  if (!Number.isInteger(packet.sourceTextLength) || packet.sourceTextLength < 0) {
    throw new TypeError("sourceTextLength must be a non-negative integer");
  }
  if (!validSha256(packet.sourceTextSha256)) {
    throw new TypeError("sourceTextSha256 must be a full lowercase SHA-256 hex digest");
  }
  const integrity = {
    sourceTextLength: packet.sourceTextLength,
    sourceTextSha256: packet.sourceTextSha256,
    summarySha256: sha256Hex(summary),
  };
  return {
    ...integrity,
    observationSha256: sha256Hex(
      canonicalJson(observationPayload(packet, integrity)),
    ),
  };
}

function normalizedFieldName(field) {
  return String(field).normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function isForbiddenLinkOnlyField(field) {
  const normalized = normalizedFieldName(field);
  return FORBIDDEN_LINK_ONLY_CHINESE_FIELDS.has(normalized)
    || FORBIDDEN_LINK_ONLY_FIELD_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function findForbiddenLinkOnlyFields(value) {
  const hits = [];
  const ancestors = new Set();
  function visit(item, location) {
    if (!item || typeof item !== "object") return;
    if (ancestors.has(item)) {
      hits.push(`${location} (circular reference)`);
      return;
    }
    ancestors.add(item);
    try {
      if (Array.isArray(item)) {
        item.forEach((child, index) => visit(child, `${location}[${index}]`));
        return;
      }
      for (const [key, child] of Object.entries(item)) {
        const childLocation = `${location}.${key}`;
        if (isForbiddenLinkOnlyField(key)) hits.push(childLocation);
        visit(child, childLocation);
      }
    } finally {
      ancestors.delete(item);
    }
  }
  visit(value, "$.");
  return hits.map((item) => item.replace("$..", "$."));
}

function hasRequiredField(packet, field) {
  return Object.hasOwn(packet, field)
    && packet[field] !== null
    && packet[field] !== undefined
    && packet[field] !== "";
}

function validSha256(value) {
  return typeof value === "string" && SHA256_HEX.test(value);
}

export function validateEvidencePacket(
  packet,
  {
    label = "evidence packet",
    detachedSourceText,
  } = {},
) {
  const errors = [];
  if (!isPlainObject(packet)) {
    return { ok: false, errors: [`${label} must be an object`], expected: null };
  }
  for (const field of REQUIRED_INTEGRITY_FIELDS) {
    if (!hasRequiredField(packet, field)) errors.push(`${label}.${field} is required`);
  }
  if (typeof packet.summary !== "string") {
    errors.push(`${label}.summary is required to verify summarySha256`);
  }

  if (packet.rightsClass === "link_only") {
    for (const location of findForbiddenLinkOnlyFields(packet)) {
      errors.push(`${label} link_only payload contains prohibited field ${location}`);
    }
  }

  if (
    hasRequiredField(packet, "sourceTextLength")
    && (!Number.isInteger(packet.sourceTextLength) || packet.sourceTextLength < 0)
  ) {
    errors.push(`${label}.sourceTextLength must be a non-negative integer`);
  }
  for (const field of ["sourceTextSha256", "summarySha256", "observationSha256"]) {
    if (hasRequiredField(packet, field) && !validSha256(packet[field])) {
      errors.push(`${label}.${field} must be a full lowercase SHA-256 hex digest`);
    }
  }

  let expected = null;
  try {
    const embeddedSourceText = packet.rightsClass === "link_only"
      ? undefined
      : packet.sourceText;
    const sourceText = detachedSourceText ?? embeddedSourceText;
    expected = sourceText === undefined
      ? computeStoredEvidenceIntegrity(packet)
      : computeEvidenceIntegrity(packet, { sourceText });
    if (packet.sourceTextLength !== expected.sourceTextLength) {
      errors.push(
        `${label}.sourceTextLength mismatch: expected ${expected.sourceTextLength}`,
      );
    }
    for (const field of ["sourceTextSha256", "summarySha256", "observationSha256"]) {
      if (packet[field] !== expected[field]) {
        errors.push(`${label}.${field} mismatch: expected ${expected[field]}`);
      }
    }
  } catch (error) {
    errors.push(`${label}: ${error.message}`);
  }
  return { ok: errors.length === 0, errors, expected };
}

function evidencePacketsFromDocument(document) {
  if (Array.isArray(document)) return document;
  if (!isPlainObject(document)) {
    throw new TypeError("JSON input must be an evidence packet, array, or packet wrapper");
  }
  if (Array.isArray(document.packets)) return document.packets;
  if (Array.isArray(document.evidencePackets)) return document.evidencePackets;
  return [document];
}

export function validateEvidenceDocument(
  document,
  { detachedSourceText } = {},
) {
  const packets = evidencePacketsFromDocument(document);
  if (packets.length === 0) {
    return {
      ok: false,
      packetCount: 0,
      validPacketCount: 0,
      results: [],
      errors: ["JSON input must contain at least one evidence packet"],
    };
  }
  if (detachedSourceText !== undefined && packets.length !== 1) {
    return {
      ok: false,
      packetCount: packets.length,
      validPacketCount: 0,
      results: [],
      errors: ["detachedSourceText can only validate a single evidence packet"],
    };
  }
  const results = packets.map((packet, index) => {
    const validation = validateEvidencePacket(packet, {
      label: `evidencePackets[${index}]`,
      detachedSourceText,
    });
    return {
      index,
      id: typeof packet?.id === "string" ? packet.id : null,
      ...validation,
    };
  });
  return {
    ok: results.every((result) => result.ok),
    packetCount: results.length,
    validPacketCount: results.filter((result) => result.ok).length,
    results,
    errors: results.flatMap((result) => result.errors),
  };
}

function parseArguments(argv) {
  const args = { input: null, detachedSource: null };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--input") args.input = argv[++index];
    else if (argument === "--detached-source") args.detachedSource = argv[++index];
    else if (!argument.startsWith("-") && args.input === null) args.input = argument;
    else throw new Error(`unknown argument: ${argument}`);
  }
  if (!args.input) throw new Error("--input <path-or-> is required");
  if (args.input === "-" && args.detachedSource === "-") {
    throw new Error("JSON input and detached source cannot both use stdin");
  }
  return args;
}

async function readUtf8(input, label) {
  const bytes = input === "-" ? await readFile(0) : await readFile(path.resolve(input));
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`${label} must be valid UTF-8`);
  }
  return text;
}

async function readUtf8Json(input) {
  let text = await readUtf8(input, "input JSON");
  if (text.startsWith("\uFEFF")) text = text.slice(1);
  return JSON.parse(text);
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArguments(argv);
  const document = await readUtf8Json(args.input);
  const detachedSourceText = args.detachedSource
    ? await readUtf8(args.detachedSource, "detached source")
    : undefined;
  const report = validateEvidenceDocument(document, { detachedSourceText });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  return report;
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  try {
    const report = await main();
    if (!report.ok) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ ok: false, error: error.message })}\n`);
    process.exitCode = 2;
  }
}
