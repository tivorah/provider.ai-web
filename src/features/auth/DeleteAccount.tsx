import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { SIGNED_IN_HINT } from "../../components/Skeleton";
import { ApiError, closeAccountApi } from "../../liveApi";
import type { Principal } from "../../types";
import { dangerButton, Modal } from "../access/live/shared";

/**
 * Delete my account: closes this sign-in. Password, sessions, name and email go and every business loses access;
 * businesses keep the records the law makes them hold. Refused while this person is a business's only owner.
 */
export function DeleteAccount({ principal }: { principal: Principal }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const check = useQuery({ queryKey: ["close-account"], queryFn: closeAccountApi.check, enabled: open, retry: false });
  const close = useMutation({
    mutationFn: (password: string) => closeAccountApi.close(password),
    // The session is gone with the sign-in: start the page again on the public home page, with nothing cached.
    onSuccess: () => { queryClient.clear(); try { localStorage.removeItem(SIGNED_IN_HINT); } catch { /* private mode */ } window.location.replace(`${window.location.pathname}#/`); window.location.reload(); },
    onError: (cause) => setError(cause instanceof ApiError ? (cause.status === 429 ? "Too many tries. Wait a few minutes and try again." : cause.message) : "Your account couldn't be deleted. Try again."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const password = new FormData(event.currentTarget).get("password")?.toString() ?? "";
    if (!password) { setError("Enter your password to confirm."); return; }
    close.mutate(password);
  };
  const blocked = check.data && !check.data.canClose;
  return <>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#ecf0ed] pt-4">
      <p className="m-0 text-[12.5px] text-muted">Closing your sign-in removes your name, email and password. Businesses keep the records they must hold.</p>
      <button type="button" className="secondary-button min-h-9! text-danger" onClick={() => { setError(""); setOpen(true); }}><Trash2 size={15} />Delete my account</button>
    </div>
    {open && <Modal title="Delete your account?" icon={Trash2} tone="danger" busy={close.isPending} onClose={() => setOpen(false)} onSubmit={blocked ? undefined : submit}
      footer={blocked ? <button type="button" className="primary-button" onClick={() => setOpen(false)}>Close</button>
        : <><button type="button" className="secondary-button" onClick={() => setOpen(false)} disabled={close.isPending}>Cancel</button><button type="submit" className={dangerButton} disabled={close.isPending || !check.data}><Trash2 className="size-4" />{close.isPending ? "Deleting…" : "Delete my account"}</button></>}>
      <div className="grid gap-3 text-[13.5px] leading-5 text-copy">
        <p className="m-0">This closes the sign-in for <strong className="font-semibold text-ink">{principal.email}</strong>. Your password stops working, you're signed out everywhere, and every business loses access. It can't be undone.</p>
        <p className="m-0 rounded-xl bg-canvas p-3 text-[13px]">Each business keeps your work record, shifts, notes and pay, because NDIS rules require it. Ask the business if you want those removed.</p>
        {blocked ? <p className="m-0 flex gap-2 rounded-xl border border-[#f0d9a8] bg-[#fdf7e9] p-3 text-[13px] text-[#6b5110]"><CircleAlert className="mt-0.5 size-4 shrink-0" />You're the only owner of {check.data!.soleOwnerOf.join(" and ")}. Give someone else the owner role in Team &amp; access first, or contact us to close the business.</p>
          : <label className="grid gap-1.5 text-[13px] font-semibold text-ink">Your password<input name="password" type="password" required autoComplete="current-password" className="workspace-field" /></label>}
        {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{error}</p>}
      </div>
    </Modal>}
  </>;
}
