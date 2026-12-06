import { Suspense } from "react";
import { TripDetailsView } from "@/components/trips/TripDetailsView";

export default async function TripDetailsPage({ params }) {
  const { tripId } = await params;
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Loading...</div>}>
      <TripDetailsView tripId={tripId} />
    </Suspense>
  );
}
