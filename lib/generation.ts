// Shared generation kickoff used by both the operator (/api/generate) and the
// auto-generate-on-submission path (/api/captures). Registers the portrait in
// the Asset Library if needed, resolves the story, starts the async job, and
// returns the jobId immediately. The heavy work (waiting for refs, calling
// Seedance, backup, history, email) runs in the background.
import { readFile } from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { EventName, normalizeEvent } from './event-assets';
import { createJob, resolveJob, failJob, setProgress } from './booth-jobs';
import { assetRef, createAssetFromUrl, waitForAssetReady } from './assets';
import { updateCapture } from './captures';
import { createAndWait } from './seedance';
import { backupVideoToTos } from './tos';
import { appendHistory } from './story-history';
import { deliverCompletionEmail } from './email';

const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
const STORIES_FILE = path.join(DATA_DIR, 'booth-stories.json');

interface StoredStory {
  id: string;
  title: string;
  prompt: string;
  sceneAssetIds?: string[];
  resolution?: string;
  ratio?: string;
  duration?: number;
}

async function findStory(id: string): Promise<StoredStory | null> {
  try {
    const arr = JSON.parse(await readFile(STORIES_FILE, 'utf-8')) as StoredStory[];
    return arr.find((s) => s.id === id) ?? null;
  } catch {
    return null;
  }
}

export interface StartGenerationParams {
  event?: unknown;
  email?: string;
  customerName?: string;
  companyName?: string;
  portraitAssetId?: string;
  portraitUrl?: string;
  storyId?: string;
  prompt?: string;
  title?: string;
  sceneAssetIds?: string[];
  resolution?: string;
  ratio?: string;
  duration?: number;
  captureId?: string;
}

interface RunInput {
  prompt: string;
  assetRefs: string[];
  resolution?: string;
  ratio?: string;
  duration?: number;
}
interface RunMeta {
  email: string;
  title: string;
  event: EventName;
  storyId?: string;
  customerName?: string;
  companyName?: string;
  captureId?: string;
}

async function runJob(jobId: string, input: RunInput, meta: RunMeta): Promise<void> {
  try {
    // Every reference asset (portrait + scene refs) must finish processing in the
    // Asset Library before Seedance can use it.
    const refIds = input.assetRefs.map((r) => r.replace(/^asset:\/\//, '')).filter(Boolean);
    if (refIds.length) {
      setProgress(jobId, 'preparing references…');
      for (const id of refIds) await waitForAssetReady(id, { onProgress: (s) => setProgress(jobId, s) });
    }

    const { videoUrl } = await createAndWait(
      { prompt: input.prompt, assetRefs: input.assetRefs, resolution: input.resolution, ratio: input.ratio, duration: input.duration },
      {
        onProgress: (s) => setProgress(jobId, s),
        // Auto-retry notification (audio/copyright/transient) — surface it to the
        // operator on the capture card so they see what happened.
        onRetry: (reason) => {
          const note = `⚠️ ${reason} — retrying automatically…`;
          setProgress(jobId, note);
          if (meta.captureId) void updateCapture(meta.captureId, { note }).catch(() => {});
        },
      },
    );

    let finalUrl = videoUrl;
    try {
      finalUrl = await backupVideoToTos(videoUrl);
    } catch (e) {
      console.error(`[generate:${jobId}] TOS backup failed, using signed URL:`, e instanceof Error ? e.message : e);
    }

    await appendHistory({
      id: jobId,
      ts: Date.now(),
      videoUrl: finalUrl,
      title: meta.title || undefined,
      storyId: meta.storyId,
      email: meta.email || undefined,
      customerName: meta.customerName || undefined,
      companyName: meta.companyName || undefined,
      event: meta.event,
    }).catch((err) => console.error(`[generate:${jobId}] history append failed:`, err));

    resolveJob(jobId, finalUrl);
    if (meta.captureId) void updateCapture(meta.captureId, { status: 'done', videoUrl: finalUrl, doneAt: Date.now(), note: undefined }).catch(() => {});
    void deliverCompletionEmail({ id: jobId, email: meta.email, videoUrl: finalUrl, event: meta.event });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[generate:${jobId}] failed:`, msg);
    failJob(jobId, msg);
    // Final failure after auto-retries — leave it for the operator to decide.
    if (meta.captureId) void updateCapture(meta.captureId, { status: 'error', error: msg, note: undefined }).catch(() => {});
  }
}

/**
 * Validate inputs, register the portrait if given a URL, resolve the story, and
 * start the async job. Throws on validation failure (missing portrait/story).
 */
export async function startGeneration(p: StartGenerationParams): Promise<{ jobId: string }> {
  const event = normalizeEvent(p.event);
  const email = (p.email || '').trim();
  const customerName = (p.customerName || '').trim().slice(0, 200);
  const companyName = (p.companyName || '').trim().slice(0, 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('invalid email address');

  let portraitAssetId = (p.portraitAssetId || '').trim();
  const portraitUrl = (p.portraitUrl || '').trim();
  const captureId = p.captureId;

  if (!portraitAssetId && portraitUrl) {
    if (!/^https?:\/\//.test(portraitUrl)) throw new Error('portraitUrl must be a public http(s) URL');
    portraitAssetId = await createAssetFromUrl(`portrait-${captureId || Date.now()}`, portraitUrl, 'Image');
  }
  if (!portraitAssetId) throw new Error('portraitAssetId or portraitUrl is required');

  let prompt = p.prompt || '';
  let title = (p.title || '').trim().slice(0, 120);
  let sceneAssetIds = Array.isArray(p.sceneAssetIds) ? p.sceneAssetIds.filter((x) => typeof x === 'string') : [];
  let resolution = p.resolution;
  let ratio = p.ratio;
  let duration = p.duration;

  if (p.storyId) {
    const story = await findStory(p.storyId);
    if (!story) throw new Error(`story not found: ${p.storyId}`);
    if (!prompt) prompt = story.prompt;
    if (!title) title = story.title;
    if (sceneAssetIds.length === 0) sceneAssetIds = story.sceneAssetIds ?? [];
    if (!resolution) resolution = story.resolution;
    if (!ratio) ratio = story.ratio;
    if (!duration) duration = story.duration;
  }
  if (!prompt.trim()) throw new Error('prompt is required (choose a template or pass prompt)');

  const assetRefs = [assetRef(portraitAssetId), ...sceneAssetIds.map(assetRef)];
  const jobId = randomUUID();
  createJob(jobId, { storyId: p.storyId, title, email, event, portraitAssetId, sceneAssetIds, customerName, companyName, prompt });
  if (captureId) void updateCapture(captureId, { status: 'generating', jobId, startedAt: Date.now(), note: undefined }).catch(() => {});

  console.log(`[generate:${jobId}] start event=${event} story=${p.storyId ?? '(inline)'} refs=${assetRefs.length} res=${resolution ?? '(env)'} email=${email || '(none)'} capture=${captureId ?? '(none)'}`);

  void runJob(jobId, { prompt, assetRefs, resolution, ratio, duration }, { email, title, event, storyId: p.storyId, customerName, companyName, captureId });
  return { jobId };
}
