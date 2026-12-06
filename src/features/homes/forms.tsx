/** The forms behind the homes screen: a home, a room, moving someone in, and recording a move-out. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { BedDouble, DoorOpen, House, LogOut, Plus, X } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { Select } from "../../components/Select";
import { homesApi, type Home, type HomeInput, type HomeKind, type HomeRoom, type HomeRoomInput, type SdaCategory } from "../../liveApi";
import { fieldLabel } from "../access/live/shared";
import { ModalForm, problemFrom } from "../participants/live/shared";
import { homeFeatureIdeas, kinds, roomFeatureIdeas, sdaCategories, showDate, todayLocal } from "./model";

const optional = <span className="font-normal text-muted">(optional)</span>;
const fieldError = (message?: string) => message ? <span className="text-[12px] font-medium text-danger">{message}</span> : null;
const states = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"];

/** Feature tags: type and press Enter, or tap a suggestion. */
export function FeaturePicker({ value, onChange, ideas, label }: { value: string[]; onChange: (next: string[]) => void; ideas: string[]; label: string }) {
  const [draft, setDraft] = useState("");
  const add = (feature: string) => { const clean = feature.trim().slice(0, 60); if (clean && !value.some((item) => item.toLowerCase() === clean.toLowerCase())) onChange([...value, clean]); setDraft(""); };
  const key = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") { event.preventDefault(); add(draft); }
    if (event.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
  };
  const unused = ideas.filter((idea) => !value.some((item) => item.toLowerCase() === idea.toLowerCase())).slice(0, 6);
  return (
    <div className="grid gap-1.5">
      <span className="text-[12.5px] font-semibold text-ink">{label} {optional}</span>
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-[10px] border border-line bg-white px-2 py-1.5 focus-within:border-[#aab3ae]">
        {value.map((feature) => (
          <span key={feature} className="inline-flex items-center gap-1 rounded-md bg-[#f1f3f2] py-0.5 pl-2 pr-1 text-[12px] font-medium text-ink">{feature}
            <button type="button" aria-label={`Remove ${feature}`} onClick={() => onChange(value.filter((item) => item !== feature))} className="grid size-4 place-items-center rounded border-0 bg-transparent p-0 text-muted hover:text-ink"><X className="size-3" /></button>
          </span>
        ))}
        <input value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={key} onBlur={() => draft && add(draft)} placeholder={value.length ? "Add another…" : "Type and press Enter"} className="min-w-[120px] flex-1 border-0 bg-transparent px-1 text-[13px] outline-0" />
      </div>
      {unused.length > 0 && <div className="flex flex-wrap gap-1">{unused.map((idea) => <button key={idea} type="button" onClick={() => add(idea)} className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#cfd6d2] bg-transparent px-2 py-0.5 text-[11.5px] text-copy hover:border-[#aab3ae] hover:text-ink"><Plus className="size-3" />{idea}</button>)}</div>}
    </div>
  );
}

/** Add a home (with its bedrooms in one go), or change its details. */
export function HomeFormModal({ home, onClose, onSaved }: { home?: Home; onClose: () => void; onSaved: (home: Home) => void }) {
  const options = useQuery({ queryKey: ["homes", "options"], queryFn: homesApi.options, staleTime: 60_000 });
  const [kind, setKind] = useState<HomeKind>(home?.kind ?? "sil");
  const [sda, setSda] = useState<SdaCategory | "">(home?.sdaCategory ?? "");
  const [state, setState] = useState(home?.state || "NSW");
  const [manager, setManager] = useState(home?.managerId ?? "");
  const [features, setFeatures] = useState<string[]>(home?.features ?? []);
  const [bedrooms, setBedrooms] = useState(3);
  const [rent, setRent] = useState("");
  const save = useMutation({
    mutationFn: (input: HomeInput & { rooms?: HomeRoomInput[] }) => home ? homesApi.change(home.id, input) : homesApi.create(input),
    onSuccess: (saved) => onSaved(saved),
  });
  const problem = save.isError ? problemFrom(save.error, "The home could not be saved. Try again.") : undefined;
  const submit = (form: FormData) => {
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const input: HomeInput & { rooms?: HomeRoomInput[] } = {
      name: text("name"), kind, sdaCategory: kind === "sda" || kind === "sil_sda" ? sda || null : null,
      addressLine: text("addressLine"), suburb: text("suburb"), state, postcode: text("postcode"), phone: text("phone") || null,
      managerId: manager || null, landlord: text("landlord") || null, leaseStartsOn: text("leaseStartsOn") || null, leaseEndsOn: text("leaseEndsOn") || null,
      staffing: text("staffing") || null, features, accessNotes: text("accessNotes") || null,
    };
    if (!home) {
      const weekly = rent ? Number(rent) : null;
      input.rooms = Array.from({ length: bedrooms }, (_, index) => ({ name: `Room ${index + 1}`, weeklyRent: weekly }));
    }
    save.mutate(input);
  };
  const sdaKind = kind === "sda" || kind === "sil_sda";
  return (
    <ModalForm title={home ? `Edit ${home.name}` : "Add a home"} description={home ? "The home's details, lease and who looks after it." : "The house, its lease and its bedrooms. You can change anything later."}
      icon={House} submitLabel={home ? "Save changes" : "Add home"} busy={save.isPending} error={problem?.message} onClose={onClose} width="max-w-[680px]!"
      onSubmit={(event) => submit(new FormData(event.currentTarget))}>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={`${fieldLabel} sm:col-span-2`}>Name<input name="name" required minLength={2} maxLength={80} defaultValue={home?.name} className="workspace-field" placeholder="e.g. Banksia House" autoFocus />{fieldError(problem?.fields.name)}</label>
        <label className={fieldLabel}>Kind of home<Select value={kind} onChange={(value) => setKind(value as HomeKind)} options={kinds.map((item) => ({ value: item.value, label: item.label }))} ariaLabel="Kind of home" /></label>
        {sdaKind
          ? <label className={fieldLabel}><span>SDA design category {optional}</span><Select value={sda} onChange={(value) => setSda(value as SdaCategory)} placeholder="Choose a category" options={sdaCategories.map((item) => ({ value: item.value, label: item.label }))} ariaLabel="SDA design category" /></label>
          : <label className={fieldLabel}><span>Phone {optional}</span><input name="phone" maxLength={30} defaultValue={home?.phone} className="workspace-field" placeholder="The house phone" /></label>}
        <label className={`${fieldLabel} sm:col-span-2`}><span>Street address {optional}</span><input name="addressLine" maxLength={160} defaultValue={home?.addressLine} className="workspace-field" placeholder="14 Banksia Street" /></label>
        <div className="grid grid-cols-[1fr_96px_96px] gap-3 sm:col-span-2">
          <label className={fieldLabel}>Suburb<input name="suburb" maxLength={80} defaultValue={home?.suburb} className="workspace-field" /></label>
          <label className={fieldLabel}>State<Select value={state} onChange={setState} options={states.map((value) => ({ value, label: value }))} ariaLabel="State" /></label>
          <label className={fieldLabel}>Postcode<input name="postcode" maxLength={10} inputMode="numeric" defaultValue={home?.postcode} className="workspace-field" /></label>
        </div>
        {sdaKind && <label className={fieldLabel}><span>Phone {optional}</span><input name="phone" maxLength={30} defaultValue={home?.phone} className="workspace-field" placeholder="The house phone" /></label>}
        <label className={fieldLabel}><span>House leader {optional}</span><Select value={manager} onChange={setManager} placeholder={options.isLoading ? "Loading the team…" : "Choose someone"} searchable options={[{ value: "", label: "Nobody yet" }, ...(options.data?.managers ?? []).map((person) => ({ value: person.id, label: person.name, detail: person.detail }))]} ariaLabel="House leader" /></label>
        <label className={fieldLabel}><span>Usual staffing {optional}</span><input name="staffing" maxLength={160} defaultValue={home?.staffing} className="workspace-field" placeholder="e.g. 1:3 days, sleepover" /></label>
      </div>

      <fieldset className="m-0 grid gap-3 rounded-xl border border-line p-4">
        <legend className="px-1 text-[12px] font-semibold uppercase tracking-[.06em] text-muted">Lease</legend>
        <label className={fieldLabel}><span>Landlord or SDA provider {optional}</span><input name="landlord" maxLength={120} defaultValue={home?.landlord} className="workspace-field" placeholder="Who you lease the home from" /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={fieldLabel}><span>Starts {optional}</span><input type="date" name="leaseStartsOn" defaultValue={home?.leaseStartsOn} className="workspace-field" /></label>
          <label className={fieldLabel}><span>Ends {optional}</span><input type="date" name="leaseEndsOn" defaultValue={home?.leaseEndsOn} className="workspace-field" />{fieldError(problem?.fields.leaseEndsOn)}</label>
        </div>
      </fieldset>

      {!home && (
        <fieldset className="m-0 grid gap-3 rounded-xl border border-line p-4">
          <legend className="px-1 text-[12px] font-semibold uppercase tracking-[.06em] text-muted">Bedrooms</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={fieldLabel}>How many bedrooms
              <span className="flex items-center gap-2">
                <button type="button" className="icon-button" aria-label="One fewer" disabled={bedrooms <= 0} onClick={() => setBedrooms((count) => Math.max(0, count - 1))}>−</button>
                <strong className="w-8 text-center text-[16px] tabular-nums">{bedrooms}</strong>
                <button type="button" className="icon-button" aria-label="One more" disabled={bedrooms >= 20} onClick={() => setBedrooms((count) => Math.min(20, count + 1))}>+</button>
              </span>
            </label>
            <label className={fieldLabel}><span>Rent per room, weekly {optional}</span><span className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">$</span><input value={rent} onChange={(event) => setRent(event.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="workspace-field pl-6!" placeholder="230" /></span></label>
          </div>
          <p className="m-0 text-[12px] text-muted">Named Room 1, Room 2 and so on. Rename them and set each one's rent and features afterwards.</p>
        </fieldset>
      )}

      <FeaturePicker label="Home features" value={features} onChange={setFeatures} ideas={homeFeatureIdeas} />
      <label className={fieldLabel}><span>Getting in and house rules {optional}</span><textarea name="accessNotes" maxLength={2000} defaultValue={home?.accessNotes} className="workspace-field min-h-20 py-2.5 leading-6" placeholder="Where the key is, parking, bin night… Keep alarm codes out of here." /></label>
    </ModalForm>
  );
}

/** Add a room, or change one: its name, rent, features and whether it is on offer. */
export function RoomModal({ home, room, onClose, onSaved }: { home: Home; room?: HomeRoom; onClose: () => void; onSaved: (home: Home) => void }) {
  const [features, setFeatures] = useState<string[]>(room?.features ?? []);
  const [available, setAvailable] = useState(room?.available ?? true);
  const save = useMutation({
    mutationFn: (input: HomeRoomInput) => room ? homesApi.changeRoom(home.id, room.id, input) : homesApi.addRoom(home.id, input),
    onSuccess: onSaved,
  });
  const remove = useMutation({ mutationFn: () => homesApi.removeRoom(home.id, room!.id), onSuccess: onSaved });
  const problem = save.isError ? problemFrom(save.error, "The room could not be saved.") : remove.isError ? problemFrom(remove.error, "The room could not be removed.") : undefined;
  const lived = room && home.residencies.some((stay) => stay.roomId === room.id);
  return (
    <ModalForm title={room ? `Edit ${room.name}` : `Add a room to ${home.name}`} icon={BedDouble} submitLabel={room ? "Save room" : "Add room"} busy={save.isPending || remove.isPending} error={problem?.message} onClose={onClose}
      onSubmit={(event) => {
        const form = new FormData(event.currentTarget);
        const rentText = String(form.get("weeklyRent") ?? "").trim();
        save.mutate({ name: String(form.get("name") ?? "").trim(), weeklyRent: rentText ? Number(rentText) : null, features, available, notes: String(form.get("notes") ?? "").trim() || null });
      }}>
      <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
        <label className={fieldLabel}>Room name<input name="name" required maxLength={60} defaultValue={room?.name ?? `Room ${home.roomList.length + 1}`} className="workspace-field" autoFocus /></label>
        <label className={fieldLabel}><span>Rent, weekly {optional}</span><span className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">$</span><input name="weeklyRent" inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?" defaultValue={room?.weeklyRent ?? ""} className="workspace-field pl-6!" /></span></label>
      </div>
      <FeaturePicker label="Room features" value={features} onChange={setFeatures} ideas={roomFeatureIdeas} />
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5">
        <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-brand-600)]" checked={available} onChange={(event) => setAvailable(event.target.checked)} />
        <span><strong className="block text-[13px] font-semibold text-ink">On offer when empty</strong><small className="block text-[12px] leading-5 text-muted">Untick while it is being repaired or kept for someone, so it does not count as a vacancy.</small></span>
      </label>
      <label className={fieldLabel}><span>Notes {optional}</span><textarea name="notes" maxLength={1000} defaultValue={room?.notes} className="workspace-field min-h-16 py-2.5 leading-6" /></label>
      {room && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#fafbfa] p-3 text-[12.5px] text-muted">
          <span>{lived ? "Someone has lived in this room, so it stays on record." : "Nobody has lived here yet, so the room can be removed."}</span>
          {!lived && <button type="button" className="secondary-button" disabled={remove.isPending} onClick={() => remove.mutate()}>Remove room</button>}
        </div>
      )}
    </ModalForm>
  );
}

/** Move someone into a room (from today, a past date to record history, or a future date to book it). */
export function MoveInModal({ home, room, onClose, onSaved }: { home: Home; room?: HomeRoom; onClose: () => void; onSaved: (home: Home) => void }) {
  const options = useQuery({ queryKey: ["homes", "options"], queryFn: homesApi.options, staleTime: 30_000 });
  const firstFree = room ?? home.roomList.find((item) => item.state === "vacant") ?? home.roomList.find((item) => item.state === "moving_out") ?? home.roomList[0];
  const [roomId, setRoomId] = useState(firstFree?.id ?? "");
  const [participantId, setParticipantId] = useState("");
  const chosenRoom = home.roomList.find((item) => item.id === roomId);
  // A room someone is leaving is booked from the day they go.
  const [movesInOn, setMovesInOn] = useState(chosenRoom?.state === "moving_out" && chosenRoom.vacantFrom ? chosenRoom.vacantFrom : home.today || todayLocal());
  const save = useMutation({ mutationFn: (input: Parameters<typeof homesApi.moveIn>[1]) => homesApi.moveIn(home.id, input), onSuccess: onSaved });
  const problem = save.isError ? problemFrom(save.error, "The move-in could not be saved.") : undefined;
  const person = options.data?.participants.find((item) => item.id === participantId);
  const booking = movesInOn > home.today;
  return (
    <ModalForm title={booking ? "Book a move-in" : "Move someone in"} description={`${home.name}. A move-in date ahead books the room; a past date records history.`} icon={DoorOpen}
      submitLabel={booking ? "Book move-in" : "Move in"} busy={save.isPending} error={problem?.message} onClose={onClose}
      onSubmit={(event) => {
        const form = new FormData(event.currentTarget);
        if (!participantId || !roomId) return;
        save.mutate({ roomId, participantId, movesInOn, movesOutOn: String(form.get("movesOutOn") ?? "") || null, notes: String(form.get("notes") ?? "").trim() || null });
      }}>
      <label className={fieldLabel}>Participant
        <Select value={participantId} onChange={setParticipantId} required searchable placeholder={options.isLoading ? "Loading participants…" : "Choose who is moving in"} ariaLabel="Participant"
          options={(options.data?.participants ?? []).map((item) => ({ value: item.id, label: item.name, detail: item.livesAt ? `Lives at ${item.livesAt}` : "Not living in one of your homes" }))} />
      </label>
      {person?.livesAt && <p className="m-0 -mt-2 rounded-lg bg-[#fbf3d9] px-3 py-2 text-[12.5px] leading-5 text-[#6f5510]">{person.name} lives at {person.livesAt}. Record their move-out there first, or pick a move-in date after it.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={fieldLabel}>Room
          <Select value={roomId} onChange={(value) => { setRoomId(value); const next = home.roomList.find((item) => item.id === value); if (next?.state === "moving_out" && next.vacantFrom) setMovesInOn(next.vacantFrom); }} ariaLabel="Room"
            options={home.roomList.map((item) => ({ value: item.id, label: item.name, detail: item.state === "vacant" ? "Empty" : item.state === "moving_out" ? `Free from ${showDate(item.vacantFrom, home.today)}` : item.state === "moving_in" ? `Booked for ${item.next?.participantName}` : item.state === "unavailable" ? "Not on offer" : `${item.current?.participantName} lives here` }))} />
        </label>
        <label className={fieldLabel}>Moves in on<input type="date" required value={movesInOn} onChange={(event) => setMovesInOn(event.target.value)} className="workspace-field" />{fieldError(problem?.fields.movesInOn)}</label>
      </div>
      <label className={fieldLabel}><span>Planned move-out {optional}</span><input type="date" name="movesOutOn" min={movesInOn} className="workspace-field" /><small className="text-[12px] font-normal text-muted">For a trial or short stay. Leave empty for an ongoing home.</small>{fieldError(problem?.fields.movesOutOn)}</label>
      <label className={fieldLabel}><span>Notes {optional}</span><textarea name="notes" maxLength={1000} className="workspace-field min-h-16 py-2.5 leading-6" placeholder="Furniture to bring, transition plan, who to call…" /></label>
    </ModalForm>
  );
}

/** Record the day someone moves out (or will), and why. */
export function MoveOutModal({ home, room, onClose, onSaved }: { home: Home; room: HomeRoom; onClose: () => void; onSaved: (home: Home) => void }) {
  const stay = room.current!;
  const [movesOutOn, setMovesOutOn] = useState(stay.movesOutOn ?? home.today);
  const save = useMutation({ mutationFn: (change: Parameters<typeof homesApi.changeStay>[2]) => homesApi.changeStay(home.id, stay.id, change), onSuccess: onSaved });
  const problem = save.isError ? problemFrom(save.error, "The move-out could not be saved.") : undefined;
  return (
    <ModalForm title={`${stay.participantName} moving out`} description={`${room.name}, ${home.name}. Lived here since ${showDate(stay.movesInOn)}.`} icon={LogOut}
      submitLabel={movesOutOn > home.today ? "Save move-out date" : "Record move-out"} busy={save.isPending} error={problem?.message} onClose={onClose}
      onSubmit={(event) => { const form = new FormData(event.currentTarget); save.mutate({ movesOutOn, moveOutReason: String(form.get("reason") ?? "").trim() || null }); }}>
      <label className={fieldLabel}>Moves out on<input type="date" required min={stay.movesInOn} value={movesOutOn} onChange={(event) => setMovesOutOn(event.target.value)} className="workspace-field" />
        <small className="text-[12px] font-normal text-muted">{movesOutOn > home.today ? "The room shows as moving out until then, and becomes a vacancy on the day." : "The room becomes empty from this date."}</small>{fieldError(problem?.fields.movesOutOn)}</label>
      <label className={fieldLabel}><span>Why are they leaving? {optional}</span><input name="reason" maxLength={300} defaultValue={stay.moveOutReason} className="workspace-field" placeholder="e.g. moving closer to family" /></label>
      {stay.movesOutOn && <button type="button" className="justify-self-start border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink underline" onClick={() => save.mutate({ movesOutOn: null })}>They are staying: clear the move-out date</button>}
    </ModalForm>
  );
}
