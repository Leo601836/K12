export interface ZhipuImageInput {
  dataUrl: string;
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
  const schemaInstructions = `${args.instructions}\n\n你必须严格按下面的 JSON Schema 输出一个 JSON 对象，不要输出 Markdown、解释或其他文字：\n${JSON.stringify(args.schema)}`;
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
    thinking: { type: "disabled" },
  };
  if (args.structuredMode === "json_object") {
    body.response_format = { type: "json_object" };
  }
  return body;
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
