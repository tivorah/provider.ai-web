import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Upload } from "lucide-react";
import { useState } from "react";
import { api, isMockMode } from "../../../api";
import { can } from "../../../config/product";
import { integrationsApi, type ImportEntity } from "../../../liveApi";
import type { PermissionResource } from "../../../types";
import { Modal } from "../../access/live/shared";
import { ImportFlow } from "./ImportFlow";

/** Importing creates records, so it needs the permission to create that kind by hand as well as the one to import. */
const needs: Record<ImportEntity, PermissionResource> = { participants: "participants", workers: "recruitment", shifts: "roster", support_rates: "finance", pay_rates: "finance" };
const names: Record<ImportEntity, string> = { participants: "participants", workers: "team members", shifts: "shifts", support_rates: "support rates", pay_rates: "pay rates" };
// The shared Modal appends "!" to its width, so the class has to be written out once here for the stylesheet to include it: max-w-[860px]!
const WIDE = "max-w-[860px]";
const navigate = (page: string) => window.dispatchEvent(new CustomEvent("provider-navigate", { detail: page }));

function ImportDialog({ kinds, onClose }: { kinds: ImportEntity[]; onClose: () => void }) {
  const catalogue = useQuery({ queryKey: ["integrations"], queryFn: integrationsApi.list, staleTime: 30_000 });
  const sheet = catalogue.data?.find((item) => item.connect.kind === "file");
  const people = kinds.some((kind) => kind === "participants" || kind === "workers");
  const what = kinds.length === 1 ? names[kinds[0]!] : kinds.map((kind) => names[kind]).join(" or ");
  return (
    <Modal title={`Import ${what}`} description="From a spreadsheet (CSV) exported from another system, or filled in from our template." icon={Upload} width={WIDE} onClose={onClose}>
      {catalogue.isLoading ? <div role="status" aria-label="Loading" className="grid gap-2.5">{Array.from({ length: 4 }, (_, index) => <span key={index} aria-hidden className="shimmer block h-12 rounded-xl" />)}</div>
        : !sheet ? <p role="alert" className="m-0 rounded-lg border border-[#f0c7cf] bg-[#fdf3f5] p-3 text-[13px] leading-6 text-[#a83c52]">Importing is not available just now. <button type="button" className="border-0 bg-transparent p-0 font-semibold underline" onClick={() => catalogue.refetch()}>Try again</button></p>
        : <ImportFlow item={sheet} only={kinds} />}
      {people && <p className="m-0 border-t border-line pt-3 text-[12.5px] text-muted">Using Xero or a payroll system? <button type="button" className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-semibold text-ink" onClick={() => { onClose(); navigate("integrations"); }}>Connect it in Integrations<ArrowRight className="size-3.5" /></button></p>}
    </Modal>
  );
}

/**
 * "Import" on a screen: opens the same import flow as the Integrations page, already set to what that screen holds.
 * Shown only in a real workspace, and only to people who may import that kind of record.
 */
export function ImportButton({ kinds, label = "Import", className = "secondary-button" }: { kinds: ImportEntity[]; label?: string; className?: string }) {
  const session = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: 60_000, enabled: !isMockMode });
  const [open, setOpen] = useState(false);
  const allowed = isMockMode ? [] : kinds.filter((kind) => can(session.data, "integrations", "manage") && can(session.data, needs[kind], "manage"));
  if (!allowed.length) return null;
  return <>
    <button type="button" className={className} onClick={() => setOpen(true)}><Upload size={15} />{label}</button>
    {open && <ImportDialog kinds={allowed} onClose={() => setOpen(false)} />}
  </>;
}
