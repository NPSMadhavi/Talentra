import { zodResolver } from "@hookform/resolvers/zod";
import { profileSchema, type AuthProviderKey, type ProfileInput } from "@verity/shared";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { useMe, useProfile, useProviders, useSaveProfile, useUnlink } from "@/api/hooks";
import {
  EducationEditor,
  PersonalDetailFields,
  ProfessionalDetailFields,
  profileFormValues,
} from "@/components/profile/ProfileDetailFields";
import { ProfileFields } from "@/pages/apply/DetailsStep";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { useToast } from "@/components/layout/Toasts";
import { Button, ButtonAnchor } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Card";
import { ErrorState, InlineError, Modal, PageLoader } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { Briefcase, Check, Download, Eye, File, ProviderLogo, Shield, User } from "@/components/ui/icons";
import { Avatar } from "@/components/ui/misc";
import { ResumeDocViewer } from "@/components/common/ResumeDocViewer";
import { oidcStartUrl } from "@/lib/api";

function AcademicCap({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
      <path d="M6 12v5c3 3 9 3 12 0v-5" />
    </svg>
  );
}

function downloadFile(url: string, filename: string) {
  if (url.startsWith("data:")) {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }
  fetch(url)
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
    .catch(() => {
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });
}

export function ProfilePage() {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const loc = useLocation();
  const me = useMe();
  const providers = useProviders();
  const profile = useProfile(tenant.slug);
  const save = useSaveProfile(tenant.slug);
  const unlink = useUnlink();
  const toast = useToast();
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [viewResumeOpen, setViewResumeOpen] = useState(false);

  // Latest résumé this candidate uploaded with an application (from the server only).
  const apiResume = profile.data?.latestResume;
  const latestResume =
    apiResume?.name && apiResume?.url
      ? {
          filename: apiResume.name,
          url: apiResume.url,
          uploadedAt: `Uploaded ${new Date(apiResume.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`,
        }
      : null;

  const form = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    mode: "onBlur",
    reValidateMode: "onChange",
  });

  useEffect(() => {
    const p = profile.data?.profile;
    if (p) form.reset(profileFormValues(p));
  }, [profile.data, form]);

  if (profile.isPending || me.isPending) return <PageLoader />;
  if (profile.isError) return <ErrorState error={profile.error} />;
  const linked = new Set(me.data?.identities.map((i) => i.provider));

  // Determine candidate display name dynamically for initials & header
  const watchedFirst = form.watch("firstName");
  const watchedLast = form.watch("lastName");
  const candidateName =
    [watchedFirst, watchedLast].filter(Boolean).join(" ") ||
    [profile.data?.profile?.firstName, profile.data?.profile?.lastName].filter(Boolean).join(" ") ||
    profile.data?.displayName ||
    me.data?.displayName ||
    me.data?.email;

  // New accounts register with just a name; ask for the rest here.
  const p = profile.data?.profile;
  const missing = [
    !p?.phone && "mobile number",
    !p?.city && "city",
    !p?.dateOfBirth && "date of birth",
    !p?.gender && "gender",
    !(p?.education && p.education.length > 0) && "education",
  ].filter(Boolean) as string[];
  const welcome = new URLSearchParams(loc.search).get("welcome") === "1";

  const onSubmit = async (data: ProfileInput) => {
    try {
      await save.mutateAsync({
        ...data,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        city: data.city.trim(),
      });
      setSaveSuccess(true);
      toast("Profile updated successfully");
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch {
      // InlineError component handles save.error
    }
  };
  const onInvalid = () => toast("Some details need fixing — check the highlighted fields");

  const saveBar = (
    <div className="flex items-center gap-3 pt-2">
      <Button type="submit" loading={save.isPending} disabled={save.isPending}>
        {t("profile.save")}
      </Button>
      {saveSuccess && !form.formState.isDirty && (
        <span className="inline-flex items-center gap-1.5 text-[13px] text-ok-ink" role="status">
          <Check size={14} /> {t("profile.saved")}
        </span>
      )}
    </div>
  );

  return (
    <>
      {/* Profile Header with Dynamic User Avatar */}
      <div className="card flex items-center gap-5 p-6 md:p-7">
        <Avatar name={candidateName} size={64} />
        <div className="flex flex-col min-w-0">
          <h1 className="font-display text-2xl font-bold text-ink truncate leading-tight">
            {candidateName || "Candidate"}
          </h1>
          <p className="text-sm text-ink-muted truncate mt-0.5">
            {me.data?.email}
          </p>
        </div>
      </div>

      {missing.length > 0 && (
        <div role="status" className="card flex items-start gap-3 border-brand/30 bg-brand/5 p-5">
          <User size={20} className="mt-0.5 shrink-0 text-brand" />
          <div>
            <p className="font-semibold text-ink">{welcome ? "Welcome! Your account is ready." : "Complete your profile"}</p>
            <p className="mt-0.5 text-sm text-ink-muted">
              Add your {missing.join(", ")} below and save. Recruiters see these details when you apply.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-start gap-6">
        {/* Left Column: Personal details -> Educational details -> Latest uploaded resume */}
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
          <form className="flex flex-col gap-6" noValidate onSubmit={form.handleSubmit(onSubmit, onInvalid)}>
            {/* 1. Personal details */}
            <section className="card flex flex-col gap-5 md:p-8">
              <div className="flex items-center gap-2.5">
                <User size={22} className="text-forest" />
                <h2 className="text-[19px]">{t("profile.personal")}</h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("profile.email")} htmlFor="pemail">
                  <div className="relative">
                    <Input id="pemail" value={me.data?.email ?? ""} readOnly />
                    {me.data?.emailVerified && (
                      <Pill tone="teal" dot className="absolute right-3 top-3">
                        {t("common.verified")}
                      </Pill>
                    )}
                  </div>
                </Field>
                <Field label="Username" htmlFor="puser" hint={profile.data?.username ? "Used to sign in" : "You sign in with your email address"}>
                  <Input id="puser" value={profile.data?.username ?? "—"} readOnly />
                </Field>
              </div>
              <ProfileFields form={form} />
              <PersonalDetailFields form={form} />
              <InlineError error={save.error} />
              {saveBar}
            </section>

            {/* 2. Education */}
            <section className="card flex flex-col gap-5 md:p-8">
              <div className="flex items-center gap-2.5">
                <AcademicCap size={22} className="text-forest" />
                <h2 className="text-[19px] font-semibold text-ink">Education</h2>
              </div>
              <p className="-mt-2 text-xs text-ink-muted">Add each qualification — school, diploma, degree or certification.</p>
              <EducationEditor form={form} />
              {saveBar}
            </section>

            {/* 3. Experience & skills */}
            <section className="card flex flex-col gap-5 md:p-8">
              <div className="flex items-center gap-2.5">
                <Briefcase size={22} className="text-forest" />
                <h2 className="text-[19px] font-semibold text-ink">Experience &amp; skills</h2>
              </div>
              <ProfessionalDetailFields form={form} />
              <InlineError error={save.error} />
              {saveBar}
            </section>
          </form>

          {/* 3. Latest Uploaded Resume */}
          <section className="card flex flex-col gap-5 md:p-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <File size={22} className="text-forest" />
                <h2 className="text-[19px] font-semibold text-ink">Latest uploaded resume</h2>
              </div>
              {latestResume ? (
                <Pill tone="teal" dot>
                  Active Resume
                </Pill>
              ) : (
                <Pill tone="gray">No Resume</Pill>
              )}
            </div>

            <p className="text-xs text-ink-muted -mt-2">
              This resume is currently attached to your profile and submitted applications.
            </p>

            {latestResume ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-line-soft bg-canvas/50 p-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-500 border border-red-100 shadow-xs">
                    <File size={22} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold text-ink truncate" title={latestResume.filename}>
                      {latestResume.filename}
                    </span>
                    <span className="text-xs text-ink-muted truncate">
                      {latestResume.uploadedAt}
                    </span>
                  </div>
                </div>

                {latestResume.url && (
                  <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-auto">
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => setViewResumeOpen(true)}
                      className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2"
                    >
                      <Eye size={15} />
                      <span>View</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => downloadFile(latestResume.url, latestResume.filename)}
                      className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2"
                    >
                      <Download size={15} />
                      <span>Download</span>
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-line-2 bg-canvas/30 p-5 text-center text-xs text-ink-muted">
                No resume uploaded yet. Upload your resume when applying for a position and it will appear here.
              </div>
            )}
          </section>
        </div>

        <aside className="flex min-w-0 flex-[1_1_340px] flex-col gap-5">
          <section className="card flex flex-col gap-1">
            <h2 className="text-[19px]">{t("profile.signIn")}</h2>
            <p className="mb-2 text-[13px] text-ink-muted">{t("profile.signInBody")}</p>
            {(providers.data ?? []).map((p: AuthProviderKey) => (
              <div key={p} className="flex flex-wrap items-center gap-3 border-t border-line-soft py-3.5">
                <ProviderLogo provider={p} />
                <span className="flex-1 text-sm font-semibold">{t(`providers.${p}`)}</span>
                {linked.has(p) ? (
                  <>
                    <Pill tone="teal">{t("profile.linked")}</Pill>
                    {linked.size > 1 && <Button variant="text" loading={unlink.isPending} onClick={() => unlink.mutate(p)}>{t("profile.unlink")}</Button>}
                  </>
                ) : p !== "EMAIL" ? (
                  <ButtonAnchor href={oidcStartUrl(p, loc.pathname, true)} variant="ghost">{t("profile.link")}</ButtonAnchor>
                ) : null}
              </div>
            ))}
            <InlineError error={unlink.error} />
          </section>
          <div className="flex items-start gap-3 rounded-2xl border border-[#DCE5FF] bg-[#F5F8FF] p-4">
            <Shield size={20} className="mt-0.5 shrink-0 text-info-ink" />
            <p className="text-[13px] leading-relaxed text-ink-2">{t("apply.privacy")}</p>
          </div>
        </aside>
      </div>

      {/* Modal: View Candidate Resume */}
      {latestResume && latestResume.url && (
        <Modal
          open={viewResumeOpen}
          onClose={() => setViewResumeOpen(false)}
          title={latestResume.filename}
          subtitle="Uploaded Candidate Resume Preview"
          maxWidth="max-w-4xl"
        >
          <div className="space-y-4">
            <ResumeDocViewer
              url={latestResume.url}
              filename={latestResume.filename}
              className="w-full h-[72vh] min-h-[550px]"
            />

            <div className="flex items-center justify-between border-t border-line pt-3">
              <Button
                type="button"
                variant="primary"
                onClick={() => downloadFile(latestResume.url, latestResume.filename)}
                className="text-xs font-semibold flex items-center gap-1.5"
              >
                <Download size={14} />
                <span>Download Resume</span>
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
