import { OperatorShell } from "@/components/operator/OperatorShell";
import { OperatorTripControlView } from "@/components/operator/OperatorTripControlView";

export default async function OperatorTripControlPage({ params }) {
  const { tripId } = await params;
  return (
    <OperatorShell>
      <OperatorTripControlView tripId={tripId} />
    </OperatorShell>
  );
}
