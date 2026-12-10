"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/domain/AppShell";
import { useAuth } from "@/components/domain/AuthProvider";
import { RegisterForm } from "@/components/auth/RegisterForm";

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSession } = useAuth();
  const rawRedirect = searchParams.get("redirect") || "/";
  const initialAccountType =
    searchParams.get("type")?.toLowerCase() === "operator" ? "OPERATOR" : "PASSENGER";

  return (
    <RegisterForm
      rawRedirect={rawRedirect}
      initialAccountType={initialAccountType}
      onAfterRegister={refreshSession}
      onSuccessRedirect={(target) => router.push(target)}
    />
  );
}

export default function RegisterPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-[1200px] px-4 py-10">
        <Suspense fallback={null}>
          <RegisterContent />
        </Suspense>
      </div>
    </AppShell>
  );
}
