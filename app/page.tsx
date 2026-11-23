import Link from 'next/link';
import { EventHeader } from '@/components/Brand';

export default function Home() {
  const cards = [
    { href: '/photo', title: 'Guest Capture', desc: 'Guests take a photo and pick a scenario.' },
    { href: '/seedancebooth', title: 'Operator Console', desc: 'Watch the queue, resend emails.' },
    { href: '/booth_video_display/demo-event', title: 'Kiosk Display', desc: 'Full-screen playback of finished videos.' },
  ];
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-8 gap-10">
      <div className="flex flex-col items-center gap-4 text-center">
        <EventHeader size="lg" showName />
        <p className="text-gray-500 max-w-md">Create your own AI video with Seedance — take a photo, pick a scenario, and we&apos;ll email you the result.</p>
      </div>
      <div className="grid gap-4 w-full max-w-2xl">
        {cards.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="block rounded-2xl border border-black/10 bg-white p-5 shadow-sm hover:shadow-md hover:border-brand transition"
          >
            <div className="text-lg font-bold text-ink">{c.title}</div>
            <div className="text-sm text-gray-500">{c.desc}</div>
          </Link>
        ))}
      </div>
    </main>
  );
}
