import { CheckoutPayView } from "@/components/bookings/CheckoutPayView";

export default async function CheckoutPayPage({ params }) {
  const { bookingId } = await params;
  return <CheckoutPayView bookingId={bookingId} />;
}
