import BoothVideoDisplay from '@/components/BoothVideoDisplay';
import { normalizeEvent } from '@/lib/event-assets';

export default function KioskPage({ params }: { params: { eventName: string } }) {
  const event = normalizeEvent(params.eventName);
  return <BoothVideoDisplay event={event} />;
}
