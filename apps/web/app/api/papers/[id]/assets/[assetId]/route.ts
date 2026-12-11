import { and, eq } from "drizzle-orm";

import { getDb } from "../../../../../../db";
import { paperAssets, paperCases } from "../../../../../../db/schema";
import { jsonResponse, publicError } from "../../../../../../lib/http";
import {
  getPaperObject,
  PaperStorageError,
} from "../../../../../../lib/papers/storage";
import { getOrCreateDemoSession } from "../../../../../../lib/session";

interface RouteContext {
  params: Promise<{ id: string; assetId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id, assetId } = await context.params;
    const sessionContext = await getOrCreateDemoSession(request);
    const db = getDb();
    const [asset] = await db
      .select({
        objectKey: paperAssets.objectKey,
        contentType: paperAssets.contentType,
        byteSize: paperAssets.byteSize,
      })
      .from(paperAssets)
      .innerJoin(paperCases, eq(paperCases.id, paperAssets.paperId))
      .where(
        and(
          eq(paperAssets.id, assetId),
          eq(paperAssets.paperId, id),
          eq(paperCases.sessionId, sessionContext.session.id),
        ),
      )
      .limit(1);
    if (!asset) {
      return jsonResponse(
        { error: "试卷文件不存在或不属于当前会话。" },
        { status: 404, cookie: sessionContext.setCookie },
      );
    }

    const object = await getPaperObject(asset.objectKey);
    if (!object) {
      return jsonResponse(
        { error: "试卷文件已经不存在，请删除记录后重新上传。" },
        { status: 410, cookie: sessionContext.setCookie },
      );
    }
    const headers = new Headers({
      "Cache-Control": "private, no-store, max-age=0",
      "Content-Length": String(asset.byteSize),
      "Content-Type": asset.contentType,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    });
    if (sessionContext.setCookie) {
      headers.append("Set-Cookie", sessionContext.setCookie);
    }
    return new Response(object.body, { status: 200, headers });
  } catch (error) {
    if (error instanceof PaperStorageError) {
      return jsonResponse(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    const failure = publicError(error);
    return jsonResponse({ error: failure.message }, { status: failure.status });
  }
}
