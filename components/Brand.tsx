/* Event branding for "AI on TikTok".
 *
 * Uses the official brand logos supplied for the event, in public/:
 *   tiktok-logo-black.png    — TikTok, for light backgrounds
 *   tiktok-logo-white.png    — TikTok, for dark backgrounds (kiosk)
 *   byteplus-logo-black.png  — BytePlus, co-brand (light backgrounds)
 * (These are your own brand files; the app just displays them.)
 */

export function EventHeader({
  onDark = false,
  size = 'md',
  showName = false,
  byteplus = false,
}: {
  onDark?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showName?: boolean;
  byteplus?: boolean; // also show the BytePlus logo (co-brand)
}) {
  const src = onDark ? '/tiktok-logo-white.png' : '/tiktok-logo-black.png';
  const h = size === 'xl' ? 60 : size === 'lg' ? 48 : size === 'sm' ? 24 : 34;
  const bpH = Math.round(h * 0.82); // balance the BytePlus wordmark against the TikTok mark
  const nameSize = size === 'xl' ? 'text-3xl' : size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-sm' : 'text-lg';
  const divider = onDark ? 'border-white/30' : 'border-black/15';
  return (
    <div className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="TikTok" style={{ height: h }} className="w-auto block" />
      {showName && (
        <span className={`font-black tracking-tight ${nameSize} ${onDark ? 'text-white' : 'text-ink'} ${divider} border-l pl-3`}>
          AI on TikTok
        </span>
      )}
      {byteplus && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/byteplus-logo-black.png" alt="BytePlus" style={{ height: bpH }} className={`w-auto block ml-1 pl-3 border-l ${divider}`} />
      )}
    </div>
  );
}
