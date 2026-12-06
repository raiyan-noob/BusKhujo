import { Suspense } from "react";
import { SearchResultsView } from "@/components/search/SearchResultsView";

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Loading...</div>}>
      <SearchResultsView />
    </Suspense>
  );
}
