import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import type { EventName } from './event-assets';

export type JobStatus = 'processing' | 'done' | 'error';

export interface JobMeta {
  storyId?: string;
  title?: string;
  email?: string;
  event?: EventName;
  portraitAssetId?: string;
  sceneAssetIds?: string[];
  customerName?: string;
  companyName?: string;
  prompt?: string;
}

export interface Job {
  status: JobStatus;
  videoUrl?: string;
  error?: string;
  progress?: string;
  createdAt: number;
  meta?: JobMeta;
}

const DATA_DIR = process.env.DATA_DIR ?? join(process.cwd(), 'data');
const DATA_FILE = join(DATA_DIR, 'booth-jobs.json');
const TTL_MS = 2 * 60 * 60 * 1000; // keep jobs 2h

const jobs = new Map<string, Job>();

function persist(): void {
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    const obj: Record<string, Job> = {};
    jobs.forEach((j, id) => (obj[id] = j));
    writeFileSync(DATA_FILE, JSON.stringify(obj, null, 2), 'utf-8');
  } catch (err) {
    console.error('[booth-jobs] persist failed:', err);
  }
}

function load(): void {
  try {
    const obj = JSON.parse(readFileSync(DATA_FILE, 'utf-8')) as Record<string, Job>;
    const cutoff = Date.now() - TTL_MS;
    for (const [id, j] of Object.entries(obj)) {
      if (j && j.createdAt >= cutoff) jobs.set(id, j);
    }
  } catch {
    /* first run / corrupt — start empty */
  }
}
load();

export function createJob(id: string, meta?: JobMeta): void {
  jobs.set(id, { status: 'processing', createdAt: Date.now(), meta });
  persist();
}

export function setProgress(id: string, progress: string): void {
  const j = jobs.get(id);
  if (!j) return;
  jobs.set(id, { ...j, progress });
  persist();
}

export function resolveJob(id: string, videoUrl: string): void {
  const j = jobs.get(id);
  if (!j) return;
  jobs.set(id, { ...j, status: 'done', videoUrl });
  persist();
}

export function failJob(id: string, error: string): void {
  const j = jobs.get(id);
  if (!j) return;
  jobs.set(id, { ...j, status: 'error', error });
  persist();
}

export function getJob(id: string): Job | undefined {
  return jobs.get(id);
}

export function listJobs(filter?: { status?: JobStatus; event?: EventName }): Array<{ id: string } & Job> {
  const out: Array<{ id: string } & Job> = [];
  jobs.forEach((j, id) => {
    if (filter?.status && j.status !== filter.status) return;
    if (filter?.event && j.meta?.event !== filter.event) return;
    out.push({ id, ...j });
  });
  out.sort((a, b) => b.createdAt - a.createdAt);
  return out;
}
