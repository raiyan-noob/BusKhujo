import { CheckoutReviewView } from "@/components/bookings/CheckoutReviewView";

export default async function CheckoutPage({ params }) {
  const { bookingId } = await params;
  return <CheckoutReviewView bookingId={bookingId} />;
}
