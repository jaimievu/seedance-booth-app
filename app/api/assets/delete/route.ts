import { NextRequest, NextResponse } from 'next/server';
import { deleteAsset } from '@/lib/assets';

export const runtime = 'nodejs';

export async function DELETE(req: NextRequest) {
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id query param required' }, { status: 400 });
  try {
    await deleteAsset(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
