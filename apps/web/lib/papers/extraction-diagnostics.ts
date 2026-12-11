import { LlmServiceError } from "../llm/transport";
import { safeAnalysisIdentity } from "./analysis-diagnostics";

export type PaperExtractionFailureStage =
  | "configuration"
  | "asset_preparation"
  | "pdf_text_layer"
  | "layout_ocr"
  | "structured_extract"
  | "output_validation";

export interface PaperExtractionFailureDetails {
  provider: string;
  model: string;
  stage: PaperExtractionFailureStage;
}

class PaperExtractionServiceError extends LlmServiceError {
  public readonly details: PaperExtractionFailureDetails;

  constructor(
    error: LlmServiceError,
    details: PaperExtractionFailureDetails,
  ) {
    super(error.code, error.message, error.status, error.retryAfterMs);
    this.details = details;
  }
}

export function attachPaperExtractionFailureDetails(
  error: unknown,
  details: PaperExtractionFailureDetails,
) {
  if (error instanceof PaperExtractionServiceError) return error;
  if (!(error instanceof LlmServiceError)) return error;
  return new PaperExtractionServiceError(error, {
    provider: safeAnalysisIdentity(details.provider, "unknown", 64),
    model: safeAnalysisIdentity(details.model, "unknown", 120),
    stage: details.stage,
  });
}

export function paperExtractionFailureDetails(error: unknown) {
  return error instanceof PaperExtractionServiceError ? error.details : null;
}
