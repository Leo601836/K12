import { getRuntimeValue } from "../runtime-env";
import { buildZhipuChatBody } from "../papers/zhipu-protocol";
import {
  buildTutorInput,
  buildTutorInstructions,
  canonicaliseTutorFeedback,
  LlmOutputError,
  tutorJsonSchema,
  validateTutorFeedback,
  type TutorContext,
  type TutorFeedback,
} from "./prompt";
import {
  fetchProvider,
  isAbortError,
  LlmServiceError,
  normaliseProviderErrorCode,
  parseProviderRetryAfterMs,
  withProviderOverloadRetry,
} from "./transport";

export {
  fetchProvider,
  LlmServiceError,
  normaliseProviderErrorCode,
  parseProviderRetryAfterMs,
  publicLlmRetryAfterSeconds,
  withProviderOverloadRetry,
} from "./transport";

interface ProviderResult {
  feedback: TutorFeedback;
  provider: string;
  model: string;
  requestId: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
}

export async function requestTutorFeedback(args: {
  message: string;
  mode: "socratic" | "explain" | "check_reasoning";
  context: TutorContext;
  approvedSourceContext?: string;
}): Promise<ProviderResult> {
  const apiKey = getRuntimeValue("LLM_API_KEY") ?? getRuntimeValue("OPENAI_API_KEY");
  if (!apiKey) {
    throw new LlmServiceError(
      "not_configured",
      "LLM 服务尚未配置，管理员需要设置服务端密钥。",
      503,
    );
  }

  const model = getRuntimeValue("LLM_MODEL")?.trim();
  if (!model) {
    throw new LlmServiceError(
      "invalid_configuration",
      "LLM 服务尚未配置可验证的模型 ID。",
      503,
    );
  }

  const baseUrl = (getRuntimeValue("LLM_BASE_URL") ?? "https://api.openai.com/v1").replace(
    /\/$/,
    "",
  );
  const mode = getRuntimeValue("LLM_API_MODE") ?? "responses";
  const provider =
    getRuntimeValue("LLM_PROVIDER_LABEL") ??
    (baseUrl.includes("api.openai.com") ? "openai" : "configured-provider");
  const instructions = buildTutorInstructions();
  const input = buildTutorInput(
    args.message,
    args.mode,
    args.context,
    args.approvedSourceContext,
  );

  const controller = new AbortController();
  const timeoutMs = boundedInteger("LLM_TIMEOUT_MS", 60_000, 5_000, 120_000);
  const deadlineAtMs = Date.now() + timeoutMs;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await withProviderOverloadRetry(
      ({ signal }) => {
        if (mode === "chat_completions") {
          return callChatCompletions({
            apiKey,
            baseUrl,
            model,
            provider,
            instructions,
            input,
            fallbackActionKind: tutorActionKind(args.mode),
            signal,
          });
        }
        if (mode !== "responses") {
          throw new LlmServiceError(
            "invalid_configuration",
            "LLM_API_MODE 配置无效。",
            503,
          );
        }
        return callResponses({
          apiKey,
          baseUrl,
          model,
          provider,
          instructions,
          input,
          fallbackActionKind: tutorActionKind(args.mode),
          signal,
        });
      },
      { signal: controller.signal, deadlineAtMs },
    );
  } catch (error) {
    if (isAbortError(error)) {
      throw new LlmServiceError("timeout", "LLM 服务响应超时，请稍后重试。", 504);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function callResponses(args: CommonArgs): Promise<ProviderResult> {
  const response = await fetchProvider(`${args.baseUrl}/responses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${args.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: args.model,
      instructions: args.instructions,
      input: args.input,
      store: false,
      max_output_tokens: 900,
      text: {
        format: {
          type: "json_schema",
          name: "zhijing_tutor_feedback",
          description: "知径数学学习教练的形成性反馈",
          strict: true,
          schema: tutorJsonSchema,
        },
      },
    }),
    signal: args.signal,
  }, "LLM 服务暂时无法连接，请检查网络后重试。");
  const data = await parseProviderResponse(response);
  const rawText =
    typeof data.output_text === "string" ? data.output_text : findOutputText(data.output);
  if (!rawText) {
    throw new LlmServiceError("invalid_output", "模型没有返回可用反馈。", 502);
  }
  const feedback = parseAndValidate(rawText, args.fallbackActionKind);
  const usage = asRecord(data.usage);
  return {
    feedback,
    provider: args.provider,
    model: typeof data.model === "string" ? data.model : args.model,
    requestId:
      typeof data.request_id === "string"
        ? data.request_id
        : typeof data.id === "string"
          ? data.id
          : null,
    inputTokens: numberOrNull(usage?.input_tokens),
    outputTokens: numberOrNull(usage?.output_tokens),
  };
}

async function callChatCompletions(args: CommonArgs): Promise<ProviderResult> {
  const body: Record<string, unknown> = isZhipuProvider(args.provider, args.baseUrl)
    ? buildZhipuChatBody({
        model: args.model,
        instructions: args.instructions,
        textInput: args.input,
        images: [],
        schema: tutorJsonSchema,
        maxOutputTokens: 900,
        structuredMode: "json_object",
      })
    : {
        model: args.model,
        messages: [
          {
            role: "system",
            content: `${args.instructions}\n\nJSON Schema:\n${JSON.stringify(tutorJsonSchema)}`,
          },
          { role: "user", content: args.input },
        ],
        max_tokens: 900,
        temperature: 0.2,
        response_format: { type: "json_object" },
      };
  const response = await fetchProvider(`${args.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${args.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: args.signal,
  }, "LLM 服务暂时无法连接，请检查网络后重试。");
  const data = await parseProviderResponse(response);
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const first = asRecord(choices[0]);
  const message = asRecord(first?.message);
  const rawText = typeof message?.content === "string" ? message.content : "";
  if (!rawText) {
    throw new LlmServiceError("invalid_output", "模型没有返回可用反馈。", 502);
  }
  const usage = asRecord(data.usage);
  return {
    feedback: parseAndValidate(rawText, args.fallbackActionKind),
    provider: args.provider,
    model: typeof data.model === "string" ? data.model : args.model,
    requestId:
      typeof data.request_id === "string"
        ? data.request_id
        : typeof data.id === "string"
          ? data.id
          : null,
    inputTokens: numberOrNull(usage?.prompt_tokens),
    outputTokens: numberOrNull(usage?.completion_tokens),
  };
}

interface CommonArgs {
  apiKey: string;
  baseUrl: string;
  model: string;
  provider: string;
  instructions: string;
  input: string;
  fallbackActionKind: TutorFeedback["nextAction"]["kind"];
  signal: AbortSignal;
}

async function parseProviderResponse(response: Response) {
  const raw = await response.text();
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      data = parsed as Record<string, unknown>;
    }
  } catch {
    // Provider body remains private; callers receive a stable public error.
  }
  if (!response.ok) {
    const error = asRecord(data.error);
    const providerCode = normaliseProviderErrorCode(error?.code, response.status);
    if (response.status === 401 || response.status === 403) {
      throw new LlmServiceError(
        "provider_authentication_failed",
        "LLM 服务认证失败，请检查本机模型密钥和模型权限。",
        503,
      );
    }
    const status = providerCode === "provider_quota_exhausted"
      ? 503
      : response.status === 429 ? 429 : response.status >= 500 ? 503 : 502;
    throw new LlmServiceError(
      providerCode,
      providerCode === "provider_quota_exhausted"
        ? "模型服务余额或资源包不足，等待冷却不会恢复，请检查服务端模型账户。"
        : providerCode === "provider_account_rate_limit"
        ? "模型账户当前调用频率达到上限，请等待冷却后重试。"
        : providerCode === "provider_overloaded"
          ? "当前模型暂时过载，请等待冷却后重试。"
          : providerCode === "provider_rate_limit"
            ? "模型接口当前触发限流，请等待冷却后重试。"
            : "LLM 服务调用失败，请稍后重试。",
      status,
      parseProviderRetryAfterMs(response.headers.get("retry-after")),
    );
  }
  return data;
}

function findOutputText(output: unknown) {
  if (!Array.isArray(output)) return "";
  for (const itemValue of output) {
    const item = asRecord(itemValue);
    if (!Array.isArray(item?.content)) continue;
    for (const partValue of item.content) {
      const part = asRecord(partValue);
      if (part?.type === "output_text" && typeof part.text === "string") {
        return part.text;
      }
    }
  }
  return "";
}

function parseAndValidate(
  raw: string,
  fallbackActionKind: TutorFeedback["nextAction"]["kind"],
) {
  try {
    const trimmed = raw.trim().replace(/^\uFEFF/, "");
    const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
    return validateTutorFeedback(
      canonicaliseTutorFeedback(
        JSON.parse((fenced?.[1] ?? trimmed).trim()),
        fallbackActionKind,
      ),
    );
  } catch (error) {
    if (error instanceof LlmServiceError) throw error;
    console.error(
      "tutor_contract_validation_failed",
      JSON.stringify({
        code: "invalid_output",
        reason:
          error instanceof LlmOutputError
            ? error.message
            : "provider_output_was_not_valid_json",
      }),
    );
    throw new LlmServiceError("invalid_output", "模型反馈格式无法验证。", 502);
  }
}

function tutorActionKind(mode: "socratic" | "explain" | "check_reasoning") {
  if (mode === "explain") return "review_concept" as const;
  if (mode === "check_reasoning") return "try_again" as const;
  return "socratic_question" as const;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function numberOrNull(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function isZhipuProvider(provider: string, baseUrl: string) {
  return (
    provider.toLocaleLowerCase().includes("zhipu") ||
    baseUrl.toLocaleLowerCase().includes("bigmodel.cn")
  );
}

function boundedInteger(name: string, fallback: number, minimum: number, maximum: number) {
  const parsed = Number.parseInt(getRuntimeValue(name) ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(minimum, Math.min(maximum, parsed));
}
