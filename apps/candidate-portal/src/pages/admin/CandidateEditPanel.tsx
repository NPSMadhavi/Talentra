import { zodResolver } from "@hookform/resolvers/zod";
import { profileSchema, type ProfileDto, type ProfileInput } from "@verity/shared";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  EducationEditor,
  PersonalDetailFields,
  ProfessionalDetailFields,
  profileFormValues,
} from "@/components/profile/ProfileDetailFields";
import { Button } from "@/components/ui/Button";
import { InlineError, PageLoader } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { ProfileFields } from "@/pages/apply/DetailsStep";
import { api, ApiError, tp } from "@/lib/api";

interface Props {
  tenantSlug: string;
  applicationId: string;
  jobTitle: string;
  onCancel: () => void;
  onSaved: (profile: ProfileDto) => void;
}

/** Hiring team edits a candidate's full profile: contact, personal, education and experience. */
export function CandidateEditPanel({ tenantSlug, applicationId, jobTitle, onCancel, onSaved }: Props) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [account, setAccount] = useState<{ email: string; username: string | null }>({ email: "", username: null });
  const form = useForm<ProfileInput>({ resolver: zodResolver(profileSchema), mode: "onBlur" });

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api<{ profile: ProfileDto | null; email: string; username: string | null; displayName: string | null }>(
      tp(tenantSlug, `/admin/applications/${encodeURIComponent(applicationId)}/candidate`),
    )
      .then((r) => {
        if (!alive) return;
        setAccount({ email: r.email, username: r.username });
        if (r.profile) form.reset(profileFormValues(r.profile));
        else {
          const [first, ...rest] = (r.displayName ?? "").split(" ");
          form.reset({ firstName: first ?? "", lastName: rest.join(" "), phone: "", city: "", education: [], skills: [] });
        }
      })
      .catch((e) => alive && setLoadError(e))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [tenantSlug, applicationId, form]);

  const save = form.handleSubmit(async (values) => {
    setSaving(true);
    setSaveError(null);
    try {
      const r = await api<{ ok: true; profile: ProfileDto }>(
        tp(tenantSlug, `/admin/applications/${encodeURIComponent(applicationId)}/candidate`),
        { method: "PUT", json: values },
      );
      onSaved(r.profile);
    } catch (e) {
      if (e instanceof ApiError && e.fields) {
        for (const [k, msgs] of Object.entries(e.fields)) if (msgs?.[0]) form.setError(k as keyof ProfileInput, { message: msgs[0] });
      }
      setSaveError(e);
    } finally {
      setSaving(false);
    }
  });

  if (loading) return <PageLoader />;
  if (loadError) return <InlineError error={loadError} />;

  return (
    <form onSubmit={save} noValidate className="space-y-6">
      <section className="space-y-4">
        <h3 className="text-sm font-bold text-ink">Account</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Email" hint="Used for sign-in and emails; the candidate changes it themselves">
            <Input value={account.email} readOnly />
          </Field>
          <Field label="Username">
            <Input value={account.username ?? "—"} readOnly />
          </Field>
          <Field label="Applied for">
            <Input value={jobTitle} readOnly />
          </Field>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-sm font-bold text-ink">Personal details</h3>
        <ProfileFields form={form} />
        <PersonalDetailFields form={form} />
      </section>

      <section className="space-y-4">
        <h3 className="text-sm font-bold text-ink">Education</h3>
        <EducationEditor form={form} />
      </section>

      <section className="space-y-4">
        <h3 className="text-sm font-bold text-ink">Experience &amp; skills</h3>
        <ProfessionalDetailFields form={form} />
      </section>

      <InlineError error={saveError} />
      <div className="sticky bottom-0 flex justify-end gap-2 border-t border-line bg-white py-3">
        <Button variant="ghost" type="button" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={saving} disabled={saving}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
