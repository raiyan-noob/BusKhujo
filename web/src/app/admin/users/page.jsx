import { AdminShell } from "@/components/admin/AdminShell";
import { AdminUsersView } from "@/components/admin/AdminUsersView";

export default function AdminUsersPage() {
  return (
    <AdminShell>
      <AdminUsersView />
    </AdminShell>
  );
}
