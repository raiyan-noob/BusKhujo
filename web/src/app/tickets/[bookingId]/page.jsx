import { DigitalTicketCard } from "@/components/bookings/DigitalTicketCard";

export default async function TicketPage({ params }) {
  const { bookingId } = await params;
  return <DigitalTicketCard bookingId={bookingId} />;
}
