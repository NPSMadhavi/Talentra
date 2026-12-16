import { Link, useParams } from "react-router-dom";
import { useMe, useOverview } from "@/api/hooks";
import { TalentraLogo } from "@/components/layout/BrandMark";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { ErrorState, PageLoader } from "@/components/ui/feedback";
import { Check } from "@/components/ui/icons";

export function SubmittedPage() {
  const tenant = useTenantCtx();
  const { appId = "" } = useParams();
  const overview = useOverview(tenant.slug, appId);
  const me = useMe();

  let o = overview.data;
  if (!o) {
    const local = localStorage.getItem(`bh_draft_${appId}`);
    if (local) {
      try {
        const parsed = JSON.parse(local);
        o = {
          id: appId,
          reference: parsed.reference || `TAL-${appId.slice(-6).toUpperCase()}`,
          stage: "SUBMITTED",
          job: parsed.job || { title: "Role", location: "Hybrid" },
          events: [],
        } as any;
      } catch {}
    }
  }

  if (overview.isPending && !o) return <PageLoader />;
  if (overview.isError && !o) {
    return (
      <main className="mx-auto max-w-[880px] px-6 py-16">
        <ErrorState error={overview.error} />
      </main>
    );
  }
  if (!o) return <PageLoader />;

  const rawRef = String(o.reference || appId.slice(-6)).toUpperCase();
  const displayRef = rawRef.startsWith("TAL-") ? rawRef : `TAL-${rawRef.replace(/^APP-|^BRU-|^BH-/, "")}`;

  return (
    <div className="min-h-screen bg-[#f5f7f9] font-sans text-[#1d2a4a]">
      <header className="sticky top-0 z-30 border-b border-[#e3e8ef] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center px-6">
          <div className="flex items-center gap-2.5">
            <TalentraLogo height={26} />
            <span className="rounded-full bg-[#e8fbff] px-2.5 py-0.5 text-[11px] font-semibold text-[#1a77a7]">
              Careers
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[720px] px-6 py-14">
        <div className="rounded-[16px] border border-[#e3e8ef] bg-white px-6 py-12 text-center shadow-[0_1px_2px_rgba(15,27,61,0.04),0_8px_28px_rgba(15,27,61,0.06)] sm:px-10">
          <span className="mx-auto mb-5 grid h-[72px] w-[72px] place-items-center rounded-full bg-[#e6f7f1] text-[#0f7a55] shadow-[0_0_0_8px_#f1fbf7]">
            <Check size={34} />
          </span>

          <h1 className="font-display text-[26px] font-extrabold text-[#0f1b3d]">Application submitted!</h1>
          <p className="mx-auto mt-2 max-w-[460px] text-[14.5px] text-[#5d6985]">
            Thank you for applying for <strong className="text-[#0f1b3d]">{o.job.title}</strong> at {tenant.name || "Talentra AI"}.
            {me.data?.email ? ` We sent a confirmation to ${me.data.email}.` : ""}
          </p>

          <div className="mt-5 inline-block rounded-[10px] bg-[#f1f4f8] px-4 py-2 text-[13px] font-semibold text-[#0f1b3d]">
            Reference: <span className="font-mono text-[#1a77a7]">{displayRef}</span>
          </div>

          <div className="mx-auto mt-8 max-w-[460px] text-left">
            {[
              { n: "1", title: "AI Screening Review", body: "Your resume and screening answers are automatically evaluated against the role." },
              { n: "2", title: "Assessment & Interviews", body: "Shortlisted candidates receive next-step assessment invites right in the portal." },
              { n: "3", title: "Offer & Onboarding", body: "Track updates, offers, and onboarding milestones in one place." },
            ].map((s, idx, arr) => (
              <div key={s.n} className="relative flex gap-3.5 pb-5 last:pb-0">
                {idx < arr.length - 1 && (
                  <span aria-hidden className="absolute bottom-0 left-[13px] top-7 w-[2px] bg-[#e3e8ef]" />
                )}
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#eaf4f9] text-[12px] font-bold text-[#146592]">
                  {s.n}
                </span>
                <div>
                  <strong className="block text-[14px] text-[#0f1b3d]">{s.title}</strong>
                  <span className="text-[13px] text-[#5d6985]">{s.body}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {tenant.careersUrl && (
              <a
                href={tenant.careersUrl}
                className="rounded-[12px] border border-[#d3dae5] bg-white px-5 py-2.5 text-[14px] font-semibold text-[#0f1b3d] no-underline transition hover:border-[#1a77a7] hover:text-[#1a77a7]"
              >
                Back to careers
              </a>
            )}
            <Link
              to={`/${tenant.slug}/applications/${o.id}`}
              className="rounded-[12px] bg-[#1a77a7] px-6 py-2.5 text-[14px] font-semibold text-white no-underline shadow-[0_6px_16px_rgba(26,119,167,0.28)] transition hover:bg-[#146592]"
            >
              Track application →
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
