"use client";

import { AdminShell } from "@/components/admin/AdminShell";
import { AdminLocationsView } from "@/components/admin/AdminLocationsView";

export default function AdminLocationsPage() {
  return (
    <AdminShell>
      <AdminLocationsView />
    </AdminShell>
  );
}
