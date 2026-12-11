import { CheckoutPayView } from "@/components/bookings/CheckoutPayView";

export default async function CheckoutPayPage({ params, searchParams }) {
  const { bookingId } = await params;
  const query = await searchParams;
  const paymentStatus = typeof query?.status === "string" ? query.status : "";
  return <CheckoutPayView bookingId={bookingId} paymentStatus={paymentStatus} />;
}
