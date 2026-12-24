import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Calendar, Check, Mail } from "@/components/ui/icons";
import { api, tp } from "@/lib/api";

interface NegotiationEntry {
  id: string;
  actor: string;
  action: string;
  proposedDate: string;
  reason?: string | null;
  createdAt: string;
}

interface OnboardingAppDto {
  id: string;
  reference: string;
  stage: string;
  user: { email: string; displayName?: string | null };
  job: { title: string; department?: string | null; location: string };
  onboardingTasks: Array<{ id: string; required: boolean; status: string }>;
  joiningDetails?: {
    startDate: string;
    location: string;
    negotiationStatus: string;
    proposedDate?: string | null;
    candidateRequestedDate?: string | null;
    candidateReason?: string | null;
    confirmedDate?: string | null;
  } | null;
  negotiations: NegotiationEntry[];
  payroll?: { id: string; employeeId: string; status: string } | null;
}

export function OnboardingNegotiationPanel({
  tenant,
  onNavigateToPayroll,
}: {
  tenant: { slug: string; name: string };
  onNavigateToPayroll?: () => void;
}) {
  const [apps, setApps] = useState<OnboardingAppDto[]>([]);
  const [dateInputs, setDateInputs] = useState<Record<string, string>>({});
  const [reasonInputs, setReasonInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadState = async () => {
    try {
      const data = await api<{ applications?: OnboardingAppDto[] }>(
        tp(tenant.slug, "/lifecycle/state"),
        { portal: "admin" },
      );
      const list: OnboardingAppDto[] = (Array.isArray(data.applications) ? data.applications : []).filter(
        (a: OnboardingAppDto) => {
          const reqTasks = (a.onboardingTasks || []).filter((t) => t.required);
          const allRequiredVerified = reqTasks.length > 0 && reqTasks.every((t) => t.status === "VERIFIED");
          return allRequiredVerified || Boolean(a.payroll) || a.stage === "HIRED";
        },
      );
      setApps(list);
      const initialDates: Record<string, string> = {};
      list.forEach((a) => {
        const base = a.joiningDetails?.proposedDate || a.joiningDetails?.startDate || new Date(Date.now() + 14 * 86400_000).toISOString();
        initialDates[a.id] = base.slice(0, 10);
      });
      setDateInputs((prev) => ({ ...initialDates, ...prev }));
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    void loadState();
  }, [tenant.slug]);

  const handleProposeDate = async (app: OnboardingAppDto) => {
    const joiningDate = dateInputs[app.id];
    if (!joiningDate) return;
    setBusyId(app.id);
    try {
      await api(tp(tenant.slug, `/lifecycle/onboarding/${app.id}/propose-date`), {
        method: "POST",
        json: {
          joiningDate,
          location: app.job.location,
          notes: reasonInputs[app.id] || undefined,
        },
        portal: "admin",
      });
      setNotice(`Joining date sent to ${app.user.displayName || app.user.email} via email & Candidate Portal.`);
      window.setTimeout(() => setNotice(null), 4000);
      void loadState();
    } catch {
      setNotice("Could not send joining date. Please try again.");
      window.setTimeout(() => setNotice(null), 3500);
    } finally {
      setBusyId(null);
    }
  };

  const handleHrDecision = async (app: OnboardingAppDto, action: "ACCEPT" | "COUNTER") => {
    setBusyId(app.id);
    try {
      await api(tp(tenant.slug, `/lifecycle/onboarding/${app.id}/hr-date-decision`), {
        method: "POST",
        json: {
          action,
          counterDate: action === "COUNTER" ? dateInputs[app.id] : undefined,
          reason: reasonInputs[app.id] || undefined,
        },
        portal: "admin",
      });
      setNotice(
        action === "ACCEPT"
          ? `${app.user.displayName || app.user.email} is now ONBOARDED & migrated to HR Payroll!`
          : `Counter joining date proposed and emailed to ${app.user.displayName || app.user.email}.`,
      );
      window.setTimeout(() => setNotice(null), 4500);
      void loadState();
    } catch {
      setNotice("Could not update joining date. Please try again.");
      window.setTimeout(() => setNotice(null), 3500);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card className="p-6 space-y-4 border-slate-200 bg-white rounded-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <h2 className="text-base font-bold text-ink">Joining Date Negotiation</h2>
        {onNavigateToPayroll && (
          <Button variant="ghost" size="sm" onClick={onNavigateToPayroll}>
            Open HR Payroll →
          </Button>
        )}
      </div>

      {notice && (
        <div className="rounded-xl border border-[#00A8CE]/40 bg-[#E6F7FC] px-4 py-2.5 text-xs font-semibold text-[#0B4F6C]">
          {notice}
        </div>
      )}

      {apps.length === 0 ? (
        <div className="py-6 text-center text-xs text-ink-muted">
          No candidates awaiting joining date confirmation.
        </div>
      ) : (
        <div className="space-y-3">
          {apps.map((app) => {
            const j = app.joiningDetails;
            const status = j?.negotiationStatus || "PENDING_SETUP";
            const isOnboarded = status === "ONBOARDED" || Boolean(app.payroll);

            return (
              <div key={app.id} className="rounded-xl border border-line bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-ink">{app.user.displayName || app.user.email}</div>
                    <div className="text-xs text-ink-muted">{app.job.title} • {app.reference}</div>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                      isOnboarded
                        ? "bg-[#E6F7FC] text-[#0B4F6C] border border-[#00A8CE]/40"
                        : status === "CANDIDATE_REQUESTED"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-blue-50 text-blue-700"
                    }`}
                  >
                    {isOnboarded
                      ? `Confirmed (${app.payroll?.employeeId || "Onboarded"})`
                      : status === "CANDIDATE_REQUESTED"
                      ? "Countered"
                      : status === "HR_COUNTERED"
                      ? "Countered"
                      : "Pending"}
                  </span>
                </div>

                {status === "CANDIDATE_REQUESTED" && j?.candidateRequestedDate && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                    <div>
                      <strong>Candidate Requested Date:</strong>{" "}
                      {new Date(j.candidateRequestedDate).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </div>
                    {j.candidateReason && <div><strong>Reason:</strong> {j.candidateReason}</div>}
                  </div>
                )}

                {!isOnboarded && (
                  <div className="flex flex-wrap items-end gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">
                        {status === "CANDIDATE_REQUESTED" ? "Counter Date (if countering)" : "Joining Date"}
                      </label>
                      <input
                        type="date"
                        value={dateInputs[app.id] || ""}
                        onChange={(e) => setDateInputs((p) => ({ ...p, [app.id]: e.target.value }))}
                        className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink"
                      />
                    </div>
                    <div className="flex-1 min-w-[180px]">
                      <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Note / Reason</label>
                      <input
                        type="text"
                        placeholder="Optional message to candidate"
                        value={reasonInputs[app.id] || ""}
                        onChange={(e) => setReasonInputs((p) => ({ ...p, [app.id]: e.target.value }))}
                        className="w-full rounded-lg border border-line px-3 py-1.5 text-xs"
                      />
                    </div>

                    {status === "CANDIDATE_REQUESTED" ? (
                      <>
                        <Button
                          size="sm"
                          icon={<Check size={13} />}
                          loading={busyId === app.id}
                          onClick={() => void handleHrDecision(app, "ACCEPT")}
                          className="bg-[#0B1F4D] hover:bg-[#163475] text-white"
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<Calendar size={13} />}
                          loading={busyId === app.id}
                          onClick={() => void handleHrDecision(app, "COUNTER")}
                        >
                          Set Date
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        icon={<Mail size={13} />}
                        loading={busyId === app.id}
                        onClick={() => void handleProposeDate(app)}
                      >
                        Set Date
                      </Button>
                    )}
                  </div>
                )}

                {app.negotiations?.length > 0 && (
                  <div className="pt-2 border-t border-line-soft space-y-1">
                    <span className="text-[10px] font-bold uppercase text-ink-muted">Negotiation Timeline</span>
                    <div className="flex flex-wrap gap-2">
                      {app.negotiations.map((n) => (
                        <span key={n.id} className="rounded-lg border border-line bg-canvas px-2.5 py-1 text-[11px] text-ink-2">
                          <strong>{n.actor}</strong> ({n.action}): {new Date(n.proposedDate).toLocaleDateString()}
                          {n.reason ? ` — ${n.reason}` : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
