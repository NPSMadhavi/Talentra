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
    arrivalTime?: string | null;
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
  const [timeInputs, setTimeInputs] = useState<Record<string, string>>({});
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
      const initialTimes: Record<string, string> = {};
      list.forEach((a) => {
        const base = a.joiningDetails?.proposedDate || a.joiningDetails?.startDate || new Date(Date.now() + 14 * 86400_000).toISOString();
        initialDates[a.id] = base.slice(0, 10);
        initialTimes[a.id] = a.joiningDetails?.arrivalTime || "09:30";
      });
      setDateInputs((prev) => ({ ...initialDates, ...prev }));
      setTimeInputs((prev) => ({ ...initialTimes, ...prev }));
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    void loadState();
    const id = window.setInterval(() => {
      if (!document.hidden) void loadState();
    }, 30_000);
    return () => window.clearInterval(id);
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
          arrivalTime: timeInputs[app.id] || "09:30",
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
          arrivalTime: timeInputs[app.id] || "09:30",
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
            const isOnboarded = status === "CONFIRMED" || status === "ONBOARDED" || Boolean(app.payroll);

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
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">
                        Joining Time
                      </label>
                      <input
                        type="time"
                        value={timeInputs[app.id] || "09:30"}
                        onChange={(e) => setTimeInputs((p) => ({ ...p, [app.id]: e.target.value }))}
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
                  <div className="pt-3 border-t border-line-soft space-y-2.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">Negotiation Timeline</span>
                    <ol className="relative ml-1.5 space-y-3 border-l border-slate-200 pl-5">
                      {app.negotiations.map((n, idx) => {
                        const isAccept = n.action === "ACCEPT" || n.action === "JOINED";
                        const isCounter = n.action === "COUNTER";
                        const dotCls = isAccept
                          ? "bg-emerald-500 ring-emerald-100"
                          : isCounter
                            ? "bg-amber-500 ring-amber-100"
                            : "bg-brand ring-sky-100";
                        const badgeCls = isAccept
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : isCounter
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-sky-50 text-sky-700 border-sky-200";
                        const actionLabel = isAccept
                          ? n.action === "JOINED"
                            ? "Joined"
                            : "Accepted"
                          : isCounter
                            ? n.actor === "CANDIDATE"
                              ? "Requested another date"
                              : "Countered date"
                            : "Proposed date";
                        const formattedDate = new Date(n.proposedDate).toLocaleDateString(undefined, {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        });
                        const isLatest = idx === app.negotiations.length - 1;
                        return (
                          <li key={n.id} className="relative">
                            <span
                              className={`absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full ring-4 ${dotCls}`}
                            />
                            <div className={`flex flex-wrap items-center gap-2 ${isLatest ? "text-ink" : "text-ink-2"}`}>
                              <span className="text-xs font-bold">{n.actor === "CANDIDATE" ? "Candidate" : "HR"}</span>
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeCls}`}>
                                {actionLabel}
                              </span>
                              <span className="text-xs font-semibold text-ink">{formattedDate}</span>
                            </div>
                            {n.reason && (
                              <p className="mt-0.5 text-[11.5px] leading-snug text-ink-muted">{n.reason}</p>
                            )}
                          </li>
                        );
                      })}
                    </ol>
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
