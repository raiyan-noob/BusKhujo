import { Suspense } from "react";
import { SearchResultsView } from "@/components/search/SearchResultsView";
import { AppShell } from "@/components/domain/AppShell";
import { SearchResultsSkeleton } from "@/components/ui/loading";

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="mx-auto max-w-[1200px] px-4 py-8">
            <SearchResultsSkeleton count={4} />
          </div>
        </AppShell>
      }
    >
      <SearchResultsView />
    </Suspense>
  );
}
