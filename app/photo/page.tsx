'use client';

import { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { EventHeader } from '@/components/Brand';

interface Story {
  id: string;
  title: string;
  synopsis?: string;
  themeImage?: string;
}

function GuestCapture() {
  const params = useSearchParams();
  const event = params.get('event') || 'demo-event';

  const [stories, setStories] = useState<Story[]>([]);
  const [storyId, setStoryId] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch(`/api/booth-stories?event=${event}`)
      .then((r) => r.json())
      .then((d) => setStories(Array.isArray(d) ? d : []))
      .catch(() => {});
  }, [event]);

  // Downscale the chosen photo in the browser before upload. Full-res phone
  // photos are 8–15 MB and upload slowly; a face reference only needs ~1280px,
  // which is a few hundred KB and uploads in seconds. Falls back to the original
  // if the browser can't process it (e.g. an unusual format).
  async function shrinkImage(file: File, maxDim = 1280, quality = 0.85): Promise<File> {
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = url;
      });
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', quality));
      if (!blob) return file;
      return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
    } catch {
      return file;
    }
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const small = await shrinkImage(f);
    setFile(small);
    setPreview(URL.createObjectURL(small));
  }

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const canSubmit = !!file && emailValid && consent && !!storyId && name.trim().length > 0 && status !== 'submitting';

  async function submit() {
    if (!canSubmit || !file) return;
    setStatus('submitting');
    setMessage('Uploading… this can take up to a minute.');
    try {
      // 1) upload the selfie — retry a few times, since the connection to the
      //    storage region can be slow/flaky. Each attempt has its own timeout.
      let upData: { url?: string; key?: string; error?: string } | null = null;
      const MAX = 3;
      for (let attempt = 1; attempt <= MAX; attempt++) {
        try {
          const form = new FormData();
          form.append('file', file);
          form.append('event', event);
          const controller = new AbortController();
          const t = setTimeout(() => controller.abort(), 120_000);
          const up = await fetch('/api/photo/upload', { method: 'POST', body: form, signal: controller.signal });
          clearTimeout(t);
          upData = await up.json();
          if (!up.ok) throw new Error(upData?.error || 'upload failed');
          break; // success
        } catch (e) {
          if (attempt === MAX) throw e;
          setMessage(`Upload is slow — retrying (${attempt + 1}/${MAX})…`);
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
      if (!upData?.url) throw new Error('upload failed');

      // 2) record the capture (selfie + details + chosen scenario)
      const cap = await fetch('/api/captures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoUrl: upData.url,
          photoKey: upData.key,
          name,
          email,
          storyId,
          consent,
          event,
        }),
      });
      const capData = await cap.json();
      if (!cap.ok) throw new Error(capData.error || 'could not save your entry');

      setStatus('done');
      setMessage('');
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
  }

  if (status === 'done') {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center p-6 gap-5 text-center">
        <EventHeader size="md" showName />
        <div className="h-1.5 w-24 rounded-full bg-gradient-to-r from-tiktok-cyan to-tiktok-red" />
        <h1 className="text-3xl font-black text-ink">You&apos;re all set!</h1>
        <p className="text-gray-600 max-w-sm">
          Your personalised video is being created. We&apos;ll email it to <span className="font-bold text-ink">{email}</span> when
          it&apos;s ready — no need to wait here. Enjoy the event!
        </p>
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 max-w-sm">
          📩 Don&apos;t see it in a few minutes? Please check your <span className="font-semibold">Spam</span> or <span className="font-semibold">Junk</span> folder.
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex flex-col items-center p-6 gap-6 max-w-md mx-auto">
      <div className="flex flex-col items-center gap-3 mt-1">
        <EventHeader size="md" showName />
        <h1 className="text-2xl font-black text-ink text-center">Create your video with Seedance 2.5</h1>
        <div className="h-1.5 w-20 rounded-full bg-gradient-to-r from-tiktok-cyan to-tiktok-red" />
      </div>

      {/* 1. Scenario */}
      <section className="w-full">
        <h2 className="text-sm font-bold text-gray-700 mb-2">1. Pick your scenario</h2>
        <div className="grid grid-cols-2 gap-2">
          {stories.map((s) => (
            <button
              key={s.id}
              onClick={() => setStoryId(s.id)}
              className={`text-left rounded-xl border overflow-hidden transition ${storyId === s.id ? 'border-brand ring-2 ring-brand' : 'border-black/10 hover:border-brand/60'}`}
            >
              <div className="aspect-[3/4] bg-gray-100">
                {s.themeImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.themeImage} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full grid place-items-center bg-gradient-to-br from-tiktok-cyan/25 to-tiktok-red/25 text-ink/40 text-3xl font-black">
                    {s.title.charAt(0)}
                  </div>
                )}
              </div>
              <div className="p-2.5 bg-white font-bold text-sm text-ink">{s.title}</div>
            </button>
          ))}
          {stories.length === 0 && <p className="text-gray-500 text-sm col-span-2">No scenarios available.</p>}
        </div>
      </section>

      {/* 2. Selfie */}
      <section className="w-full">
        <h2 className="text-sm font-bold text-gray-700 mb-2">2. Your photo</h2>
        <div className="flex items-center gap-4">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="w-24 h-24 object-cover rounded-xl border border-black/10" />
          ) : (
            <div className="w-24 h-24 rounded-xl border border-dashed border-black/20 grid place-items-center text-gray-400 text-xs">
              No photo
            </div>
          )}
          {/* No `capture` attribute → mobile shows "Photo Library / Take Photo /
              Choose File", so guests can pick an existing photo or shoot a new one. */}
          <input ref={inputRef} type="file" accept="image/*" hidden onChange={onFile} />
          <button onClick={() => inputRef.current?.click()} className="bg-gray-100 hover:bg-gray-200 text-ink font-semibold px-4 py-2 rounded-lg text-sm">
            {preview ? 'Change photo' : 'Take or choose photo'}
          </button>
        </div>
      </section>

      {/* 3. Details */}
      <section className="w-full grid gap-2">
        <h2 className="text-sm font-bold text-gray-700">3. Your details</h2>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" required className="bg-white rounded-lg px-3 py-3 border border-black/15 focus:border-brand outline-none" />
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          inputMode="email"
          placeholder="Email (we send your video here)"
          className="bg-white rounded-lg px-3 py-3 border border-black/15 focus:border-brand outline-none"
        />
        <label className="flex items-start gap-2 text-xs text-gray-500 mt-1">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-[#2DCCD3]" />
          <span>I agree to my photo being used to generate a personalised AI video and to receiving it by email at this event.</span>
        </label>
      </section>

      <button
        onClick={submit}
        disabled={!canSubmit}
        className="w-full bg-brand hover:bg-brand-dark disabled:opacity-40 text-white font-bold px-8 py-3.5 rounded-full text-base"
      >
        {status === 'submitting' ? 'Submitting…' : 'Create my video'}
      </button>
      {message && <p className={`text-sm ${status === 'error' ? 'text-tiktok-red' : 'text-gray-500'}`}>{message}</p>}
    </main>
  );
}

export default function PhotoPage() {
  return (
    <Suspense fallback={<main className="min-h-screen flex items-center justify-center text-gray-400">Loading…</main>}>
      <GuestCapture />
    </Suspense>
  );
}
