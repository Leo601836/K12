function requiredConfiguration(name, values) {
  const value = values.find((candidate) => candidate?.trim())?.trim();
  if (!value) throw new Error(`${name} is not configured`);
  return value;
}

function parseJsonObject(raw) {
  const trimmed = String(raw ?? "").trim().replace(/^\uFEFF/, "");
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const parsed = JSON.parse((fenced?.[1] ?? trimmed).trim());
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("methodology agent provider output must be a JSON object");
  }
  return parsed;
}

function responseOutputText(data) {
  if (typeof data.output_text === "string") return data.output_text;
  if (!Array.isArray(data.output)) return "";
  for (const item of data.output) {
    if (!Array.isArray(item?.content)) continue;
    for (const part of item.content) {
      if (part?.type === "output_text" && typeof part.text === "string") {
        return part.text;
      }
    }
  }
  return "";
}

export function methodologyAgentProviderConfig(env = process.env) {
  const apiKey = requiredConfiguration("METHODOLOGY_AGENT_API_KEY", [
    env.METHODOLOGY_AGENT_API_KEY,
    env.LLM_API_KEY,
    env.OPENAI_API_KEY,
  ]);
  const model = requiredConfiguration("METHODOLOGY_AGENT_MODEL", [
    env.METHODOLOGY_AGENT_MODEL,
    env.LLM_MODEL,
  ]);
  const baseUrl = (
    env.METHODOLOGY_AGENT_BASE_URL
    ?? env.LLM_BASE_URL
    ?? "https://api.openai.com/v1"
  ).replace(/\/$/, "");
  const mode =
    env.METHODOLOGY_AGENT_API_MODE ?? env.LLM_API_MODE ?? "responses";
  if (mode !== "responses" && mode !== "chat_completions") {
    throw new Error("METHODOLOGY_AGENT_API_MODE must be responses or chat_completions");
  }
  return {
    apiKey,
    model,
    baseUrl,
    mode,
    provider:
      env.METHODOLOGY_AGENT_PROVIDER_LABEL
      ?? env.LLM_PROVIDER_LABEL
      ?? (baseUrl.includes("api.openai.com") ? "openai" : "configured-provider"),
  };
}

export function createMethodologyAgentGenerator({
  config = methodologyAgentProviderConfig(),
  fetchImpl = fetch,
  maxOutputTokens = 6_000,
} = {}) {
  return async function generate({
    agent,
    system,
    prompt,
    input,
    schema,
    schemaVersion,
    messages,
    outputContract,
  }) {
    const instructions =
      system
      ?? messages?.find((message) => message?.role === "system")?.content
      ?? [
        "You are a methodology-analysis component for Chinese senior-high education.",
        "Return only the requested JSON object.",
        "Never infer concrete teaching steps from a title, metrics, follower count, or topic match alone.",
        "Never imitate a teacher's identity, voice, catchphrases, or distinctive wording.",
        "All outputs are candidate_academic_review_required and cannot auto-approve recommendations.",
      ].join("\n");
    const baseUserInput =
      prompt
      ?? messages?.find((message) => message?.role === "user")?.content
      ?? JSON.stringify(
        { agent, schemaVersion, input },
        null,
        2,
      );
    const userInput = outputContract
      ? [
          baseUserInput,
          "Required machine-readable output contract:",
          JSON.stringify(outputContract),
        ].join("\n")
      : baseUserInput;
    const endpoint =
      config.mode === "responses" ? "/responses" : "/chat/completions";
    const body =
      config.mode === "responses"
        ? {
            model: config.model,
            instructions,
            input: userInput,
            store: false,
            max_output_tokens: maxOutputTokens,
            ...(schema
              ? {
                  text: {
                    format: {
                      type: "json_schema",
                      name: `methodology_${agent ?? "agent"}_output`,
                      strict: true,
                      schema,
                    },
                  },
                }
              : {}),
          }
        : {
            model: config.model,
            messages: [
              { role: "system", content: instructions },
              { role: "user", content: userInput },
            ],
            temperature: 0,
            max_tokens: maxOutputTokens,
            response_format: { type: "json_object" },
          };
    const response = await fetchImpl(`${config.baseUrl}${endpoint}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const raw = await response.text();
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error(`methodology agent provider returned invalid JSON (${response.status})`);
    }
    if (!response.ok) {
      throw new Error(
        `methodology agent provider failed with ${response.status}`,
      );
    }
    const outputText =
      config.mode === "responses"
        ? responseOutputText(data)
        : data.choices?.[0]?.message?.content ?? "";
    return parseJsonObject(outputText);
  };
}
