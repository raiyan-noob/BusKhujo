"use client";

import { OperatorShell } from "@/components/operator/OperatorShell";
import { OperatorTripsView } from "@/components/operator/OperatorTripsView";

export default function OperatorTripsPage() {
  return (
    <OperatorShell>
      <OperatorTripsView />
    </OperatorShell>
  );
}
