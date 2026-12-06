"use client";

import { AdminShell } from "@/components/admin/AdminShell";
import { AdminOperatorsView } from "@/components/admin/AdminOperatorsView";

export default function AdminOperatorsPage() {
  return (
    <AdminShell>
      <AdminOperatorsView />
    </AdminShell>
  );
}
