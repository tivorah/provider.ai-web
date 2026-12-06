import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { PageSkeleton } from "../components/Skeleton";
import { FinanceWorkspace } from "../features/finance/live/FinanceWorkspace";

/** Accounting and payroll on real data. */
export function LiveFinance() {
  const session = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: 60_000 });
  return session.data ? <FinanceWorkspace principal={session.data} /> : <PageSkeleton />;
}
