import { zodResolver } from "@hookform/resolvers/zod";
import { ACCEPTED_RESUME_MIME, profileSchema, type ProfileDto, type ProfileInput } from "@verity/shared";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { useMe, useProfile, useRemoveProfileResume, useSaveProfile, useUploadProfileResume } from "@/api/hooks";
import {
  EducationEditor,
  GENDER_LABELS,
  PersonalDetailFields,
  ProfessionalDetailFields,
  profileFormValues,
} from "@/components/profile/ProfileDetailFields";
import { ProfileFields } from "@/pages/apply/DetailsStep";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { useToast } from "@/components/layout/Toasts";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Card";
import { ErrorState, InlineError, Modal, PageLoader } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { Briefcase, Check, Download, Eye, File, Pencil, Shield, Trash, User } from "@/components/ui/icons";
import { Avatar } from "@/components/ui/misc";
import { ResumeDocViewer } from "@/components/common/ResumeDocViewer";
import { useCurrentLocation } from "@/hooks/useCurrentLocation";

function AcademicCap({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
      <path d="M6 12v5c3 3 9 3 12 0v-5" />
    </svg>
  );
}

function downloadFile(url: string, filename: string) {
  fetch(url, { credentials: "include" })
    .then((res) => res.blob())
    .then((blob) => {
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    })
    .catch(() => window.open(url, "_blank", "noopener"));
}

type Section = "personal" | "education" | "experience";
const MAX_RESUME_BYTES = 5 * 1024 * 1024;

/** One read-only label/value pair in a section's summary. */
function Detail({ label, value, wide }: { label: string; value: ReactNode; wide?: boolean }) {
  const empty = value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs font-medium text-ink-muted">{label}</dt>
      <dd className={`mt-0.5 text-[14.5px] ${empty ? "text-ink-muted/70" : "text-ink"}`}>{empty ? "Not added" : value}</dd>
    </div>
  );
}

function SectionHeader({ icon, title, editing, onEdit }: { icon: ReactNode; title: string; editing: boolean; onEdit: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        {icon}
        <h2 className="text-[19px] font-semibold text-ink">{title}</h2>
      </div>
      {!editing && (
        <Button type="button" variant="ghost" size="sm" onClick={onEdit}>
          <Pencil size={13} /> Edit
        </Button>
      )}
    </div>
  );
}

const fmtDob = (ymd: string | null) =>
  ymd ? new Date(`${ymd}T12:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : null;

export function ProfilePage() {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const loc = useLocation();
  const me = useMe();
  const profile = useProfile(tenant.slug);
  const save = useSaveProfile(tenant.slug);
  const uploadResume = useUploadProfileResume(tenant.slug);
  const removeResume = useRemoveProfileResume(tenant.slug);
  const toast = useToast();
  const geo = useCurrentLocation(tenant.slug);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [editing, setEditing] = useState<Section | null>(null);
  const [viewResumeOpen, setViewResumeOpen] = useState(false);
  const [resumeError, setResumeError] = useState("");
  const autoLocated = useRef(false);

  const form = useForm<ProfileInput>({ resolver: zodResolver(profileSchema), mode: "onBlur", reValidateMode: "onChange" });
  const p: ProfileDto | null | undefined = profile.data?.profile;

  // Load saved values; a profile still missing its basics opens straight into editing.
  useEffect(() => {
    if (!profile.data) return;
    if (p) form.reset(profileFormValues(p));
    else {
      const [first, ...rest] = (profile.data.displayName ?? "").split(" ");
      form.reset({ firstName: first ?? "", lastName: rest.join(" "), phone: "", city: "", education: [], skills: [] });
    }
    if (!p?.phone || !p?.city) setEditing((cur) => cur ?? "personal");
  }, [profile.data]); // eslint-disable-line react-hooks/exhaustive-deps

  // While personal details are being filled in and the city is empty, suggest the current location.
  useEffect(() => {
    if (editing !== "personal" || autoLocated.current || !profile.data) return;
    if (p?.city) return;
    autoLocated.current = true;
    void geo.detect();
  }, [editing, profile.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const useMyLocation = async () => {
    const l = geo.location ?? (await geo.detect());
    if (!l) return;
    const setIfEmpty = (k: "city" | "state" | "country" | "postalCode" | "addressLine", v: string) => {
      if (v && !String(form.getValues(k) ?? "").trim()) form.setValue(k, v, { shouldDirty: true, shouldValidate: k === "city" });
    };
    setIfEmpty("city", l.city);
    setIfEmpty("state", l.state);
    setIfEmpty("country", l.country);
    setIfEmpty("postalCode", l.postalCode);
    setIfEmpty("addressLine", l.addressLine);
  };

  if (profile.isPending || me.isPending) return <PageLoader />;
  if (profile.isError) return <ErrorState error={profile.error} />;

  const apiResume = profile.data?.latestResume;
  const latestResume =
    apiResume?.name && apiResume?.url
      ? {
          filename: apiResume.name,
          url: apiResume.url,
          onProfile: apiResume.source !== "application",
          uploadedAt: `${apiResume.source === "application" ? "Sent with your latest application · " : "Uploaded "}${new Date(apiResume.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`,
        }
      : null;

  const candidateName =
    [p?.firstName, p?.lastName].filter(Boolean).join(" ") || profile.data?.displayName || me.data?.displayName || me.data?.email;

  const missing = [
    !p?.phone && "mobile number",
    !p?.city && "city",
    !p?.dateOfBirth && "date of birth",
    !p?.gender && "gender",
    !(p?.education && p.education.length > 0) && "education",
    !latestResume && "résumé",
  ].filter(Boolean) as string[];
  const welcome = new URLSearchParams(loc.search).get("welcome") === "1";

  const onSubmit = async (data: ProfileInput) => {
    try {
      await save.mutateAsync({ ...data, firstName: data.firstName.trim(), lastName: data.lastName.trim(), city: data.city.trim() });
      toast("Profile saved");
      setEditing(null);
    } catch {
      // InlineError shows save.error
    }
  };
  const onInvalid = () => toast("Some details need fixing — check the highlighted fields");
  const cancelEdit = () => {
    if (p) form.reset(profileFormValues(p));
    save.reset();
    setEditing(null);
  };

  const editBar = (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <Button type="submit" loading={save.isPending} disabled={save.isPending}>
        <Check size={14} /> {t("profile.save")}
      </Button>
      {p && (
        <Button type="button" variant="ghost" onClick={cancelEdit} disabled={save.isPending}>
          Cancel
        </Button>
      )}
    </div>
  );

  const onResumeChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setResumeError("");
    if (!file) return;
    if (!(ACCEPTED_RESUME_MIME as readonly string[]).includes(file.type) && !/\.(pdf|docx?|rtf)$/i.test(file.name)) {
      setResumeError("Choose a PDF, Word (.doc/.docx) or RTF file.");
      return;
    }
    if (file.size > MAX_RESUME_BYTES) {
      setResumeError("That file is over 5 MB. Choose a smaller one.");
      return;
    }
    try {
      await uploadResume.mutateAsync(file);
      toast("Résumé uploaded");
    } catch {
      setResumeError("Upload failed. Please try again.");
    }
  };

  const edu = p?.education ?? [];

  return (
    <>
      <div className="card flex items-center gap-5 p-6 md:p-7">
        <Avatar name={candidateName} size={64} />
        <div className="flex min-w-0 flex-col">
          <h1 className="truncate font-display text-2xl font-bold leading-tight text-ink">{candidateName || "Candidate"}</h1>
          <p className="mt-0.5 truncate text-sm text-ink-muted">
            {me.data?.email}
            {profile.data?.username ? ` · @${profile.data.username}` : ""}
          </p>
        </div>
      </div>

      {missing.length > 0 && (
        <div role="status" className="card flex items-start gap-3 border-brand/30 bg-brand/5 p-5">
          <User size={20} className="mt-0.5 shrink-0 text-brand" />
          <div>
            <p className="font-semibold text-ink">{welcome ? "Welcome! Your account is ready." : "Complete your profile"}</p>
            <p className="mt-0.5 text-sm text-ink-muted">Add your {missing.join(", ")}. Recruiters see these details when you apply.</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
          <form className="flex flex-col gap-6" noValidate onSubmit={form.handleSubmit(onSubmit, onInvalid)}>
            {/* 1. Personal details */}
            <section className="card flex flex-col gap-5 md:p-8">
              <SectionHeader
                icon={<User size={22} className="text-forest" />}
                title={t("profile.personal")}
                editing={editing === "personal"}
                onEdit={() => setEditing("personal")}
              />
              {editing === "personal" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t("profile.email")} htmlFor="pemail">
                      <Input id="pemail" value={me.data?.email ?? ""} readOnly />
                    </Field>
                    <Field label="Username" htmlFor="puser" hint="Used to sign in">
                      <Input id="puser" value={profile.data?.username ?? "—"} readOnly />
                    </Field>
                  </div>
                  <ProfileFields form={form} cityPlaceholder={geo.location?.city || undefined} />
                  <PersonalDetailFields
                    form={form}
                    location={{
                      detected: geo.location,
                      status: geo.status,
                      onUseLocation: () => void useMyLocation(),
                    }}
                  />
                  <InlineError error={save.error} />
                  {editBar}
                </>
              ) : (
                <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                  <Detail label="Name" value={[p?.firstName, p?.lastName].filter(Boolean).join(" ")} />
                  <Detail label="Email" value={me.data?.email} />
                  <Detail label="Mobile number" value={p?.phone} />
                  <Detail label="Current city" value={p?.city} />
                  <Detail label="Date of birth" value={fmtDob(p?.dateOfBirth ?? null)} />
                  <Detail label="Gender" value={p?.gender ? GENDER_LABELS[p.gender] : null} />
                  <Detail
                    label="Address"
                    wide
                    value={[p?.addressLine, p?.state, p?.country, p?.postalCode].filter(Boolean).join(", ")}
                  />
                </dl>
              )}
            </section>

            {/* 2. Education */}
            <section className="card flex flex-col gap-5 md:p-8">
              <SectionHeader
                icon={<AcademicCap size={22} className="text-forest" />}
                title="Education"
                editing={editing === "education"}
                onEdit={() => setEditing("education")}
              />
              {editing === "education" ? (
                <>
                  <p className="-mt-2 text-xs text-ink-muted">Add each qualification: school, diploma, degree or certification.</p>
                  <EducationEditor form={form} />
                  <InlineError error={save.error} />
                  {editBar}
                </>
              ) : edu.length === 0 ? (
                <p className="text-sm text-ink-muted">No qualifications added yet.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {edu.map((e, i) => (
                    <li key={e.id ?? i} className="rounded-xl border border-line-soft bg-canvas/40 p-4">
                      <p className="font-semibold text-ink">
                        {e.degree}
                        {e.fieldOfStudy ? ` · ${e.fieldOfStudy}` : ""}
                      </p>
                      <p className="text-sm text-ink-3">
                        {e.institution}
                        {e.location ? `, ${e.location}` : ""}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {e.startYear}–{e.endYear}
                        {e.score ? ` · ${e.score}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 3. Experience & skills */}
            <section className="card flex flex-col gap-5 md:p-8">
              <SectionHeader
                icon={<Briefcase size={22} className="text-forest" />}
                title="Experience & skills"
                editing={editing === "experience"}
                onEdit={() => setEditing("experience")}
              />
              {editing === "experience" ? (
                <>
                  <ProfessionalDetailFields form={form} />
                  <InlineError error={save.error} />
                  {editBar}
                </>
              ) : (
                <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                  <Detail label="Total experience" value={p?.experience ? t(`experience.${p.experience}`) : null} />
                  <Detail label="Notice period" value={p?.noticePeriod ? t(`notice.${p.noticePeriod}`) : null} />
                  <Detail label="Current company" value={p?.currentCompany} />
                  <Detail label="Current designation" value={p?.currentDesignation} />
                  <Detail
                    label="Skills"
                    wide
                    value={
                      p?.skills?.length ? (
                        <span className="flex flex-wrap gap-1.5">
                          {p.skills.map((s) => (
                            <span key={s} className="rounded-full bg-brand/10 px-2.5 py-1 text-xs font-semibold text-brand">
                              {s}
                            </span>
                          ))}
                        </span>
                      ) : null
                    }
                  />
                  <Detail label="LinkedIn" value={p?.linkedinUrl} />
                  <Detail label="Portfolio / GitHub" value={p?.portfolioUrl} />
                </dl>
              )}
            </section>
          </form>

          {/* 4. Résumé */}
          <section className="card flex flex-col gap-5 md:p-8">
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.doc,.docx,.rtf,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => void onResumeChosen(e)}
            />
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <File size={22} className="text-forest" />
                <h2 className="text-[19px] font-semibold text-ink">Résumé</h2>
              </div>
              {latestResume ? <Pill tone="teal" dot>Uploaded</Pill> : <Pill tone="gray">Not uploaded</Pill>}
            </div>
            <p className="-mt-2 text-xs text-ink-muted">
              Upload your résumé once. It’s attached to new applications automatically. PDF, Word or RTF, up to 5 MB.
            </p>

            {latestResume ? (
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-line-soft bg-canvas/50 p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-100 bg-red-50 text-red-500 shadow-xs">
                    <File size={22} />
                  </div>
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-semibold text-ink" title={latestResume.filename}>
                      {latestResume.filename}
                    </span>
                    <span className="truncate text-xs text-ink-muted">{latestResume.uploadedAt}</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button type="button" size="sm" onClick={() => setViewResumeOpen(true)}>
                    <Eye size={14} /> View
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => downloadFile(latestResume.url, latestResume.filename)}>
                    <Download size={14} /> Download
                  </Button>
                  <Button type="button" size="sm" variant="ghost" loading={uploadResume.isPending} onClick={() => fileRef.current?.click()}>
                    {latestResume.onProfile ? "Replace" : "Upload new"}
                  </Button>
                  {latestResume.onProfile && (
                    <Button type="button" size="sm" variant="danger" loading={removeResume.isPending} onClick={() => removeResume.mutate()}>
                      <Trash size={13} /> Remove
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploadResume.isPending}
                className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-line-2 bg-canvas/30 p-6 text-center hover:border-brand hover:bg-brand/5"
              >
                <File size={24} className="text-brand" />
                <span className="text-sm font-semibold text-ink">{uploadResume.isPending ? "Uploading…" : "Upload your résumé"}</span>
                <span className="text-xs text-ink-muted">PDF, Word or RTF, up to 5 MB</span>
              </button>
            )}
            {resumeError && (
              <p className="text-xs font-medium text-danger" role="alert">
                {resumeError}
              </p>
            )}
          </section>
        </div>

        <aside className="flex min-w-0 flex-[1_1_340px] flex-col gap-5">
          <div className="flex items-start gap-3 rounded-2xl border border-[#DCE5FF] bg-[#F5F8FF] p-4">
            <Shield size={20} className="mt-0.5 shrink-0 text-info-ink" />
            <p className="text-[13px] leading-relaxed text-ink-2">{t("apply.privacy")}</p>
          </div>
        </aside>
      </div>

      {latestResume && (
        <Modal open={viewResumeOpen} onClose={() => setViewResumeOpen(false)} title={latestResume.filename} subtitle="Your résumé" maxWidth="max-w-4xl">
          <div className="space-y-4">
            <ResumeDocViewer url={latestResume.url} filename={latestResume.filename} className="h-[72vh] min-h-[550px] w-full" />
            <div className="flex items-center justify-between border-t border-line pt-3">
              <Button type="button" onClick={() => downloadFile(latestResume.url, latestResume.filename)}>
                <Download size={14} /> Download
              </Button>
              <Button type="button" variant="ghost" onClick={() => setViewResumeOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
