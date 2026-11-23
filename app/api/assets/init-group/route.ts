import { NextResponse } from 'next/server';
import { ensureGroup } from '@/lib/assets';

export const runtime = 'nodejs';

// Health check / one-time setup: resolves (creating if needed) the booth's asset
// group and verifies the Asset Library credentials work.
export async function POST() {
  try {
    const groupId = await ensureGroup();
    return NextResponse.json({ ok: true, groupId });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
