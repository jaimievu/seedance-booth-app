// Seedance 2.5 generation via the ModelArk data-plane task API.
//
// Design notes (learned against this account):
//  - Platform profiles REQUIRE an endpoint id (ep-...), not a plain model name.
//  - Reference images MUST be passed as asset://<id> with role "reference_image"
//    to clear the real-face privacy filter. A signed https URL does NOT clear it.
//  - Params (resolution/ratio/duration/generate_audio) go TOP-LEVEL alongside
//    `content`, NOT nested in a parameters object.
//  - One call renders the whole 30s clip — there is no scene-stitching.
//  - Generation can intermittently fail with InvalidParameter.TaskTypeConstraint
//    or an audio-policy violation even when an identical request just succeeded,
//    so createAndWait retries transient failures.

export const API_BASE = process.env.BYTEPLUS_API_BASE_URL || 'https://ark.ap-southeast.bytepluses.com/api/v3';
export const ENDPOINT_ID = process.env.BYTEPLUS_ENDPOINT_ID || '';

export type RawStatus = 'queued' | 'generating' | 'completed' | 'failed';

export interface GenerateInput {
  prompt: string;
  assetRefs: string[]; // asset://<id> handles (portrait + scene refs), <=8
  duration?: number; // seconds; default from env
  resolution?: string; // "720p" | "1080p"
  ratio?: string; // "9:16" | "16:9" | "1:1" | "3:4"
  generateAudio?: boolean;
}

export interface TaskResult {
  taskId: string;
  status: RawStatus;
  videoUrl?: string;
  errorCode?: string;
  errorMessage?: string;
}

// Seedance's per-generation reference-image cap.
const MAX_REF_IMAGES = 8;

function apiKey(): string {
  const k = process.env.BYTEPLUS_API_KEY;
  if (!k) throw new Error('BYTEPLUS_API_KEY is not set');
  return k;
}

function normalizeStatus(raw: string): RawStatus {
  switch ((raw || '').toLowerCase()) {
    case 'queued':
    case 'pending':
      return 'queued';
    case 'running':
    case 'in_progress':
    case 'generating':
      return 'generating';
    case 'succeeded':
    case 'success':
    case 'completed':
      return 'completed';
    case 'failed':
    case 'error':
    case 'fail':
      return 'failed';
    default:
      return 'generating';
  }
}

/** Submit one generation task. Returns the task id. */
export async function createTask(input: GenerateInput): Promise<string> {
  if (!ENDPOINT_ID) throw new Error('BYTEPLUS_ENDPOINT_ID is not set (Seedance needs an ep-... id)');

  const duration = input.duration ?? Number(process.env.SEEDANCE_DURATION || 30);
  const resolution = input.resolution ?? process.env.SEEDANCE_RESOLUTION ?? '1080p';
  const ratio = input.ratio ?? process.env.SEEDANCE_RATIO ?? '9:16';
  const generateAudio =
    input.generateAudio ?? (process.env.SEEDANCE_GENERATE_AUDIO ?? 'true').toLowerCase() !== 'false';

  const refs = Array.from(new Set(input.assetRefs.filter(Boolean))).slice(0, MAX_REF_IMAGES);

  const content: Array<Record<string, unknown>> = [{ type: 'text', text: input.prompt.trim() }];
  for (const ref of refs) {
    // MUST be asset://<id> to clear the real-face filter.
    content.push({ type: 'image_url', image_url: { url: ref }, role: 'reference_image' });
  }

  const body = {
    model: ENDPOINT_ID,
    content,
    resolution,
    ratio,
    duration,
    generate_audio: generateAudio,
  };

  const res = await fetch(`${API_BASE}/contents/generations/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey()}` },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Seedance create task HTTP ${res.status}: ${text.slice(0, 400)}`);

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`Seedance create task: non-JSON response: ${text.slice(0, 300)}`);
  }
  const dataObj = (data.data as Record<string, unknown>) || data;
  const taskId = (dataObj.task_id as string) || (data.id as string) || (data.task_id as string);
  if (!taskId) throw new Error(`Seedance create task: no task_id in ${JSON.stringify(data).slice(0, 300)}`);
  return taskId;
}

/** Poll a task once. */
export async function getTask(taskId: string): Promise<TaskResult> {
  const res = await fetch(`${API_BASE}/contents/generations/tasks/${encodeURIComponent(taskId)}`, {
    headers: { Authorization: `Bearer ${apiKey()}` },
    cache: 'no-store',
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Seedance get task HTTP ${res.status}: ${text.slice(0, 300)}`);
  const data = JSON.parse(text) as Record<string, unknown>;

  const status = normalizeStatus(data.status as string);
  const content = data.content as Record<string, unknown> | undefined;
  const output = data.output as Record<string, unknown> | undefined;
  const videoUrl =
    (content?.video_url as string) || (output?.video_url as string) || (output?.url as string) || (data.video_url as string);
  const errObj = data.error as Record<string, unknown> | undefined;
  const errorCode = (errObj?.code as string) || undefined;
  const errorMessage =
    (errObj?.message as string) || (data.message as string) || (status === 'failed' ? 'generation failed' : undefined);

  return { taskId, status, videoUrl, errorCode, errorMessage };
}

// Failures worth an automatic resubmit. Audio-sensitive and copyright/content
// hits are intermittent on this model, so one more try often succeeds; task-type
// and internal/timeout are infra transients.
function isTransient(r: TaskResult): boolean {
  const blob = `${r.errorCode || ''} ${r.errorMessage || ''}`.toLowerCase();
  return (
    blob.includes('tasktypeconstraint') ||
    blob.includes('audiosensitive') ||
    blob.includes('copyright') ||
    blob.includes('sensitivecontent') ||
    blob.includes('internal') ||
    blob.includes('timeout')
  );
}

// Short, operator-facing reason for the retry notification.
function retryReason(r: TaskResult): string {
  const blob = `${r.errorCode || ''} ${r.errorMessage || ''}`.toLowerCase();
  if (blob.includes('audiosensitive')) return 'Audio flagged by content filter';
  if (blob.includes('copyright')) return 'Copyright flagged';
  if (blob.includes('sensitivecontent')) return 'Content flagged';
  if (blob.includes('tasktypeconstraint')) return 'Model parameter mismatch';
  return 'Temporary generation error';
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Create a task and poll to completion, auto-retrying transient failures.
 * Returns the completed video URL. Throws on a hard (non-transient) failure or
 * once retries are exhausted.
 */
export async function createAndWait(
  input: GenerateInput,
  opts: { pollMs?: number; timeoutMs?: number; maxRetries?: number; onProgress?: (s: string) => void; onRetry?: (reason: string, nextAttempt: number) => void } = {},
): Promise<{ videoUrl: string; taskId: string }> {
  const pollMs = opts.pollMs ?? 12_000;
  const timeoutMs = opts.timeoutMs ?? 20 * 60 * 1000;
  const maxRetries = opts.maxRetries ?? Number(process.env.SEEDANCE_MAX_RETRIES || 1);
  const log = opts.onProgress ?? (() => {});

  let lastErr = '';
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const taskId = await createTask(input);
    log(`attempt ${attempt + 1}/${maxRetries + 1}: task ${taskId} submitted`);
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      await sleep(pollMs);
      let r: TaskResult;
      try {
        r = await getTask(taskId);
      } catch (e) {
        log(`poll error (ignored): ${e instanceof Error ? e.message : String(e)}`);
        continue;
      }
      if (r.status === 'completed' && r.videoUrl) {
        log(`task ${taskId} completed`);
        return { videoUrl: r.videoUrl, taskId };
      }
      if (r.status === 'failed') {
        lastErr = `${r.errorCode || ''} ${r.errorMessage || 'failed'}`.trim();
        log(`task ${taskId} failed: ${lastErr}`);
        if (isTransient(r) && attempt < maxRetries) {
          opts.onRetry?.(retryReason(r), attempt + 2); // notify operator of the auto-retry
          break; // retry with a fresh task
        }
        throw new Error(lastErr);
      }
    }
    if (Date.now() >= deadline) {
      lastErr = 'generation timed out';
      if (attempt >= maxRetries) throw new Error(lastErr);
    }
  }
  throw new Error(lastErr || 'generation failed after retries');
}
