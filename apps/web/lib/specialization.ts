import { RequestBodyError } from "./http";

export interface SpecializationTopicResult {
  topic: string;
  correctCount: number;
  totalCount: number;
}

export function readSpecializationTopics(value: unknown) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 8) {
    throw new RequestBodyError("专项训练需要选择 1 至 8 个主题。", 400);
  }
  const topics = value.map((item) => {
    if (typeof item !== "string") {
      throw new RequestBodyError("专项主题格式无效。", 400);
    }
    const topic = item.trim();
    if (!topic || topic.length > 80) {
      throw new RequestBodyError("专项主题不能为空且不能超过 80 个字符。", 400);
    }
    return topic;
  });
  const unique = [...new Set(topics)];
  if (unique.length !== topics.length) {
    throw new RequestBodyError("专项主题不能重复。", 400);
  }
  return unique;
}

export function readSpecializationTopicResults(
  value: unknown,
  expectedTopics: string[],
) {
  if (!Array.isArray(value) || value.length !== expectedTopics.length) {
    throw new RequestBodyError("每个专项主题都必须提交正确题数和总题数。", 400);
  }
  const expected = new Set(expectedTopics);
  const seen = new Set<string>();
  const results = value.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new RequestBodyError("专项测验结果格式无效。", 400);
    }
    const record = item as Record<string, unknown>;
    const topic = typeof record.topic === "string" ? record.topic.trim() : "";
    const correctCount = record.correctCount;
    const totalCount = record.totalCount;
    if (
      !expected.has(topic) ||
      seen.has(topic) ||
      !Number.isSafeInteger(correctCount) ||
      !Number.isSafeInteger(totalCount) ||
      (totalCount as number) < 1 ||
      (totalCount as number) > 500 ||
      (correctCount as number) < 0 ||
      (correctCount as number) > (totalCount as number)
    ) {
      throw new RequestBodyError("专项测验题数无效、遗漏或重复。", 400);
    }
    seen.add(topic);
    return {
      topic,
      correctCount: correctCount as number,
      totalCount: totalCount as number,
    };
  });
  return results;
}

export function scoreSpecializationAssessment(
  results: SpecializationTopicResult[],
  exitThresholdBps: number,
) {
  if (!Number.isSafeInteger(exitThresholdBps) || exitThresholdBps < 7_500 || exitThresholdBps > 8_800) {
    throw new RequestBodyError("专项退出门槛无效。", 500);
  }
  const correctCount = results.reduce((sum, item) => sum + item.correctCount, 0);
  const totalCount = results.reduce((sum, item) => sum + item.totalCount, 0);
  const accuracyBps = Math.round((correctCount * 10_000) / totalCount);
  // Product rule is deliberately strict: exactly 80% does not exit the loop.
  const passed = correctCount * 10_000 > totalCount * exitThresholdBps;
  return {
    correctCount,
    totalCount,
    accuracyBps,
    accuracy: accuracyBps / 100,
    passed,
    exitThresholdBps,
    exitRule: "strictly_greater_than" as const,
  };
}
