import { DigitalTicketCard } from "@/components/bookings/DigitalTicketCard";

export default async function TicketPage({ params, searchParams }) {
  const { bookingId } = await params;
  const query = await searchParams;
  const paymentSuccess = query?.payment === "success";
  return <DigitalTicketCard bookingId={bookingId} paymentSuccess={paymentSuccess} />;
}
