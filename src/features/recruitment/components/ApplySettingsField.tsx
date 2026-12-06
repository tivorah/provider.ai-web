import { useState } from "react";
import { Select } from "../../../components/Select";
import type { ApplyLevel, ApplySettings } from "../../../types";

const levels: { value: ApplyLevel; label: string; detail: string }[] = [
  { value: "required", label: "Required", detail: "People cannot apply without it" },
  { value: "optional", label: "Optional", detail: "People can add it if they want" },
  { value: "off", label: "Not asked", detail: "The form does not mention it" },
];
const presets: { name: string; hint: string; value: ApplySettings }[] = [
  { name: "Easy apply", hint: "Name and contact details only", value: { resume: "off", coverLetter: "off" } },
  { name: "Flexible", hint: "Resume and cover letter welcome, not required", value: { resume: "optional", coverLetter: "optional" } },
  { name: "Resume required", hint: "Cover letter optional", value: { resume: "required", coverLetter: "optional" } },
  { name: "Full application", hint: "Resume and cover letter required", value: { resume: "required", coverLetter: "required" } },
];
const same = (a: ApplySettings, b: ApplySettings) => a.resume === b.resume && a.coverLetter === b.coverLetter;

/**
 * How people apply for a job: a quick choice of common set-ups, with each of resume and cover letter
 * adjustable on its own. The choice travels with the form as two hidden fields.
 */
export function ApplySettingsField({ initial }: { initial?: ApplySettings }) {
  const [value, setValue] = useState<ApplySettings>(initial ?? presets[1].value);
  return (
    <fieldset className="m-0 grid gap-2.5 rounded-xl border border-line bg-canvas p-3.5">
      <legend className="px-1 text-[12px] font-bold text-ink">How people apply</legend>
      <input type="hidden" name="applyResume" value={value.resume} /><input type="hidden" name="applyCoverLetter" value={value.coverLetter} />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Common set-ups">{presets.map((preset) => { const on = same(preset.value, value); return (
        <button key={preset.name} type="button" aria-pressed={on} title={preset.hint} onClick={() => setValue(preset.value)} className={`min-h-9 rounded-full border px-3 text-[12.5px] font-medium transition-colors ${on ? "border-pine-900 bg-pine-900 text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{preset.name}</button>
      ); })}</div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="grid gap-1.5 text-[11.5px] font-bold text-ink">Resume<Select ariaLabel="Resume" value={value.resume} onChange={(next) => setValue((current) => ({ ...current, resume: next as ApplyLevel }))} options={levels} /></div>
        <div className="grid gap-1.5 text-[11.5px] font-bold text-ink">Cover letter<Select ariaLabel="Cover letter" value={value.coverLetter} onChange={(next) => setValue((current) => ({ ...current, coverLetter: next as ApplyLevel }))} options={levels} /></div>
      </div>
      <p className="m-0 text-[11.5px] font-normal leading-4 text-muted">{value.resume === "off" && value.coverLetter === "off" ? "Easy apply: people send their name and contact details, nothing to attach." : "Resumes can be PDF or Word, up to 5 MB. A cover letter can be typed or attached."}</p>
    </fieldset>
  );
}
