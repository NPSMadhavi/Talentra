import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Briefcase, Calendar, Check, Search, Shield, Sparkle, User, Users } from "@/components/ui/icons";

interface CtcBreakdown {
  annualCtc: number;
  grossAnnual: number;
  grossMonthly: number;
  basicAnnual: number;
  hraAnnual: number;
  specialAllowanceAnnual: number;
  employerPfAnnual: number;
  employeePfAnnual: number;
  professionalTaxAnnual: number;
  estimatedTaxAnnual: number;
  totalDeductionsAnnual: number;
  netAnnual: number;
  netMonthly: number;
}

interface PayrollEmployee {
  id: string;
  applicationId: string;
  employeeId: string;
  fullName: string;
  email: string;
  phoneCountryCode?: string | null;
  phone?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  jobTitle: string;
  department: string;
  location: string;
  employmentType?: string;
  salaryType?: string;
  perHourCharge?: number;
  monthlySalary?: number;
  annualSalary?: number;
  joiningDate: string;
  annualCtc: number;
  ctcBreakdown: CtcBreakdown;
  verifiedDocs: Array<{ id: string; title: string; status: string; fileName?: string | null }>;
  aiPrefillMeta?: {
    trigger?: string;
    generatedAt?: string;
    model?: string;
    scope?: string;
  } | null;
  status: string;
  convertedAt: string;
}

interface EmployeeDraft {
  employeeId: string;
  fullName: string;
  email: string;
  phoneCountryCode: string;
  phone: string;
  gender: string;
  dateOfBirth: string;
  joiningDate: string;
  department: string;
  jobTitle: string;
  employmentType: string;
  salaryType: string;
  perHourCharge: number;
  monthlySalary: number;
  annualSalary: number;
}

function toDraft(e: PayrollEmployee): EmployeeDraft {
  const annual = e.annualSalary || e.annualCtc || 0;
  const monthly = e.monthlySalary || Math.round(annual / 12);
  const hourly = e.perHourCharge || Math.round((annual / 2080) * 100) / 100;
  return {
    employeeId: e.employeeId,
    fullName: e.fullName,
    email: e.email,
    phoneCountryCode: e.phoneCountryCode || "",
    phone: e.phone || "",
    gender: e.gender || "",
    dateOfBirth: e.dateOfBirth || "",
    joiningDate: e.joiningDate ? new Date(e.joiningDate).toISOString().slice(0, 10) : "",
    department: e.department || "",
    jobTitle: e.jobTitle || "",
    employmentType: e.employmentType || "Full-Time",
    salaryType: e.salaryType || "Monthly",
    perHourCharge: hourly,
    monthlySalary: monthly,
    annualSalary: annual,
  };
}

export function PayrollModule({ tenant }: { tenant: { slug: string; name: string } }) {
  const [employees, setEmployees] = useState<PayrollEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<Record<string, EmployeeDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadPayroll = async () => {
    try {
      const res = await fetch(`/api/t/${tenant.slug}/lifecycle/state`, {
        credentials: "include",
        headers: { "x-talentra-portal": "admin" },
      });
      if (res.ok) {
        const data = await res.json();
        const list: PayrollEmployee[] = Array.isArray(data.payrollEmployees) ? data.payrollEmployees : [];
        setEmployees(list);
        const nextDrafts: Record<string, EmployeeDraft> = {};
        list.forEach((e) => {
          nextDrafts[e.id] = toDraft(e);
        });
        setDrafts(nextDrafts);
      } else {
        setNotice(`Could not load HR Payroll (HTTP ${res.status}).`);
      }
    } catch {
      setNotice("Could not load HR Payroll. Check your connection.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPayroll();
  }, [tenant.slug]);

  const updateDraft = (id: string, patch: Partial<EmployeeDraft>) => {
    setDrafts((prev) => {
      const cur = prev[id];
      if (!cur) return prev;
      const next = { ...cur, ...patch };
      if (patch.annualSalary !== undefined) {
        const ann = Math.max(0, Number(patch.annualSalary) || 0);
        next.annualSalary = ann;
        next.monthlySalary = Math.round(ann / 12);
        next.perHourCharge = Math.round((ann / 2080) * 100) / 100;
      } else if (patch.monthlySalary !== undefined) {
        const mo = Math.max(0, Number(patch.monthlySalary) || 0);
        next.monthlySalary = mo;
        next.annualSalary = Math.round(mo * 12);
        next.perHourCharge = Math.round((next.annualSalary / 2080) * 100) / 100;
      } else if (patch.perHourCharge !== undefined) {
        const hr = Math.max(0, Number(patch.perHourCharge) || 0);
        next.perHourCharge = hr;
        next.annualSalary = Math.round(hr * 2080);
        next.monthlySalary = Math.round(next.annualSalary / 12);
      }
      return { ...prev, [id]: next };
    });
  };

  const handleSaveEmployee = async (emp: PayrollEmployee) => {
    const d = drafts[emp.id];
    if (!d || !d.employeeId.trim()) return;
    setSavingId(emp.id);
    try {
      const res = await fetch(`/api/t/${tenant.slug}/lifecycle/payroll/${emp.id}/employee`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1", "x-talentra-portal": "admin" },
        credentials: "include",
        body: JSON.stringify({
          ...d,
          employeeId: d.employeeId.trim(),
          status: "ACTIVE_EMPLOYEE",
        }),
      });
      if (res.ok) {
        setNotice(`Employee profile (${d.employeeId.trim()}) saved for ${d.fullName}.`);
        window.setTimeout(() => setNotice(null), 3500);
        void loadPayroll();
      } else {
        const errData = await res.json().catch(() => null);
        setNotice(`Could not save employee: ${errData?.error?.message || `HTTP ${res.status}`}`);
      }
    } catch (err) {
      setNotice(`Could not save employee: ${err instanceof Error ? err.message : "Network error"}`);
    } finally {
      setSavingId(null);
    }
  };

  const handleAiRefresh = async (emp: PayrollEmployee) => {
    setRefreshingId(emp.id);
    try {
      const res = await fetch(`/api/t/${tenant.slug}/lifecycle/payroll/${emp.applicationId}/ai-autofill`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1", "x-talentra-portal": "admin" },
        credentials: "include",
        body: JSON.stringify({ overwriteExisting: true }),
      });
      if (res.ok) {
        setNotice(`AI refreshed employee & salary fields (up through Annual Salary) for ${emp.fullName}.`);
        window.setTimeout(() => setNotice(null), 3500);
        await loadPayroll();
      } else {
        const errData = await res.json().catch(() => null);
        setNotice(`AI refresh failed: ${errData?.error?.message || `HTTP ${res.status}`}`);
      }
    } catch (err) {
      setNotice(`AI refresh failed: ${err instanceof Error ? err.message : "Network error"}`);
    } finally {
      setRefreshingId(null);
    }
  };

  const filtered = employees.filter((e) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      e.fullName.toLowerCase().includes(q) ||
      e.email.toLowerCase().includes(q) ||
      e.employeeId.toLowerCase().includes(q) ||
      e.jobTitle.toLowerCase().includes(q)
    );
  });

  const totalAnnualPayroll = employees.reduce((acc, e) => acc + (Number(e.annualSalary || e.annualCtc) || 0), 0);
  const totalMonthlyNet = employees.reduce((acc, e) => acc + (Number(e.ctcBreakdown?.netMonthly) || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">HR Payroll &amp; Employee Directory</h1>
        </div>
        <div className="relative w-full sm:w-72">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            placeholder="Search employee ID, name, role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-line bg-white pl-9 pr-3 py-2 text-xs focus:border-brand focus:outline-none"
          />
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#00A8CE]/40 bg-[#E6F7FC] px-4 py-3 text-xs font-semibold text-[#0B4F6C]">
          {notice}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block">Active Employees</span>
            <strong className="text-2xl font-extrabold text-ink mt-1 block">{employees.length}</strong>
          </div>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F7FC] text-[#008EC4]">
            <Users size={22} />
          </span>
        </Card>
        <Card className="p-5 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block">Annual Salary Commitment</span>
            <strong className="text-2xl font-extrabold text-ink mt-1 block">{totalAnnualPayroll.toLocaleString("en-US")}</strong>
          </div>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0B1F4D]/10 text-[#0B1F4D]">
            <Briefcase size={22} />
          </span>
        </Card>
        <Card className="p-5 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block">Monthly Net Disbursement</span>
            <strong className="text-2xl font-extrabold text-[#008EC4] mt-1 block">{totalMonthlyNet.toLocaleString("en-US")}</strong>
          </div>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F7FC] text-[#008EC4]">
            <Shield size={22} />
          </span>
        </Card>
      </div>

      {loading ? (
        <Card className="py-12 text-center text-xs text-ink-muted">Loading HR Payroll records...</Card>
      ) : filtered.length === 0 ? (
        <Card className="py-12 text-center space-y-2">
          <User size={28} className="mx-auto text-ink-muted" />
          <div className="text-sm font-bold text-ink">No Onboarded Employees Yet</div>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((emp) => {
            const d = drafts[emp.id] || toDraft(emp);
            const docsVerified = Array.isArray(emp.verifiedDocs)
              ? emp.verifiedDocs.filter((doc) => doc.status === "VERIFIED").length
              : 0;

            return (
              <Card key={emp.id} className="p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-base font-bold text-ink">{d.fullName}</h3>
                      <span className="rounded-full bg-[#E6F7FC] border border-[#00A8CE]/40 px-2.5 py-0.5 text-[11px] font-bold text-[#0B4F6C]">
                        ● {emp.status === "ACTIVE_EMPLOYEE" ? "Active Employee" : emp.status}
                      </span>
                      {emp.aiPrefillMeta && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                          <Sparkle size={11} />
                          AI Auto-Filled (Up to Annual Salary)
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-4 text-[11px] text-ink-2 pt-1">
                      <span className="inline-flex items-center gap-1">
                        <Calendar size={13} className="text-brand" />
                        Joined: <strong>{d.joiningDate || new Date(emp.joiningDate).toLocaleDateString()}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Check size={13} className="text-brand" />
                        Verified Docs: <strong>{docsVerified}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={refreshingId === emp.id}
                      onClick={() => void handleAiRefresh(emp)}
                      className="text-xs font-semibold"
                    >
                      <Sparkle size={13} className="mr-1 text-[#008EC4]" />
                      Re-run AI Auto-Fill
                    </Button>
                    <Button
                      size="sm"
                      loading={savingId === emp.id}
                      onClick={() => void handleSaveEmployee(emp)}
                      className="bg-[#0B1F4D] hover:bg-[#163475] text-white"
                    >
                      Save Employee
                    </Button>
                  </div>
                </div>

                {/* Create Employee Fields (Up Through Annual Salary Only) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Employee ID</label>
                    <input
                      type="text"
                      value={d.employeeId}
                      onChange={(e) => updateDraft(emp.id, { employeeId: e.target.value })}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 font-mono font-bold text-[#0B1F4D]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Employee Name</label>
                    <input
                      type="text"
                      value={d.fullName}
                      onChange={(e) => updateDraft(emp.id, { fullName: e.target.value })}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Email</label>
                    <input
                      type="email"
                      value={d.email}
                      onChange={(e) => updateDraft(emp.id, { email: e.target.value })}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Phone Number</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="+65"
                        value={d.phoneCountryCode}
                        onChange={(e) => updateDraft(emp.id, { phoneCountryCode: e.target.value })}
                        className="w-16 rounded-lg border border-line bg-white px-2 py-1.5 text-ink"
                      />
                      <input
                        type="text"
                        placeholder="Number"
                        value={d.phone}
                        onChange={(e) => updateDraft(emp.id, { phone: e.target.value })}
                        className="flex-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-ink"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Gender</label>
                    <select
                      value={d.gender}
                      onChange={(e) => updateDraft(emp.id, { gender: e.target.value })}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-ink"
                    >
                      <option value="">Select</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Date of Birth</label>
                    <input
                      type="date"
                      value={d.dateOfBirth}
                      onChange={(e) => updateDraft(emp.id, { dateOfBirth: e.target.value })}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Joining Date</label>
                    <input
                      type="date"
                      value={d.joiningDate}
                      onChange={(e) => updateDraft(emp.id, { joiningDate: e.target.value })}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Department</label>
                    <input
                      type="text"
                      value={d.department}
                      onChange={(e) => updateDraft(emp.id, { department: e.target.value })}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-ink"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Designation</label>
                    <input
                      type="text"
                      value={d.jobTitle}
                      onChange={(e) => updateDraft(emp.id, { jobTitle: e.target.value })}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Employment Type</label>
                    <select
                      value={d.employmentType}
                      onChange={(e) => updateDraft(emp.id, { employmentType: e.target.value })}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-ink"
                    >
                      <option value="Full-Time">Full-Time</option>
                      <option value="Contract">Contract</option>
                      <option value="Internship">Internship</option>
                      <option value="Part-Time">Part-Time</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Salary Type</label>
                    <select
                      value={d.salaryType}
                      onChange={(e) => updateDraft(emp.id, { salaryType: e.target.value })}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-ink"
                    >
                      <option value="Monthly">Monthly</option>
                      <option value="Salaried">Salaried</option>
                      <option value="Hourly">Hourly</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Per hour charge</label>
                    <input
                      type="number"
                      step="0.01"
                      value={d.perHourCharge}
                      onChange={(e) => updateDraft(emp.id, { perHourCharge: Number(e.target.value) })}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-ink"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Monthly Salary</label>
                    <input
                      type="number"
                      value={d.monthlySalary}
                      onChange={(e) => updateDraft(emp.id, { monthlySalary: Number(e.target.value) })}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 font-semibold text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-ink-muted mb-1">Annual Salary</label>
                    <input
                      type="number"
                      value={d.annualSalary}
                      onChange={(e) => updateDraft(emp.id, { annualSalary: Number(e.target.value) })}
                      className="w-full rounded-lg border border-[#008EC4]/40 bg-[#E6F7FC]/40 px-2.5 py-1.5 font-bold text-[#0B1F4D]"
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
