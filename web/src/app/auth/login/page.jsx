"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/domain/AppShell";
import { useAuth } from "@/components/domain/AuthProvider";
import { LoginForm } from "@/components/auth/LoginForm";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSession } = useAuth();
  const rawRedirect = searchParams.get("redirect") || "/";

  return (
    <LoginForm
      rawRedirect={rawRedirect}
      onAfterLogin={refreshSession}
      onSuccessRedirect={(target) => router.push(target)}
    />
  );
}

export default function LoginPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-[1200px] px-4 py-10">
        <Suspense fallback={null}>
          <LoginContent />
        </Suspense>
      </div>
    </AppShell>
  );
}
