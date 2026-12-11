export function readExtractionWarnings(responseJson: string | null | undefined): string[] {
  if (!responseJson) return [];
  try {
    const value = JSON.parse(responseJson);
    if (!value || !Array.isArray(value.warnings)) return [];
    return value.warnings
      .filter((warning: unknown): warning is string => typeof warning === "string" && warning.trim().length > 0)
      .slice(0, 20)
      .map((warning: string) => warning.slice(0, 1000));
  } catch {
    return [];
  }
}
