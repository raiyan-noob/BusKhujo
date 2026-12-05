"use client";

import { AppShell } from "@/components/domain/AppShell";
import { useAuth } from "@/components/domain/AuthProvider";
import { ApplyOperatorForm } from "@/components/auth/ApplyOperatorForm";

export default function ApplyOperatorPage() {
  const { user, isLoading } = useAuth();

  return (
    <AppShell>
      <div className="mx-auto max-w-[1200px] px-4 py-10">
        <ApplyOperatorForm user={user} isLoading={isLoading} />
      </div>
    </AppShell>
  );
}
