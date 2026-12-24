import { useEffect, useState } from "react";
import type { ProfileDto } from "@verity/shared";
import { GENDER_LABELS } from "@/components/profile/ProfileDetailFields";
import { Pill } from "@/components/ui/Card";
import { InlineError, Modal, PageLoader } from "@/components/ui/feedback";
import { api, tp } from "@/lib/api";

interface Props {
  open: boolean;
  tenantSlug: string;
  applicationId: string;
  candidateName: string;
  onClose: () => void;
}

const EXPERIENCE_LABELS: Record<string, string> = {
  LT_2: "0–2 years",
  Y2_5: "2–5 years",
  Y6_10: "6–10 years",
  GT_10: "10+ years",
};

const NOTICE_LABELS: Record<string, string> = {
  IMMEDIATE: "Immediate",
  D15: "15 days",
  D30: "30 days",
  D60: "60 days",
  D90: "90 days",
  OVER_90: "More than 90 days",
};

const EDU_LEVEL_LABELS: Record<string, string> = {
  HIGH_SCHOOL: "High school",
  DIPLOMA: "Diploma",
  BACHELORS: "Bachelor's",
  MASTERS: "Master's",
  DOCTORATE: "Doctorate",
  OTHER: "Other",
};

const hasText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

function formatDob(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString(undefined, { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-ink break-words">{value}</dd>
    </div>
  );
}

/** Displays only the fields actually filled on the candidate's profile — no defaults, no empty labels, no merged fields. */
export function CandidateProfileViewModal({ open, tenantSlug, applicationId, candidateName, onClose }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [data, setData] = useState<{ profile: ProfileDto | null; email: string; username: string | null } | null>(null);

  useEffect(() => {
    if (!open || !applicationId) return;
    let alive = true;
    setLoading(true);
    setError(null);
    api<{ profile: ProfileDto | null; email: string; username: string | null }>(
      tp(tenantSlug, `/admin/applications/${encodeURIComponent(applicationId)}/candidate`),
    )
      .then((res) => {
        if (alive) setData(res);
      })
      .catch((e) => {
        if (alive) setError(e);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, tenantSlug, applicationId]);

  const p = data?.profile ?? null;

  const personalItems: Array<{ label: string; value: string }> = [];
  if (hasText(p?.firstName)) personalItems.push({ label: "First name", value: p.firstName.trim() });
  if (hasText(p?.lastName)) personalItems.push({ label: "Last name", value: p.lastName.trim() });
  if (hasText(data?.email)) personalItems.push({ label: "Email", value: data!.email.trim() });
  if (hasText(data?.username)) personalItems.push({ label: "Username", value: `@${data!.username.trim()}` });
  if (hasText(p?.phone)) personalItems.push({ label: "Mobile number", value: p.phone.trim() });
  if (hasText(p?.dateOfBirth)) personalItems.push({ label: "Date of birth", value: formatDob(p.dateOfBirth) });
  if (hasText(p?.gender)) personalItems.push({ label: "Gender", value: GENDER_LABELS[p.gender] || p.gender });

  const addressItems: Array<{ label: string; value: string }> = [];
  if (hasText(p?.addressLine)) addressItems.push({ label: "Address", value: p.addressLine.trim() });
  if (hasText(p?.city)) addressItems.push({ label: "City", value: p.city.trim() });
  if (hasText(p?.state)) addressItems.push({ label: "State", value: p.state.trim() });
  if (hasText(p?.country)) addressItems.push({ label: "Country", value: p.country.trim() });
  if (hasText(p?.postalCode)) addressItems.push({ label: "Postal code", value: p.postalCode.trim() });

  const experienceItems: Array<{ label: string; value: string }> = [];
  if (hasText(p?.experience)) experienceItems.push({ label: "Total experience", value: EXPERIENCE_LABELS[p.experience] || p.experience });
  if (hasText(p?.noticePeriod)) experienceItems.push({ label: "Notice period", value: NOTICE_LABELS[p.noticePeriod] || p.noticePeriod });
  if (hasText(p?.currentCompany)) experienceItems.push({ label: "Current company", value: p.currentCompany.trim() });
  if (hasText(p?.currentDesignation)) experienceItems.push({ label: "Current designation", value: p.currentDesignation.trim() });

  const skills = (p?.skills ?? []).map((s) => s.trim()).filter(Boolean);
  const education = (p?.education ?? []).filter(
    (e) => hasText(e.degree) || hasText(e.institution) || hasText(e.fieldOfStudy),
  );

  const links: Array<{ label: string; url: string }> = [];
  if (hasText(p?.linkedinUrl)) links.push({ label: "LinkedIn", url: p.linkedinUrl.trim() });
  if (hasText(p?.portfolioUrl)) links.push({ label: "Portfolio / GitHub", url: p.portfolioUrl.trim() });

  const hasAny =
    personalItems.length > 0 ||
    addressItems.length > 0 ||
    experienceItems.length > 0 ||
    skills.length > 0 ||
    education.length > 0 ||
    links.length > 0;

  return (
    <Modal open={open} onClose={onClose} title={candidateName ? `${candidateName} — Profile` : "Candidate profile"} maxWidth="max-w-2xl">
      {loading ? (
        <PageLoader />
      ) : error ? (
        <InlineError error={error} />
      ) : !hasAny ? (
        <p className="py-6 text-center text-sm text-ink-muted">No profile details filled yet.</p>
      ) : (
        <div className="space-y-6">
          {personalItems.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">Personal details</h3>
              <dl className="grid gap-4 sm:grid-cols-2">
                {personalItems.map((it) => (
                  <DetailRow key={it.label} label={it.label} value={it.value} />
                ))}
              </dl>
            </section>
          )}

          {addressItems.length > 0 && (
            <section className="space-y-3 border-t border-line-soft pt-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">Address</h3>
              <dl className="grid gap-4 sm:grid-cols-2">
                {addressItems.map((it) => (
                  <DetailRow key={it.label} label={it.label} value={it.value} />
                ))}
              </dl>
            </section>
          )}

          {education.length > 0 && (
            <section className="space-y-3 border-t border-line-soft pt-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">Education</h3>
              <div className="space-y-3">
                {education.map((edu, idx) => (
                  <div key={edu.id || idx} className="rounded-xl border border-line-soft bg-surface-muted/40 p-3.5">
                    <dl className="grid gap-3 sm:grid-cols-2">
                      {hasText(edu.level) && <DetailRow label="Level" value={EDU_LEVEL_LABELS[edu.level] || edu.level} />}
                      {hasText(edu.degree) && <DetailRow label="Degree" value={edu.degree.trim()} />}
                      {hasText(edu.fieldOfStudy) && <DetailRow label="Field of study" value={edu.fieldOfStudy.trim()} />}
                      {hasText(edu.institution) && <DetailRow label="Institution" value={edu.institution.trim()} />}
                      {hasText(edu.location) && <DetailRow label="Location" value={edu.location.trim()} />}
                      {hasText(edu.startYear) && <DetailRow label="Start year" value={edu.startYear.trim()} />}
                      {hasText(edu.endYear) && <DetailRow label="End year" value={edu.endYear.trim()} />}
                      {hasText(edu.score) && <DetailRow label="Score / GPA" value={edu.score.trim()} />}
                    </dl>
                  </div>
                ))}
              </div>
            </section>
          )}

          {(experienceItems.length > 0 || skills.length > 0) && (
            <section className="space-y-3 border-t border-line-soft pt-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">Experience &amp; skills</h3>
              {experienceItems.length > 0 && (
                <dl className="grid gap-4 sm:grid-cols-2">
                  {experienceItems.map((it) => (
                    <DetailRow key={it.label} label={it.label} value={it.value} />
                  ))}
                </dl>
              )}
              {skills.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Skills</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {skills.map((skill) => (
                      <Pill key={skill} tone="blue">{skill}</Pill>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {links.length > 0 && (
            <section className="space-y-3 border-t border-line-soft pt-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">Links</h3>
              <dl className="grid gap-4 sm:grid-cols-2">
                {links.map((l) => (
                  <div key={l.label}>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{l.label}</dt>
                    <dd className="mt-0.5 text-sm break-all">
                      <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                        {l.url}
                      </a>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}
