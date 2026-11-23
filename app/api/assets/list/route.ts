import { NextResponse } from 'next/server';
import { listAssets } from '@/lib/assets';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const assets = await listAssets();
    return NextResponse.json({ count: assets.length, assets }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
