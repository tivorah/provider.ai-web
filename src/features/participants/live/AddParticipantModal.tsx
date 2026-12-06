import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UserRoundPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { liveApi } from "../../../liveApi";
import type { Participant } from "../../../types";
import { Field, ModalForm, notify, problemFrom, todayIso, type FormProblem } from "./shared";

/** Creates an intake record, then hands the new participant back so the caller can open it. */
export function AddParticipantModal({ onClose, onCreated }: { onClose: () => void; onCreated: (participant: Participant) => void }) {
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<FormProblem>();
  const create = useMutation({
    mutationFn: liveApi.createParticipant,
    onSuccess: (participant) => {
      queryClient.invalidateQueries({ queryKey: ["participants"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      notify(`${participant.firstName} ${participant.lastName} added as an intake record.`);
      onCreated(participant);
    },
    onError: (error) => setProblem(problemFrom(error, "We couldn’t add this participant. Please try again.")),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    setProblem(undefined);
    const data = Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>;
    const optional = (value?: string) => value?.trim() || undefined;
    create.mutate({ firstName: data.firstName.trim(), lastName: data.lastName.trim(), preferredName: optional(data.preferredName), dateOfBirth: optional(data.dateOfBirth), ndisNumber: optional(data.ndisNumber?.replace(/\s+/g, "")), email: optional(data.email), phone: optional(data.phone), status: "intake" });
  }

  const conflict = problem && /already exists/i.test(problem.message) ? "A participant with this NDIS number is already on file." : undefined;
  return (
    <ModalForm title="Add participant" description="Creates an intake record. Confirm identity before adding care details." icon={UserRoundPlus} submitLabel="Create record" busyLabel="Creating…" busy={create.isPending} error={conflict ?? problem?.message} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name" error={problem?.fields.firstName}><input className="workspace-field" name="firstName" required maxLength={80} autoComplete="off" autoFocus /></Field>
        <Field label="Last name" error={problem?.fields.lastName}><input className="workspace-field" name="lastName" required maxLength={80} autoComplete="off" /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Preferred name" error={problem?.fields.preferredName}><input className="workspace-field" name="preferredName" maxLength={80} placeholder="Optional" autoComplete="off" /></Field>
        <Field label="Date of birth" error={problem?.fields.dateOfBirth}><input className="workspace-field" name="dateOfBirth" type="date" max={todayIso()} /></Field>
      </div>
      <Field label="NDIS number" error={problem?.fields.ndisNumber} hint="Nine digits. Leave blank if it has not been issued yet."><input className="workspace-field" name="ndisNumber" inputMode="numeric" pattern="[0-9 ]{9,11}" maxLength={11} placeholder="430 000 000" autoComplete="off" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" error={problem?.fields.email}><input className="workspace-field" name="email" type="email" maxLength={254} placeholder="Optional" autoComplete="off" /></Field>
        <Field label="Phone" error={problem?.fields.phone}><input className="workspace-field" name="phone" type="tel" maxLength={30} placeholder="Optional" autoComplete="off" /></Field>
      </div>
    </ModalForm>
  );
}
