"use client";

import { OperatorShell } from "@/components/operator/OperatorShell";
import { OperatorRoutesView } from "@/components/operator/OperatorRoutesView";

export default function OperatorRoutesPage() {
  return (
    <OperatorShell>
      <OperatorRoutesView />
    </OperatorShell>
  );
}
