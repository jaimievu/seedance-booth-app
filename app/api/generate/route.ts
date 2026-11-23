import { NextRequest, NextResponse } from 'next/server';
import { startGeneration } from '@/lib/generation';

export const runtime = 'nodejs';

// Operator-triggered generation (also used by the Retry button). The guest-form
// auto-generate path uses startGeneration directly from /api/captures.
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'invalid JSON body' }, { status: 400 });
  }

  try {
    const { jobId } = await startGeneration({
      event: body.event,
      email: typeof body.email === 'string' ? body.email : undefined,
      customerName: typeof body.customerName === 'string' ? body.customerName : undefined,
      companyName: typeof body.companyName === 'string' ? body.companyName : undefined,
      portraitAssetId: typeof body.portraitAssetId === 'string' ? body.portraitAssetId : undefined,
      portraitUrl: typeof body.portraitUrl === 'string' ? body.portraitUrl : undefined,
      storyId: typeof body.storyId === 'string' ? body.storyId : undefined,
      prompt: typeof body.prompt === 'string' ? body.prompt : undefined,
      title: typeof body.title === 'string' ? body.title : undefined,
      sceneAssetIds: Array.isArray(body.sceneAssetIds) ? (body.sceneAssetIds as unknown[]).filter((x): x is string => typeof x === 'string') : undefined,
      resolution: typeof body.resolution === 'string' ? body.resolution : undefined,
      ratio: typeof body.ratio === 'string' ? body.ratio : undefined,
      duration: typeof body.duration === 'number' ? body.duration : undefined,
      captureId: typeof body.captureId === 'string' ? body.captureId : undefined,
    });
    return NextResponse.json({ success: true, jobId, message: 'Generating your video…' }, { status: 202 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
