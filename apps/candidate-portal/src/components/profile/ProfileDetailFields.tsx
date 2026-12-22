import {
  EXPERIENCE_BANDS,
  GENDERS,
  NOTICE_PERIODS,
  type EducationEntry,
  type EducationLevelKey,
  type GenderKey,
  type ProfileInput,
} from "@verity/shared";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Controller, useFieldArray, type UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Field, Input, Select } from "@/components/ui/form";
import { Pin, Plus, Trash } from "@/components/ui/icons";

export type ProfileForm = UseFormReturn<ProfileInput>;

export const GENDER_LABELS: Record<GenderKey, string> = {
  MALE: "Male",
  FEMALE: "Female",
  NON_BINARY: "Non-binary",
  PREFER_NOT_TO_SAY: "Prefer not to say",
};

export const EDUCATION_LEVEL_LABELS: Record<EducationLevelKey, string> = {
  SECONDARY: "Class 10 / Secondary",
  HIGHER_SECONDARY: "Class 12 / Higher secondary",
  DIPLOMA: "Diploma",
  BACHELORS: "Bachelor’s degree",
  MASTERS: "Master’s degree",
  DOCTORATE: "Doctorate (PhD)",
  CERTIFICATION: "Certification",
  OTHER: "Other",
};

/** Degrees offered in the dropdown, grouped; the level is set from the degree automatically. */
export const DEGREE_GROUPS: { group: string; level: EducationLevelKey; degrees: string[] }[] = [
  { group: "School", level: "SECONDARY", degrees: ["Class 10 / SSC"] },
  { group: "School", level: "HIGHER_SECONDARY", degrees: ["Class 12 / Intermediate"] },
  { group: "Diploma", level: "DIPLOMA", degrees: ["Diploma", "Polytechnic Diploma", "ITI"] },
  {
    group: "Bachelor’s",
    level: "BACHELORS",
    degrees: ["B.Tech", "B.E.", "B.Sc", "B.Com", "BCA", "BBA", "B.A.", "B.Pharm", "B.Arch", "B.Des", "MBBS", "LLB"],
  },
  { group: "Master’s", level: "MASTERS", degrees: ["M.Tech", "M.E.", "M.Sc", "M.Com", "MCA", "MBA", "M.A.", "M.Pharm", "LLM"] },
  { group: "Doctorate", level: "DOCTORATE", degrees: ["Ph.D"] },
  { group: "Other", level: "CERTIFICATION", degrees: ["Professional certification"] },
  { group: "Other", level: "OTHER", degrees: ["Other"] },
];
const LEVEL_OF_DEGREE = new Map(DEGREE_GROUPS.flatMap((g) => g.degrees.map((d) => [d, g.level] as const)));
export const levelOfDegree = (degree: string): EducationLevelKey => LEVEL_OF_DEGREE.get(degree) ?? "OTHER";
const DEGREE_OPTGROUPS = Array.from(
  DEGREE_GROUPS.reduce((m, g) => m.set(g.group, [...(m.get(g.group) ?? []), ...g.degrees]), new Map<string, string[]>()),
);

export const emptyEducation = (): EducationEntry => ({
  id: `edu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  level: "OTHER",
  degree: "",
  fieldOfStudy: "",
  institution: "",
  location: "",
  startYear: "",
  endYear: "",
  score: "",
});

const req = <span className="text-danger"> *</span>;

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}

const errOf = (form: ProfileForm, k: keyof ProfileInput) => form.formState.errors[k]?.message as string | undefined;

export interface LocationAssist {
  /** Detected values used as placeholders (and to fill empty fields). */
  detected: { addressLine: string; state: string; country: string; postalCode: string } | null;
  status: "idle" | "locating" | "done" | "denied" | "failed";
  onUseLocation: () => void;
}

/** Date of birth, gender and address. */
export function PersonalDetailFields({
  form,
  required = false,
  location,
}: {
  form: ProfileForm;
  required?: boolean;
  location?: LocationAssist;
}) {
  const { register } = form;
  const today = new Date().toISOString().slice(0, 10);
  const d = location?.detected;
  return (
    <Grid>
      {location && (
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button
            type="button"
            onClick={location.onUseLocation}
            disabled={location.status === "locating"}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-[13px] font-semibold text-brand shadow-xs hover:bg-canvas disabled:opacity-60"
          >
            <Pin size={14} /> {location.status === "locating" ? "Finding your location…" : "Use my current location"}
          </button>
          <span className="text-xs text-ink-muted">
            {location.status === "denied"
              ? "Location access was blocked. Allow it in your browser, or type your address."
              : location.status === "failed"
                ? "Couldn’t find your location. Please type your address."
                : location.status === "done"
                  ? "Filled from your current location. Check it and save."
                  : "Fills your city and address from where you are now."}
          </span>
        </div>
      )}
      <Field label={<>Date of birth{required && req}</>} htmlFor="dob" error={errOf(form, "dateOfBirth")}>
        <Input id="dob" type="date" max={today} autoComplete="bday" {...register("dateOfBirth")} aria-invalid={!!errOf(form, "dateOfBirth")} />
      </Field>
      <Field label={<>Gender{required && req}</>} htmlFor="gender" error={errOf(form, "gender")}>
        <Select id="gender" {...register("gender")} aria-invalid={!!errOf(form, "gender")}>
          <option value="">Select…</option>
          {GENDERS.map((g) => (
            <option key={g} value={g}>{GENDER_LABELS[g]}</option>
          ))}
        </Select>
      </Field>
      <Field label="Address" htmlFor="addressLine" error={errOf(form, "addressLine")} className="sm:col-span-2">
        <Input id="addressLine" autoComplete="street-address" placeholder={d?.addressLine || "House / street / area"} {...register("addressLine")} />
      </Field>
      <Field label="State" htmlFor="state" error={errOf(form, "state")}>
        <Input id="state" autoComplete="address-level1" placeholder={d?.state || "e.g. Telangana"} {...register("state")} />
      </Field>
      <Field label="Country" htmlFor="country" error={errOf(form, "country")}>
        <Input id="country" autoComplete="country-name" placeholder={d?.country || "e.g. India"} {...register("country")} />
      </Field>
      <Field label="PIN / postal code" htmlFor="postalCode" error={errOf(form, "postalCode")}>
        <Input id="postalCode" autoComplete="postal-code" placeholder={d?.postalCode || "e.g. 500081"} {...register("postalCode")} />
      </Field>
    </Grid>
  );
}

/** Experience, notice period, current job, skills and links. */
export function ProfessionalDetailFields({ form }: { form: ProfileForm }) {
  const { t } = useTranslation();
  const { register, control } = form;
  return (
    <Grid>
      <Field label="Total experience" htmlFor="experience" error={errOf(form, "experience")}>
        <Select id="experience" {...register("experience", { setValueAs: (v) => v || null })}>
          <option value="">Select…</option>
          {EXPERIENCE_BANDS.map((b) => (
            <option key={b} value={b}>{t(`experience.${b}`)}</option>
          ))}
        </Select>
      </Field>
      <Field label="Notice period" htmlFor="noticePeriod" error={errOf(form, "noticePeriod")}>
        <Select id="noticePeriod" {...register("noticePeriod", { setValueAs: (v) => v || null })}>
          <option value="">Select…</option>
          {NOTICE_PERIODS.map((n) => (
            <option key={n} value={n}>{t(`notice.${n}`)}</option>
          ))}
        </Select>
      </Field>
      <Field label="Current company" htmlFor="currentCompany" hint="Leave empty if you’re a fresher" error={errOf(form, "currentCompany")}>
        <Input id="currentCompany" autoComplete="organization" {...register("currentCompany")} />
      </Field>
      <Field label="Current designation" htmlFor="currentDesignation" error={errOf(form, "currentDesignation")}>
        <Input id="currentDesignation" autoComplete="organization-title" {...register("currentDesignation")} />
      </Field>
      <Field label="Skills" htmlFor="skills" hint="Type a skill and press Enter" error={errOf(form, "skills")} className="sm:col-span-2">
        <Controller
          name="skills"
          control={control}
          render={({ field }) => <SkillsInput id="skills" value={field.value ?? []} onChange={field.onChange} />}
        />
      </Field>
      <Field label="LinkedIn profile" htmlFor="linkedinUrl" error={errOf(form, "linkedinUrl")}>
        <Input id="linkedinUrl" type="url" placeholder="https://linkedin.com/in/…" {...register("linkedinUrl")} />
      </Field>
      <Field label="Portfolio / GitHub" htmlFor="portfolioUrl" error={errOf(form, "portfolioUrl")}>
        <Input id="portfolioUrl" type="url" placeholder="https://…" {...register("portfolioUrl")} />
      </Field>
    </Grid>
  );
}

function SkillsInput({ id, value, onChange }: { id: string; value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = (raw: string) => {
    const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    const lower = new Set(value.map((v) => v.toLowerCase()));
    onChange([...value, ...parts.filter((p) => !lower.has(p.toLowerCase())).map((p) => p.slice(0, 60))].slice(0, 50));
    setDraft("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(draft);
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  return (
    <div className="flex min-h-[48px] flex-wrap items-center gap-1.5 rounded-xl border border-line-2 bg-white px-2.5 py-2 focus-within:border-brand">
      {value.map((s) => (
        <span key={s} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 text-xs font-semibold text-brand">
          {s}
          <button type="button" aria-label={`Remove ${s}`} className="cursor-pointer text-brand/70 hover:text-brand" onClick={() => onChange(value.filter((v) => v !== s))}>
            ×
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKey}
        onBlur={() => add(draft)}
        placeholder={value.length ? "" : "e.g. Python, React, AutoCAD"}
        className="min-w-[120px] flex-1 border-0 bg-transparent px-1 text-[15px] text-ink outline-none placeholder:text-ink-muted/70"
      />
    </div>
  );
}

/** Repeating list of qualifications (stored with the profile). */
export function EducationEditor({ form }: { form: ProfileForm }) {
  const { control, register, formState } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "education" as never, keyName: "key" });
  const errors = formState.errors.education as
    | (Array<Partial<Record<keyof EducationEntry, { message?: string }>> | undefined> & { message?: string; root?: { message?: string } })
    | undefined;
  const listError = errors?.message ?? errors?.root?.message;
  const thisYear = new Date().getFullYear();

  return (
    <div className="flex flex-col gap-4">
      {fields.length === 0 && (
        <div className="rounded-xl border border-dashed border-line-2 bg-canvas/40 p-5 text-center text-[13px] text-ink-muted">
          No qualifications added yet.
        </div>
      )}
      {fields.map((f, i) => {
        const e = errors?.[i];
        const name = (k: keyof EducationEntry) => `education.${i}.${k}` as const;
        return (
          <div key={(f as { key: string }).key} className="rounded-xl border border-line-soft bg-canvas/40 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-ink-2">Qualification {i + 1}</span>
              <button
                type="button"
                onClick={() => remove(i)}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
              >
                <Trash size={13} /> Remove
              </button>
            </div>
            <Grid>
              <Field label={<>Degree{req}</>} error={e?.degree?.message}>
                <Controller
                  name={name("degree")}
                  control={control}
                  render={({ field }) => {
                    const value = String(field.value ?? "");
                    const known = LEVEL_OF_DEGREE.has(value);
                    return (
                      <Select
                        value={value}
                        onBlur={field.onBlur}
                        aria-invalid={!!e?.degree}
                        onChange={(ev) => {
                          field.onChange(ev.target.value);
                          form.setValue(name("level"), levelOfDegree(ev.target.value), { shouldDirty: true });
                        }}
                      >
                        <option value="">Select degree…</option>
                        {value && !known && <option value={value}>{value}</option>}
                        {DEGREE_OPTGROUPS.map(([group, degrees]) => (
                          <optgroup key={group} label={group}>
                            {degrees.map((d) => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </optgroup>
                        ))}
                      </Select>
                    );
                  }}
                />
              </Field>
              <Field label="Field of study / specialisation" error={e?.fieldOfStudy?.message}>
                <Input placeholder="e.g. Computer Science, Chemical Engg." {...register(name("fieldOfStudy"))} />
              </Field>
              <Field label={<>School / college / university{req}</>} error={e?.institution?.message}>
                <Input {...register(name("institution"))} aria-invalid={!!e?.institution} />
              </Field>
              <Field label={<>Start year{req}</>} error={e?.startYear?.message}>
                <Input inputMode="numeric" maxLength={4} placeholder="e.g. 2018" {...register(name("startYear"))} aria-invalid={!!e?.startYear} />
              </Field>
              <Field label={<>End year (or expected){req}</>} error={e?.endYear?.message}>
                <Input inputMode="numeric" maxLength={4} placeholder={`e.g. ${thisYear}`} {...register(name("endYear"))} aria-invalid={!!e?.endYear} />
              </Field>
              <Field label="Score (CGPA / %)" error={e?.score?.message}>
                <Input placeholder="e.g. 8.2 CGPA or 78%" {...register(name("score"))} />
              </Field>
              <Field label="Location" error={e?.location?.message}>
                <Input placeholder="City, state" {...register(name("location"))} />
              </Field>
            </Grid>
          </div>
        );
      })}
      {listError && <p className="text-xs font-medium text-danger" role="alert">{listError}</p>}
      {fields.length < 10 && (
        <button
          type="button"
          onClick={() => append(emptyEducation() as never)}
          className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-[13px] font-semibold text-brand shadow-xs hover:bg-canvas"
        >
          <Plus size={14} /> Add qualification
        </button>
      )}
    </div>
  );
}

/** Profile DTO → form values (nulls become "" so inputs stay controlled). */
export function profileFormValues(p: import("@verity/shared").ProfileDto): ProfileInput {
  return {
    firstName: p.firstName,
    lastName: p.lastName,
    phone: p.phone ?? "",
    city: p.city ?? "",
    experience: p.experience ?? null,
    noticePeriod: p.noticePeriod ?? null,
    dateOfBirth: p.dateOfBirth ?? "",
    gender: p.gender ?? "",
    addressLine: p.addressLine ?? "",
    state: p.state ?? "",
    country: p.country ?? "",
    postalCode: p.postalCode ?? "",
    currentCompany: p.currentCompany ?? "",
    currentDesignation: p.currentDesignation ?? "",
    skills: p.skills ?? [],
    linkedinUrl: p.linkedinUrl ?? "",
    portfolioUrl: p.portfolioUrl ?? "",
    education: (p.education ?? []).map((e, i) => ({
      ...e,
      id: e.id ?? `edu-${i}`,
      fieldOfStudy: e.fieldOfStudy ?? "",
      location: e.location ?? "",
      score: e.score ?? "",
    })),
  };
}
