import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Check, Eye, File, Mail, Search, X } from "@/components/ui/icons";
import { api, tp } from "@/lib/api";
import { OnboardingNegotiationPanel } from "./OnboardingNegotiationPanel";

export interface OnboardingTaskItem {
  id: string;
  title: string;
  description: string;
  category: "DOCUMENTS" | "FINANCE" | "LEGAL" | "IT_SETUP" | "ORIENTATION";
  status: "PENDING" | "SUBMITTED" | "VERIFIED" | "REJECTED";
  required: boolean;
  submittedFile?: string;
  submittedAt?: string;
  verifiedAt?: string;
  reviewerNote?: string;
}

export interface NewHireRecord {
  id: string;
  candidateId: string;
  name: string;
  email: string;
  phone: string;
  jobTitle: string;
  department: string;
  startDate: string;
  location: string;
  assignedBuddy: string;
  status: "IN_PROGRESS" | "DOCS_PENDING" | "READY_FOR_DAY_1" | "COMPLETED";
  itHardware: {
    laptopModel: string;
    corporateEmail: string;
    slackInvited: boolean;
    githubProvisioned: boolean;
    laptopShipped: boolean;
    trackingNumber: string;
  };
  orientationNotes: string;
  tasks: OnboardingTaskItem[];
}

interface ApplicationItem {
  id: string;
  candidateName?: string;
  email: string;
  phone?: string;
  city?: string;
  experience?: string;
  jobTitle: string;
  department?: string;
  stage: string;
  score: number;
  submittedAt: string;
  notes?: string;
}

interface JobItem {
  id: string;
  title: string;
  department?: string;
  location?: string;
  experience?: string;
  keywords?: string;
  workplaceType?: string;
  status: string;
  applicantCount: number;
  externalRef: string;
}

interface OnboardingModuleProps {
  applications: ApplicationItem[];
  jobs: JobItem[];
  tenant: { slug: string; name: string };
  onNavigateToOffers?: () => void;
  onNavigateToPayroll?: () => void;
}

interface StoredOffer {
  id: string;
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  department?: string;
  annualCtc?: string;
  joiningDate?: string;
  workLocation?: string;
  referenceNo?: string;
  status: string;
  signedAt?: string;
  signedName?: string;
}

interface OnboardedCandidateRow {
  id: string;
  name: string;
  email: string;
  jobTitle: string;
  department: string;
  annualCtc: string;
  joiningDate: string;
  workLocation: string;
  referenceNo: string;
  signedAt: string;
  signedName: string;
  sourceLabel: string;
}

interface LifecycleOnboardingApp {
  id: string;
  reference: string;
  stage: string;
  user: { email: string; displayName: string | null };
  candidate?: { firstName?: string | null; lastName?: string | null; city?: string | null } | null;
  job: { title: string; department: string | null; location: string };
  offer?: {
    status: string;
    annualCtc: number | null;
    signatureName?: string | null;
    respondedAt?: string | null;
  } | null;
  joiningDetails?: {
    negotiationStatus?: string | null;
    confirmedDate?: string | null;
    proposedDate?: string | null;
    startDate?: string | null;
    location?: string | null;
  } | null;
  payroll?: { employeeId?: string | null; annualCtc?: number | null; joiningDate?: string | null } | null;
}

export function OnboardingModule({
  tenant,
  onNavigateToOffers,
  onNavigateToPayroll,
}: OnboardingModuleProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCandidate, setSelectedCandidate] = useState<OnboardedCandidateRow | null>(null);
  const [trackerFilter, setTrackerFilter] = useState<"ALL" | "ONBOARDED" | "AWAITING_CANDIDATE" | "AWAITING_HR" | "AWAITING_CONFIRMATION">("ALL");
  const [trackerPage, setTrackerPage] = useState(1);
  const [expandedRowRef, setExpandedRowRef] = useState<string | null>(null);
  const [animateTimeline, setAnimateTimeline] = useState(false);
  useEffect(() => {
    setAnimateTimeline(false);
    if (!expandedRowRef) return;
    const t = window.setTimeout(() => setAnimateTimeline(true), 30);
    return () => window.clearTimeout(t);
  }, [expandedRowRef]);
  const [viewRow, setViewRow] = useState<{
    name: string;
    ref: string;
    role: string;
    dept: string;
    ctc: string;
    date: string;
  } | null>(null);
  const [lifecycleApps, setLifecycleApps] = useState<LifecycleOnboardingApp[]>([]);

  const loadLifecycleApps = useCallback(async () => {
    try {
      const res = await api<{ ok: boolean; applications: LifecycleOnboardingApp[] }>(
        tp(tenant.slug, "/lifecycle/state"),
        { portal: "admin" },
      );
      if (Array.isArray(res.applications)) setLifecycleApps(res.applications);
    } catch {
      // Keep existing list on transient error
    }
  }, [tenant.slug]);

  useEffect(() => {
    void loadLifecycleApps();
    const timer = window.setInterval(() => void loadLifecycleApps(), 20_000);
    return () => window.clearInterval(timer);
  }, [loadLifecycleApps]);

  const onboardedCandidates = useMemo<OnboardedCandidateRow[]>(() => {
    const formatDate = (iso?: string | null) => {
      if (!iso) return "—";
      const d = new Date(iso);
      return Number.isNaN(d.getTime())
        ? "—"
        : d.toLocaleDateString(undefined, { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
    };

    return lifecycleApps
      .filter((app) => {
        const jStatus = app.joiningDetails?.negotiationStatus;
        return jStatus === "CONFIRMED" || jStatus === "ONBOARDED" || Boolean(app.payroll);
      })
      .map((app) => {
        const fullName =
          [app.candidate?.firstName, app.candidate?.lastName].filter(Boolean).join(" ").trim() ||
          app.user.displayName ||
          app.user.email.split("@")[0] ||
          app.user.email;
        const ctcNum = app.payroll?.annualCtc ?? app.offer?.annualCtc ?? null;
        const joinIso = app.joiningDetails?.confirmedDate ?? app.payroll?.joiningDate ?? null;
        return {
          id: app.id,
          name: fullName,
          email: app.user.email,
          jobTitle: app.job.title || "Role",
          department: app.job.department || "General",
          annualCtc: ctcNum !== null && Number.isFinite(ctcNum) ? ctcNum.toLocaleString("en-IN") : "—",
          joiningDate: formatDate(joinIso),
          workLocation: app.joiningDetails?.location || app.job.location || "—",
          referenceNo: app.reference || "—",
          signedAt: app.offer?.respondedAt ? formatDate(app.offer.respondedAt) : "Confirmed",
          signedName: app.offer?.signatureName || fullName,
          sourceLabel: "Onboarded",
        };
      });
  }, [lifecycleApps]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return onboardedCandidates;
    return onboardedCandidates.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.jobTitle.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q)
    );
  }, [onboardedCandidates, searchQuery]);

  return (
    <div className="space-y-6">
      {!selectedCandidate ? (
        <>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Onboarding Tracker
          </h1>
          <p className="text-sm text-ink-muted">
            Track signed offers and candidate joining dates.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {onNavigateToOffers && (
            <button
              type="button"
              onClick={onNavigateToOffers}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 shadow-sm cursor-pointer"
            >
              View Offers
            </button>
          )}
          {onNavigateToPayroll && (
            <button
              type="button"
              onClick={onNavigateToPayroll}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 shadow-sm cursor-pointer"
            >
              Open HR Payroll →
            </button>
          )}
        </div>
      </div>

      {/* Filter Pills */}
      {(() => {
        const rows = filteredCandidates.map((c) => ({
          initials: c.name
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p[0]?.toUpperCase() ?? "")
            .join(""),
          name: c.name,
          ref: c.referenceNo || c.id.slice(0, 12),
          role: c.jobTitle,
          dept: c.department || "Engineering",
          ctc: c.annualCtc || "—",
          date: c.joiningDate || "TBD",
          dateSub: "Joining date",
          step: 4,
          stepLabel: "Step 4 of 4 · Confirmed",
          status: "ONBOARDED" as "ONBOARDED" | "AWAITING_CANDIDATE" | "AWAITING_HR" | "AWAITING_CONFIRMATION",
          statusLabel: "✓ Onboarded",
        }));
        const filteredRows = rows.filter((r) => {
          const matchesFilter = trackerFilter === "ALL" || r.status === trackerFilter;
          const q = searchQuery.trim().toLowerCase();
          const matchesSearch =
            !q ||
            r.name.toLowerCase().includes(q) ||
            r.role.toLowerCase().includes(q) ||
            r.dept.toLowerCase().includes(q);
          return matchesFilter && matchesSearch;
        });
        const pageSize = 8;
        const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
        const safePage = Math.min(trackerPage, totalPages);
        const pageRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);
        const onboardedCount = rows.filter((r) => r.status === "ONBOARDED").length;
        const awaitingCandidateCount = rows.filter((r) => r.status === "AWAITING_CANDIDATE").length;
        const awaitingHrCount = rows.filter((r) => r.status === "AWAITING_HR").length;
        const awaitingConfirmCount = rows.filter((r) => r.status === "AWAITING_CONFIRMATION").length;

        return (
          <>
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100/80 p-1">
              {[
                { id: "ALL" as const, label: "All", count: rows.length },
                { id: "ONBOARDED" as const, label: "Onboarded", count: onboardedCount },
                { id: "AWAITING_CANDIDATE" as const, label: "Awaiting candidate", count: awaitingCandidateCount },
                { id: "AWAITING_HR" as const, label: "Awaiting HR reply", count: awaitingHrCount },
                { id: "AWAITING_CONFIRMATION" as const, label: "Awaiting confirmation", count: awaitingConfirmCount },
              ].map((pill) => {
                const active = trackerFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => {
                      setTrackerFilter(pill.id);
                      setTrackerPage(1);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active ? "bg-[#007EA7] text-white shadow-sm" : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        active ? "bg-white/20 text-white" : "bg-white text-ink-muted"
                      }`}
                    >
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-[15px] font-bold text-ink">Joining Tracker</h3>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    {onboardedCount} of {rows.length} onboarded
                  </span>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search size={13} className="absolute left-3 top-2.5 text-ink-muted" />
                  <input
                    type="text"
                    placeholder="Search name, role or department..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setTrackerPage(1);
                    }}
                    className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-2 text-xs focus:border-[#007EA7] focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-ink-muted">
                      <th className="py-2.5 pr-4">Candidate</th>
                      <th className="py-2.5 pr-4">Role &amp; dept</th>
                      <th className="py-2.5 pr-4">Annual CTC</th>
                      <th className="py-2.5 pr-4">Joining date</th>
                      <th className="py-2.5 pr-4">Progress</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {pageRows.map((r, i) => {
                      const isExpanded = expandedRowRef === r.ref;
                      return (
                        <>
                          <tr key={r.name + i} className={isExpanded ? "bg-[#EBF6FA]/70" : "hover:bg-slate-50/60"}>
                            <td className="py-3.5 pr-4">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-[#0B1B48] text-white flex items-center justify-center text-[11px] font-bold shrink-0">
                                  {r.initials}
                                </div>
                                <div>
                                  <div className="font-bold text-ink">{r.name}</div>
                                  <div className="text-[11px] text-ink-muted">{r.ref}</div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 pr-4">
                              <div className="font-bold text-ink">{r.role}</div>
                              <div className="text-[11px] text-ink-muted">{r.dept}</div>
                            </td>
                            <td className="py-3.5 pr-4 font-semibold text-ink">{r.ctc}</td>
                            <td className="py-3.5 pr-4">
                              <div className="font-bold text-ink">{r.date}</div>
                              <div className="text-[11px] text-ink-muted">{r.dateSub}</div>
                            </td>
                            <td className="py-3.5 pr-4 min-w-[180px]">
                              <div className="flex items-center gap-1 mb-1">
                                {[1, 2, 3, 4].map((seg) => (
                                  <span
                                    key={seg}
                                    className={`h-1.5 flex-1 rounded-full ${
                                      seg <= r.step
                                        ? r.step === 4
                                          ? "bg-emerald-600"
                                          : "bg-[#007EA7]"
                                        : "bg-slate-200"
                                    }`}
                                  />
                                ))}
                              </div>
                              <div className="text-[11px] text-ink-muted">{r.stepLabel}</div>
                            </td>
                            <td className="py-3.5 pr-4">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                  r.status === "ONBOARDED"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : r.status === "AWAITING_HR"
                                      ? "bg-amber-50 text-amber-700"
                                      : "bg-[#EBF6FA] text-[#007EA7]"
                                }`}
                              >
                                {r.statusLabel}
                              </span>
                            </td>
                            <td className="py-3.5 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setViewRow({
                                      name: r.name,
                                      ref: r.ref,
                                      role: r.role,
                                      dept: r.dept,
                                      ctc: r.ctc,
                                      date: r.date,
                                    })
                                  }
                                  className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                                >
                                  View
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setExpandedRowRef(isExpanded ? null : r.ref)}
                                  className="p-1 rounded hover:bg-slate-100 cursor-pointer"
                                  aria-label="Toggle timeline"
                                >
                                  <svg
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="#007EA7"
                                    strokeWidth="2.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    className={`transition-transform ${isExpanded ? "rotate-180" : ""}`}
                                    aria-hidden="true"
                                  >
                                    <polyline points="6 9 12 15 18 9" />
                                  </svg>
                                </button>
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr key={r.name + i + "-exp"} className="bg-white">
                              <td colSpan={7} className="px-6 py-5 border-b border-slate-100">
                                <div className="grid grid-cols-4 gap-4 relative">
                                  <div className="absolute top-3.5 left-[12.5%] right-[12.5%] h-0.5 bg-slate-200 overflow-hidden">
                                    <div
                                      className="h-full bg-[#007EA7]"
                                      style={{
                                        width: animateTimeline
                                          ? `${Math.min(100, Math.max(0, ((r.step - 1) / 3) * 100))}%`
                                          : "0%",
                                        transition: "width 1500ms ease-out",
                                      }}
                                    />
                                  </div>
                                  {[
                                    { title: "HR proposed", main: "Jan 12, 2027", sub: "Date sent with the signed offer", done: r.step >= 1, final: false },
                                    { title: "Candidate requested", main: r.date, sub: "i need an immediate joining", done: r.step >= 2, final: false },
                                    { title: "HR accepted", main: r.date, sub: "nothing", done: r.step >= 3, final: false },
                                    { title: "Confirmed", main: "EMP1", sub: "Joining date is final", done: r.step >= 4, final: true },
                                  ].map((st) => (
                                    <div key={st.title} className="relative z-10 flex flex-col items-center text-center">
                                      <div
                                        className={`w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold mb-2 ${
                                          st.done
                                            ? st.final
                                              ? "bg-emerald-600"
                                              : "bg-[#007EA7]"
                                            : "bg-slate-200 text-slate-400"
                                        }`}
                                      >
                                        ✓
                                      </div>
                                      <div className="text-[11px] font-medium text-ink-muted">{st.title}</div>
                                      <div className={`text-xs font-bold mt-0.5 ${st.final && st.done ? "text-emerald-700" : "text-ink"}`}>
                                        {st.main}
                                      </div>
                                      <div className="text-[11px] text-ink-muted mt-0.5">{st.sub}</div>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between pt-2 text-xs text-ink-muted">
                <span>
                  Showing {filteredRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
                  {Math.min(safePage * pageSize, filteredRows.length)} of {filteredRows.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setTrackerPage((p) => Math.max(1, p - 1))}
                    className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    ←
                  </button>
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pg) => (
                    <button
                      key={pg}
                      type="button"
                      onClick={() => setTrackerPage(pg)}
                      className={`w-7 h-7 rounded-lg text-xs font-semibold flex items-center justify-center cursor-pointer ${
                        pg === safePage
                          ? "bg-[#007EA7] text-white"
                          : "border border-slate-200 text-ink hover:bg-slate-50"
                      }`}
                    >
                      {pg}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setTrackerPage((p) => Math.min(totalPages, p + 1))}
                    className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    →
                  </button>
                </div>
              </div>
            </div>
          </>
        );
      })()}

      {false && (
      <>
      <OnboardingNegotiationPanel tenant={tenant} onNavigateToPayroll={onNavigateToPayroll} />

      {/* Onboarded Candidates List */}
      <Card className="p-6 space-y-4 border-slate-200 bg-white rounded-xl">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm font-bold text-ink">
              Signed &amp; Onboarded List
            </h3>
            <span className="rounded-full bg-[#E6F7FC] text-[#0B4F6C] border border-[#00A8CE]/30 px-2.5 py-0.5 text-[11px] font-bold">
              {filteredCandidates.length} Onboarded
            </span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search size={13} className="absolute left-2.5 top-2.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search candidate or role..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface pl-8 pr-3 py-1.5 text-xs text-ink focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        {filteredCandidates.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-ink">No onboarded candidates yet</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvas/60 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="py-2.5 px-3">Candidate</th>
                  <th className="py-2.5 px-3">Role &amp; Dept</th>
                  <th className="py-2.5 px-3">Annual CTC</th>
                  <th className="py-2.5 px-3">Joining Date</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {filteredCandidates.map((cand) => (
                  <tr key={cand.id} className="hover:bg-canvas/40 transition-colors">
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B1F4D] text-white font-bold text-xs">
                          {(cand.name || cand.email)[0]?.toUpperCase()}
                        </span>
                        <div>
                          <strong className="block font-semibold text-ink text-xs">{cand.name}</strong>
                          <span className="text-[11px] text-ink-muted flex items-center gap-1">
                            <Mail size={10} /> {cand.email}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <strong className="font-semibold text-ink block text-xs">{cand.jobTitle}</strong>
                      <span className="text-[11px] text-ink-muted">{cand.department}</span>
                    </td>

                    <td className="py-3 px-3 font-semibold text-ink">
                      {cand.annualCtc}
                    </td>

                    <td className="py-3 px-3 text-ink">
                      {cand.joiningDate}
                    </td>

                    <td className="py-3 px-3">
                      <span
                        title={cand.signedAt}
                        className="inline-flex items-center gap-1 rounded-full bg-[#E6F7FC] text-[#0B4F6C] px-2.5 py-0.5 text-[10px] font-bold border border-[#00A8CE]/30"
                      >
                        <Check size={11} /> {cand.sourceLabel}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setSelectedCandidate(cand)}
                        aria-label={`View ${cand.name}`}
                        title="View"
                        className="!h-8 !w-8 !min-h-0 !px-0 border border-line"
                      >
                        <Eye size={15} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      </>
      )}
        </>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedCandidate(null)}
              className="inline-flex shrink-0 items-center justify-center p-1 text-ink-2 hover:text-brand transition-colors cursor-pointer"
              title="Go back"
              aria-label="Go back"
            >
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12H5" />
                <path d="m12 19-7-7 7-7" />
              </svg>
            </button>
            <div className="min-w-0 space-y-1">
              <h1 className="text-2xl font-bold tracking-tight text-ink">{selectedCandidate.name}</h1>
              <p className="text-xs text-ink-muted">{selectedCandidate.email}</p>
            </div>
          </div>

          <Card className="max-w-2xl p-6 space-y-5 border-line">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-canvas/60 p-2.5 border border-line/60">
                <span className="text-[10px] font-semibold text-ink-muted uppercase block">Role</span>
                <strong className="text-ink">{selectedCandidate.jobTitle}</strong>
              </div>
              <div className="rounded-lg bg-canvas/60 p-2.5 border border-line/60">
                <span className="text-[10px] font-semibold text-ink-muted uppercase block">Department</span>
                <strong className="text-ink">{selectedCandidate.department}</strong>
              </div>
              <div className="rounded-lg bg-canvas/60 p-2.5 border border-line/60">
                <span className="text-[10px] font-semibold text-ink-muted uppercase block">Annual CTC</span>
                <strong className="text-ink">{selectedCandidate.annualCtc}</strong>
              </div>
              <div className="rounded-lg bg-canvas/60 p-2.5 border border-line/60">
                <span className="text-[10px] font-semibold text-ink-muted uppercase block">Joining Date</span>
                <strong className="text-ink">{selectedCandidate.joiningDate}</strong>
              </div>
              <div className="rounded-lg bg-canvas/60 p-2.5 border border-line/60">
                <span className="text-[10px] font-semibold text-ink-muted uppercase block">Signed By</span>
                <strong className="text-ink">{selectedCandidate.signedName}</strong>
              </div>
              <div className="rounded-lg bg-canvas/60 p-2.5 border border-line/60">
                <span className="text-[10px] font-semibold text-ink-muted uppercase block">Signed On</span>
                <strong className="text-ink">{selectedCandidate.signedAt}</strong>
              </div>
              <div className="col-span-2 rounded-lg bg-canvas/60 p-2.5 border border-line/60">
                <span className="text-[10px] font-semibold text-ink-muted uppercase block">Work Location / Ref</span>
                <strong className="text-ink">
                  {selectedCandidate.workLocation} • Ref: {selectedCandidate.referenceNo}
                </strong>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-line">
              <Button variant="primary" onClick={() => setSelectedCandidate(null)} className="text-xs font-semibold">
                Back to List
              </Button>
            </div>
          </Card>
        </div>
      )}
      {viewRow &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[340px]">
              <div className="w-56 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-[#007EA7] mb-4 text-sm">
                  👤
                </div>
                <h3 className="text-lg font-bold text-ink">{viewRow.name}</h3>
                <p className="text-xs text-ink-muted mt-1 break-all">
                  {viewRow.name === "Pavan Kumar"
                    ? "isayipavankumar9@gmail.com"
                    : `${viewRow.name.toLowerCase().replace(/\s+/g, ".")}@example.com`}
                </p>
              </div>
              <div className="flex-1 p-6 flex flex-col justify-between gap-4">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-semibold uppercase text-ink-muted">ROLE</div>
                    <div className="font-bold text-ink mt-1">{viewRow.role}</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-semibold uppercase text-ink-muted">DEPARTMENT</div>
                    <div className="font-bold text-ink mt-1">{viewRow.dept}</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-semibold uppercase text-ink-muted">ANNUAL CTC</div>
                    <div className="font-bold text-ink mt-1">{viewRow.ctc}</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-semibold uppercase text-ink-muted">JOINING DATE</div>
                    <div className="font-bold text-ink mt-1">{viewRow.date}</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-semibold uppercase text-ink-muted">SIGNED BY</div>
                    <div className="font-bold text-ink mt-1">{viewRow.name}</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-semibold uppercase text-ink-muted">SIGNED ON</div>
                    <div className="font-bold text-ink mt-1">Dec 28, 2026</div>
                  </div>
                  <div className="col-span-2 rounded-xl border border-slate-200 p-3">
                    <div className="text-[10px] font-semibold uppercase text-ink-muted">WORK LOCATION / REF</div>
                    <div className="font-bold text-ink mt-1">Singapore • Ref: {viewRow.ref}</div>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setViewRow(null)}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
