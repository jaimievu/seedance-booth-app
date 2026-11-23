import { NextRequest, NextResponse } from 'next/server';
import { getJob } from '@/lib/booth-jobs';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: { jobId: string } }) {
  const job = getJob(params.jobId);
  if (!job) return NextResponse.json({ error: 'job not found or expired' }, { status: 404 });
  return NextResponse.json({ status: job.status, videoUrl: job.videoUrl, error: job.error, progress: job.progress });
}
