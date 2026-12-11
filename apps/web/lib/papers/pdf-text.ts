import { extractText, getDocumentProxy } from "unpdf";

export class PdfTextError extends Error {
  public readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export const PDF_TEXT_REVIEW_WARNING =
  "本次使用 PDF 自带文字层转录，未调用文档 OCR。文字层可能缺少图形、特殊公式或手写批注，请逐页对照原文件，补齐内容后再人工确认。";

export async function readPdfTextPages(bytes: ArrayBuffer, maxCharacters: number) {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  try {
    pdf = await getDocumentProxy(new Uint8Array(bytes.slice(0)), {
      useSystemFonts: false,
      useWorkerFetch: false,
    });
    if (pdf.numPages > 60) {
      throw new PdfTextError("ocr_context_too_large", "PDF 页数超过单次解析上限，请拆分后重新上传。");
    }
    const { text } = await extractText(pdf, { mergePages: false });
    const pages = text.map((value) => value.trim());
    if (!pages.length || pages.some((value) => value.replace(/\s/g, "").length < 20)) {
      throw new PdfTextError("pdf_text_layer_unavailable", "PDF 中至少一页缺少可提取的文字层。扫描件请上传页面图片，或由管理员配置可用的文档 OCR。");
    }
    if (pages.reduce((total, value) => total + value.length, 0) > maxCharacters) {
      throw new PdfTextError("ocr_context_too_large", "PDF 文字超过单次安全上下文上限，请拆分后重新上传。");
    }
    return pages;
  } catch (error) {
    if (error instanceof PdfTextError) throw error;
    throw new PdfTextError("pdf_text_layer_unavailable", "PDF 文字层无法安全读取。请检查是否加密、损坏，或改为上传页面图片。");
  } finally {
    try { await pdf?.loadingTask.destroy(); } catch { /* Preserve the parsing result or failure. */ }
  }
}
