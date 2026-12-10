import { Suspense } from "react";
import { TripDetailsView } from "@/components/trips/TripDetailsView";
import { AppShell } from "@/components/domain/AppShell";
import { TripDetailsSkeleton } from "@/components/ui/loading";

export default async function TripDetailsPage({ params }) {
  const { tripId } = await params;
  return (
    <Suspense
      fallback={
        <AppShell>
          <TripDetailsSkeleton />
        </AppShell>
      }
    >
      <TripDetailsView tripId={tripId} />
    </Suspense>
  );
}
