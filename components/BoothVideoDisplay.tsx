'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { EventHeader } from '@/components/Brand';

interface Video {
  id: string;
  url: string;
  title: string;
  ts: number;
}

// How long the swipe-up between clips takes.
const SWIPE_MS = 520;

// Stable pseudo-random from a video id, so each clip shows its own believable
// (but consistent) engagement numbers instead of flickering ones.
function hashNum(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function fmtCount(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(n);
}

/* ---------- TikTok-style chrome overlaid on every clip ----------
 * Every size is in `cqw` (1% of the video frame's width) or `%`, so the overlay
 * keeps the real TikTok proportions at any screen resolution. Ratios were taken
 * from a real TikTok screenshot (icons ≈ 6.4% of width, avatar ≈ 9.2%).
 */

const ICON = '6.4cqw'; // heart / comment / save / share

function RailButton({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex flex-col items-center" style={{ gap: '0.6cqw' }}>
      <div className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]">{icon}</div>
      <span className="font-semibold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]" style={{ fontSize: '2.7cqw' }}>
        {label}
      </span>
    </div>
  );
}

function TikTokChrome({ video }: { video: Video }) {
  const h = hashNum(video.id);
  const likes = 12_000 + (h % 1_300_000);
  const comments = 60 + ((h >>> 3) % 9_000);
  const saves = 120 + ((h >>> 7) % 40_000);
  const shares = 20 + ((h >>> 11) % 6_000);
  const caption = video.title ? video.title : 'Made at the booth';

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      {/* top + bottom gradients for legibility over bright video */}
      <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/55 to-transparent" style={{ height: '12%' }} />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent" style={{ height: '26%' }} />

      {/* top "Following | For You" tabs */}
      <div
        className="absolute inset-x-0 flex items-center justify-center font-semibold"
        style={{ top: '2.4%', gap: '4cqw', fontSize: '3.2cqw' }}
      >
        <span className="text-white/60">Following</span>
        <span className="relative text-white">
          For You
          <span
            className="absolute left-1/2 -translate-x-1/2 rounded-full bg-white"
            style={{ bottom: '-1.4cqw', height: '0.5cqw', width: '5cqw' }}
          />
        </span>
      </div>

      {/* right action rail */}
      <div className="absolute flex flex-col items-center" style={{ right: '3cqw', bottom: '15%', gap: '4.5cqw' }}>
        {/* follow avatar badge */}
        <div className="relative" style={{ marginBottom: '1.6cqw' }}>
          <div
            className="grid place-items-center overflow-hidden rounded-full bg-white"
            style={{ width: '9.2cqw', height: '9.2cqw', boxShadow: '0 0 0 0.4cqw #fff' }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/tiktok-note.png" alt="" className="object-contain" style={{ width: '6.2cqw', height: '6.2cqw' }} />
          </div>
          <div
            className="absolute left-1/2 grid -translate-x-1/2 place-items-center rounded-full bg-[#FE2C55]"
            style={{ width: '5cqw', height: '5cqw', bottom: '-2.2cqw' }}
          >
            <svg viewBox="0 0 24 24" style={{ width: '3cqw', height: '3cqw' }}>
              <path d="M12 5v14M5 12h14" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </div>
        </div>

        <RailButton
          label={fmtCount(likes)}
          icon={
            <svg viewBox="0 0 24 24" className="fill-[#FE2C55]" style={{ width: ICON, height: ICON }}>
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
          }
        />
        <RailButton
          label={fmtCount(comments)}
          icon={
            <svg viewBox="0 0 24 24" className="fill-white" style={{ width: ICON, height: ICON }}>
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2.5c-5.52 0-10 3.58-10 8 0 2.52 1.47 4.77 3.76 6.24-.26 1.2-.9 2.52-1.76 3.76 2.02-.3 3.6-1.03 4.9-2.02.96.21 1.97.32 3.1.32 5.52 0 10-3.58 10-8s-4.48-8-10-8zM6.85 10.5a1.15 1.15 0 1 0 2.3 0 1.15 1.15 0 1 0-2.3 0zM10.85 10.5a1.15 1.15 0 1 0 2.3 0 1.15 1.15 0 1 0-2.3 0zM14.85 10.5a1.15 1.15 0 1 0 2.3 0 1.15 1.15 0 1 0-2.3 0z"
              />
            </svg>
          }
        />
        <RailButton
          label={fmtCount(saves)}
          icon={
            <svg viewBox="0 0 24 24" className="fill-white" style={{ width: ICON, height: ICON }}>
              <path d="M6 2c-1.1 0-2 .9-2 2v18l8-5.6 8 5.6V4c0-1.1-.9-2-2-2H6z" />
            </svg>
          }
        />
        <RailButton
          label={fmtCount(shares)}
          icon={
            <svg viewBox="0 0 24 24" className="fill-white" style={{ width: ICON, height: ICON }}>
              <path d="M13 4v3.5C6.5 8 2.8 12.4 2 19c2.6-3.5 6.2-5.2 11-5.2V17l8-6.5L13 4z" />
            </svg>
          }
        />

        {/* spinning record disc */}
        <div
          className="grid animate-[spin_6s_linear_infinite] place-items-center rounded-full bg-gradient-to-br from-zinc-600 to-black"
          style={{ width: '7cqw', height: '7cqw', marginTop: '0.5cqw', boxShadow: '0 0 0 0.4cqw #27272a' }}
        >
          <div className="rounded-full bg-[#2DCCD3]" style={{ width: '3cqw', height: '3cqw' }} />
        </div>
      </div>

      {/* bottom-left caption */}
      <div className="absolute text-white" style={{ left: '4%', bottom: '4.5%', maxWidth: '72%' }}>
        <div className="font-bold drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]" style={{ fontSize: '3.6cqw' }}>
          @AIonTikTok
        </div>
        <div className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]" style={{ fontSize: '3cqw', marginTop: '1cqw', lineHeight: 1.3 }}>
          <span className="font-semibold">{caption}</span> · made with Seedance 2.5{' '}
          <span className="font-semibold">#Seedance #AIonTikTok</span>
        </div>
        <div
          className="flex items-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]"
          style={{ fontSize: '2.7cqw', marginTop: '1.4cqw', gap: '1.4cqw' }}
        >
          <svg viewBox="0 0 24 24" className="fill-white" aria-hidden style={{ width: '3cqw', height: '3cqw' }}>
            <path d="M9 17V5l10-2v12" fill="none" stroke="#fff" strokeWidth="2" />
            <circle cx="7" cy="17" r="3" />
            <circle cx="17" cy="15" r="3" />
          </svg>
          <span className="truncate">original sound — AI on TikTok</span>
        </div>
      </div>
    </div>
  );
}

/* ---------- Big-screen player with vertical swipe-up feed ---------- */

export default function BoothVideoDisplay({ event }: { event: string }) {
  const [queue, setQueue] = useState<Video[]>([]);
  const [pos, setPos] = useState(0); // index of the current clip in queue
  const [active, setActive] = useState(0); // which of the 2 slots holds the current clip
  const [transitioning, setTransitioning] = useState(false);

  // refs mirror state so the timeout-driven commit never reads stale values
  const queueRef = useRef<Video[]>([]);
  const posRef = useRef(0);
  const activeRef = useRef(0);
  const transRef = useRef(false);
  const pendingRef = useRef<Video[] | null>(null); // newly-fetched queue, adopted at the next wrap
  const slotsRef = useRef<Array<HTMLVideoElement | null>>([null, null]);
  const timerRef = useRef<number | undefined>(undefined);
  queueRef.current = queue;
  posRef.current = pos;
  activeRef.current = active;
  transRef.current = transitioning;

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/booth-video-display/sync?event=${encodeURIComponent(event)}`, { cache: 'no-store' });
      const data = await res.json();
      const vids: Video[] = data.videos || [];
      const curIds = queueRef.current.map((v) => v.id).sort().join(',');
      const newIds = vids.map((v) => v.id).sort().join(',');
      if (!queueRef.current.length) {
        setQueue(vids); // first load — play in the operator-arranged order
      } else if (curIds !== newIds) {
        pendingRef.current = vids; // adopt at next wrap so playback isn't interrupted
      }
    } catch {
      /* keep current queue on transient errors */
    }
  }, [event]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 30_000); // pull in newly generated videos
    return () => clearInterval(t);
  }, [refresh]);

  // Finish a swipe: make the incoming clip current and reset the other slot below.
  const commit = useCallback(() => {
    const q = queueRef.current;
    const L = q.length;
    if (!L) return;
    const nextPos = posRef.current + 1;
    if (nextPos >= L) {
      // wrapped — loop back to the top of the arranged order, adopting any newly
      // fetched/reordered list so edits take effect at the loop point.
      const base = pendingRef.current ?? q;
      pendingRef.current = null;
      setQueue(base);
      setPos(0);
    } else {
      setPos(nextPos);
    }
    setActive((a) => 1 - a);
    setTransitioning(false);
  }, []);

  // Start the swipe to the next clip.
  const advance = useCallback(() => {
    const L = queueRef.current.length;
    if (!L || transRef.current) return;
    if (L === 1) {
      const v = slotsRef.current[activeRef.current];
      if (v) {
        v.currentTime = 0;
        void v.play().catch(() => {});
      }
      return;
    }
    const incoming = slotsRef.current[1 - activeRef.current];
    if (incoming) {
      try {
        incoming.currentTime = 0;
      } catch {
        /* not ready yet; it will still play */
      }
      void incoming.play().catch(() => {});
    }
    setTransitioning(true);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(commit, SWIPE_MS);
  }, [commit]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const len = queue.length;

  if (!len) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-5 bg-black">
        <EventHeader onDark size="lg" showName byteplus />
        <div className="h-1.5 w-28 rounded-full bg-gradient-to-r from-tiktok-cyan to-tiktok-red" />
        <div className="text-sm text-gray-500">Your videos will appear here…</div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-black">
      {[0, 1].map((i) => {
        const isActive = i === active;
        const vid = queue[(isActive ? pos : pos + 1) % len];
        const translateY = transitioning ? (isActive ? '-100%' : '0%') : isActive ? '0%' : '100%';
        return (
          <div
            key={i}
            className="absolute inset-0 flex items-center justify-center"
            style={{
              transform: `translateY(${translateY})`,
              transition: transitioning ? `transform ${SWIPE_MS}ms cubic-bezier(0.22,1,0.36,1)` : 'none',
              zIndex: isActive ? 10 : 20,
            }}
          >
            {/* portrait "phone" frame — a container, so the overlay sizes to it */}
            <div className="relative h-full" style={{ aspectRatio: '9 / 16', maxWidth: '100%', containerType: 'inline-size' }}>
              {vid && (
                <>
                  <video
                    ref={(el) => {
                      slotsRef.current[i] = el;
                    }}
                    src={vid.url}
                    autoPlay={isActive}
                    muted
                    playsInline
                    preload="auto"
                    onEnded={isActive ? advance : undefined}
                    onError={isActive ? advance : undefined}
                    className="absolute inset-0 h-full w-full bg-black object-cover"
                  />
                  <TikTokChrome video={vid} />
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
