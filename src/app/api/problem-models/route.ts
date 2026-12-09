import { NextResponse } from "next/server";
import { fetchTargetProblemModels, RESOURCE_CACHE_HEADERS } from "@/lib/kenkoooo";

// ビルド時に外部 API を叩かず、リクエスト時に取得する（取得結果は fetch のキャッシュと CDN で1時間保持）
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await fetchTargetProblemModels(), { headers: RESOURCE_CACHE_HEADERS });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "failed to fetch problem models" }, { status: 502 });
  }
}
