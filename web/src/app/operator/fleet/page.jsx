"use client";

import { OperatorShell } from "@/components/operator/OperatorShell";
import { OperatorFleetView } from "@/components/operator/OperatorFleetView";

export default function OperatorFleetPage() {
  return (
    <OperatorShell>
      <OperatorFleetView />
    </OperatorShell>
  );
}
