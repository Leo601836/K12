export interface ZhipuImageInput {
  dataUrl: string;
}

export type ZhipuFinishReason =
  | "stop"
  | "length"
  | "tool_calls"
  | "sensitive"
  | "network_error"
  | "other";

export interface ZhipuChatResponse {
  rawText: string;
  finishReason: ZhipuFinishReason | null;
  requestId: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  outputLength: number;
}

export function zhipuSupportsThinking(model: string) {
  const version = /^glm-(\d+)(?:\.(\d+))?(?:[a-z-]|$)/i.exec(model.trim());
  if (!version) return false;
  const major = Number(version[1]);
  return major > 4 || (major === 4 && Number(version[2] ?? 0) >= 5);
}

export function buildZhipuChatBody(args: {
  model: string;
  instructions: string;
  textInput: string;
  images: ZhipuImageInput[];
  schema: unknown;
  maxOutputTokens: number;
  structuredMode: "json_object" | "prompt_only";
}) {
  if (
    args.structuredMode !== "json_object" &&
    args.structuredMode !== "prompt_only"
  ) {
    throw new TypeError("unsupported Zhipu structured output mode");
  }
  const properties = asRecord(asRecord(args.schema)?.properties);
  const outputFields = properties ? Object.keys(properties).join("、") : "Schema properties 中定义的业务字段";
  const schemaInstructions = `${args.instructions}\n\n你必须严格按下面的 JSON Schema 输出一个 JSON 对象，不要输出 Markdown、解释或其他文字：\n<JSON_SCHEMA>\n${JSON.stringify(args.schema)}\n</JSON_SCHEMA>\n以上是字段约束，不是需要复述的答案。请执行用户任务，返回满足约束的结果数据实例，顶层业务字段为：${outputFields}。禁止把整份 Schema（type、properties、required 等描述）直接当作结果返回。`;
  const content: string | Array<Record<string, unknown>> =
    args.images.length === 0
      ? args.textInput
      : [
          { type: "text", text: args.textInput },
          ...args.images.map((image) => ({
            type: "image_url",
            image_url: { url: image.dataUrl },
          })),
        ];
  const body: Record<string, unknown> = {
    model: args.model,
    messages: [
      { role: "system", content: schemaInstructions },
      { role: "user", content },
    ],
    max_tokens: args.maxOutputTokens,
    temperature: 0.1,
  };
  // The thinking parameter is documented only for GLM-4.5 and newer.
  if (zhipuSupportsThinking(args.model)) {
    body.thinking = { type: "disabled" };
  }
  if (args.structuredMode === "json_object") {
    body.response_format = { type: "json_object" };
  }
  return body;
}

/**
 * Reads the non-streaming BigModel chat-completions envelope without retaining
 * arbitrary provider metadata. Free-form finish reasons and identifiers are
 * reduced to bounded, low-cardinality values before callers persist them.
 */
export function parseZhipuChatResponse(
  value: unknown,
  responseRequestId: string | null = null,
): ZhipuChatResponse {
  const data = asRecord(value);
  const choices = Array.isArray(data?.choices) ? data.choices : [];
  const firstChoice = asRecord(choices[0]);
  const message = asRecord(firstChoice?.message);
  const rawText = zhipuMessageText(message?.content);
  const usage = asRecord(data?.usage);

  return {
    rawText,
    finishReason: safeFinishReason(firstChoice?.finish_reason),
    requestId:
      safeProviderIdentifier(data?.request_id) ??
      safeProviderIdentifier(data?.id) ??
      safeProviderIdentifier(responseRequestId),
    inputTokens: safeTokenCount(usage?.prompt_tokens),
    outputTokens: safeTokenCount(usage?.completion_tokens),
    totalTokens: safeTokenCount(usage?.total_tokens),
    outputLength: rawText.length,
  };
}

export function buildZhipuLayoutBody(args: {
  model: string;
  fileDataUrl: string;
  requestId: string;
}) {
  return {
    model: args.model,
    file: args.fileDataUrl,
    return_crop_images: false,
    need_layout_visualization: false,
    request_id: args.requestId,
  };
}

function safeFinishReason(value: unknown): ZhipuFinishReason | null {
  if (typeof value !== "string") return null;
  switch (value.trim().toLowerCase()) {
    case "stop":
      return "stop";
    case "length":
      return "length";
    case "tool_calls":
      return "tool_calls";
    case "sensitive":
      return "sensitive";
    case "network_error":
      return "network_error";
    default:
      return value.trim() ? "other" : null;
  }
}

function safeProviderIdentifier(value: unknown) {
  if (typeof value !== "string") return null;
  const candidate = value.trim();
  return /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/.test(candidate)
    ? candidate
    : null;
}

function safeTokenCount(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function zhipuMessageText(value: unknown) {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value
    .map((part) => asRecord(part))
    .filter((part): part is Record<string, unknown> => Boolean(part))
    .map((part) => (typeof part.text === "string" ? part.text : ""))
    .join("");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
