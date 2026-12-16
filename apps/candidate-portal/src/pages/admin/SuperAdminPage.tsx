import { useCallback, useEffect, useState, type FormEvent } from "react";
import { TalentraLogo } from "@/components/layout/BrandMark";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/form";

type IconProps = { className?: string };
const SvgIcon = ({ className = "w-4 h-4", children }: IconProps & { children: React.ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {children}
  </svg>
);
const Activity = (p: IconProps) => (
  <SvgIcon {...p}><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></SvgIcon>
);
const Pencil = (p: IconProps) => (
  <SvgIcon {...p}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
  </SvgIcon>
);
const Trash2 = (p: IconProps) => (
  <SvgIcon {...p}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
  </SvgIcon>
);
const Building2 = (p: IconProps) => (
  <SvgIcon {...p}>
    <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
    <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
    <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
    <path d="M10 6h4" />
    <path d="M10 10h4" />
    <path d="M10 14h4" />
    <path d="M10 18h4" />
  </SvgIcon>
);
const CheckCircle2 = (p: IconProps) => (
  <SvgIcon {...p}><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></SvgIcon>
);
const ChevronLeft = (p: IconProps) => (
  <SvgIcon {...p}><path d="m15 18-6-6 6-6" /></SvgIcon>
);
const ChevronRight = (p: IconProps) => (
  <SvgIcon {...p}><path d="m9 18 6-6-6-6" /></SvgIcon>
);
const Database = (p: IconProps) => (
  <SvgIcon {...p}>
    <ellipse cx="12" cy="5" rx="9" ry="3" />
    <path d="M3 5v14a9 3 0 0 0 18 0V5" />
    <path d="M3 12a9 3 0 0 0 18 0" />
  </SvgIcon>
);
const ExternalLink = (p: IconProps) => (
  <SvgIcon {...p}>
    <path d="M15 3h6v6" />
    <path d="M10 14 21 3" />
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </SvgIcon>
);
const FileText = (p: IconProps) => (
  <SvgIcon {...p}>
    <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" x2="8" y1="13" y2="13" />
    <line x1="16" x2="8" y1="17" y2="17" />
    <line x1="10" x2="8" y1="9" y2="9" />
  </SvgIcon>
);
const KeyRound = (p: IconProps) => (
  <SvgIcon {...p}>
    <path d="M2 18v3c0 .6.4 1 1 1h4v-3h3v-3h2l1.4-1.4a6.5 6.5 0 1 0-4-4Z" />
    <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />
  </SvgIcon>
);
const LayoutDashboard = (p: IconProps) => (
  <SvgIcon {...p}>
    <rect width="7" height="9" x="3" y="3" rx="1" />
    <rect width="7" height="5" x="14" y="3" rx="1" />
    <rect width="7" height="9" x="14" y="12" rx="1" />
    <rect width="7" height="5" x="3" y="16" rx="1" />
  </SvgIcon>
);
const LogOut = (p: IconProps) => (
  <SvgIcon {...p}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" x2="9" y1="12" y2="12" />
  </SvgIcon>
);
const PauseCircle = (p: IconProps) => (
  <SvgIcon {...p}>
    <circle cx="12" cy="12" r="10" />
    <line x1="10" x2="10" y1="15" y2="9" />
    <line x1="14" x2="14" y1="15" y2="9" />
  </SvgIcon>
);
const PlayCircle = (p: IconProps) => (
  <SvgIcon {...p}>
    <circle cx="12" cy="12" r="10" />
    <polygon points="10 8 16 12 10 16 10 8" />
  </SvgIcon>
);
const Plus = (p: IconProps) => (
  <SvgIcon {...p}><path d="M5 12h14" /><path d="M12 5v14" /></SvgIcon>
);
const RefreshCw = (p: IconProps) => (
  <SvgIcon {...p}>
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M8 16H3v5" />
  </SvgIcon>
);
const Search = (p: IconProps) => (
  <SvgIcon {...p}>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </SvgIcon>
);
const ShieldCheck = (p: IconProps) => (
  <SvgIcon {...p}>
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    <path d="m9 12 2 2 4-4" />
  </SvgIcon>
);
const UserPlus = (p: IconProps) => (
  <SvgIcon {...p}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <line x1="19" x2="19" y1="8" y2="14" />
    <line x1="22" x2="16" y1="11" y2="11" />
  </SvgIcon>
);
const X = (p: IconProps) => (
  <SvgIcon {...p}><path d="M18 6 6 18" /><path d="m6 6 12 12" /></SvgIcon>
);

type CompanyStatus = "ACTIVE" | "SUSPENDED" | "TRIAL" | "ARCHIVED";
type NavTab = "overview" | "companies" | "super-admins" | "audit-logs";

interface SuperAdminUser {
  id: string;
  email: string;
  name: string;
  isActive?: boolean;
  createdAt?: string;
}

interface CompanyRow {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  status: CompanyStatus;
  dbName: string;
  primaryAdminEmail: string;
  plan: string;
  maxAdmins: number;
  maxJobs: number;
  createdAt: string;
  updatedAt: string;
}

interface AuditLogRow {
  id: string;
  action: string;
  createdAt: string;
  metadata?: Record<string, unknown> | null;
  superAdmin?: { email: string; name: string } | null;
  company?: { name: string; slug: string } | null;
}

interface HealthResult {
  healthy: boolean;
  latencyMs: number;
  error?: string;
}

const API_BASE = "/api/super-admin";

async function saFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method || "GET").toUpperCase();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(method !== "GET" ? { "x-verity-csrf": "1" } : {}),
    ...((init?.headers as Record<string, string>) || {}),
  };
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...init,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errObj = data?.error;
    const msg =
      typeof errObj === "object" && errObj !== null
        ? errObj.message || errObj.code
        : data?.message || (typeof errObj === "string" ? errObj : undefined);
    throw new Error(msg || `Request failed (${res.status})`);
  }
  return data as T;
}

const STATUS_BADGE: Record<CompanyStatus, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  TRIAL: "bg-sky-50 text-sky-700 border-sky-200",
  SUSPENDED: "bg-amber-50 text-amber-700 border-amber-200",
  ARCHIVED: "bg-slate-100 text-slate-600 border-slate-200",
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return "SA";
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

export function SuperAdminPage() {
  const [authLoading, setAuthLoading] = useState(true);
  const [superAdmin, setSuperAdmin] = useState<SuperAdminUser | null>(null);

  // Login state (matches /admin login UX)
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  // Sidebar & navigation
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [companySearch, setCompanySearch] = useState("");
  const [auditSearch, setAuditSearch] = useState("");

  // Dashboard data
  const [companies, setCompanies] = useState<CompanyRow[]>([]);
  const [superAdmins, setSuperAdmins] = useState<SuperAdminUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [healthMap, setHealthMap] = useState<Record<string, HealthResult>>({});
  const [busyCompanyId, setBusyCompanyId] = useState<string | null>(null);
  const [busySaId, setBusySaId] = useState<string | null>(null);

  // Create Company + First Admin modal
  const [showCreateCompanyModal, setShowCreateCompanyModal] = useState(false);
  const [creatingCompany, setCreatingCompany] = useState(false);
  const [createCompanyError, setCreateCompanyError] = useState<string | null>(null);
  const [slugEdited, setSlugEdited] = useState(false);
  const [formName, setFormName] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formAdminName, setFormAdminName] = useState("");
  const [formAdminEmail, setFormAdminEmail] = useState("");
  const [formTempPassword, setFormTempPassword] = useState("Welcome@123");
  const [showFormTempPassword, setShowFormTempPassword] = useState(false);
  const [formPlan, setFormPlan] = useState("ENTERPRISE");
  const [formStatus, setFormStatus] = useState<"ACTIVE" | "TRIAL">("ACTIVE");
  const [formMaxAdmins, setFormMaxAdmins] = useState(25);
  const [formMaxJobs, setFormMaxJobs] = useState(100);

  // Add Super Admin modal
  const [showAddSuperAdminModal, setShowAddSuperAdminModal] = useState(false);
  const [creatingSuperAdmin, setCreatingSuperAdmin] = useState(false);
  const [addSaError, setAddSaError] = useState<string | null>(null);
  const [saName, setSaName] = useState("");
  const [saEmail, setSaEmail] = useState("");
  const [saPassword, setSaPassword] = useState("");
  const [showSaPassword, setShowSaPassword] = useState(false);

  // Reset Primary Admin Password modal
  const [resetTarget, setResetTarget] = useState<CompanyRow | null>(null);
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [resetBusy, setResetBusy] = useState(false);

  // Edit Company modal
  const [editCompany, setEditCompany] = useState<CompanyRow | null>(null);
  const [editCompanyForm, setEditCompanyForm] = useState({
    name: "",
    slug: "",
    dbName: "",
    plan: "ENTERPRISE",
    status: "ACTIVE",
    primaryAdminEmail: "",
    maxAdmins: 25,
    maxJobs: 100,
  });
  const [editCompanyBusy, setEditCompanyBusy] = useState(false);

  // Delete Company modal
  const [deleteCompanyTarget, setDeleteCompanyTarget] = useState<CompanyRow | null>(null);
  const [dropCompanyDb, setDropCompanyDb] = useState(false);
  const [deleteCompanyBusy, setDeleteCompanyBusy] = useState(false);

  // Edit Super Admin modal
  const [editSa, setEditSa] = useState<SuperAdminUser | null>(null);
  const [editSaForm, setEditSaForm] = useState({ name: "", email: "", newPassword: "", isActive: true });
  const [editSaBusy, setEditSaBusy] = useState(false);

  // Delete Super Admin modal
  const [deleteSaTarget, setDeleteSaTarget] = useState<SuperAdminUser | null>(null);
  const [deleteSaBusy, setDeleteSaBusy] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoadingData(true);
    setBannerError(null);
    try {
      const [companyData, saData] = await Promise.all([
        saFetch<{ companies: CompanyRow[]; auditLogs: AuditLogRow[] }>("/companies"),
        saFetch<{ superAdmins: SuperAdminUser[] }>("/super-admins"),
      ]);
      setCompanies(companyData.companies || []);
      setAuditLogs(companyData.auditLogs || []);
      setSuperAdmins(saData.superAdmins || []);
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Failed to load control plane data.");
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    saFetch<{ superAdmin: SuperAdminUser | null }>("/me")
      .then((res) => {
        if (!mounted) return;
        setSuperAdmin(res.superAdmin);
        if (res.superAdmin) {
          void loadDashboard();
        }
      })
      .catch(() => {
        if (mounted) setSuperAdmin(null);
      })
      .finally(() => {
        if (mounted) setAuthLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [loadDashboard]);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await saFetch<{ superAdmin: SuperAdminUser }>("/login", {
        method: "POST",
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setSuperAdmin(res.superAdmin);
      setLoginPassword("");
      await loadDashboard();
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : "Invalid Super Admin credentials.");
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLogout() {
    await saFetch("/logout", { method: "POST" }).catch(() => undefined);
    setSuperAdmin(null);
    setCompanies([]);
    setSuperAdmins([]);
    setAuditLogs([]);
  }

  async function handleCreateCompany(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreatingCompany(true);
    setCreateCompanyError(null);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const res = await saFetch<{ company: CompanyRow }>("/companies", {
        method: "POST",
        body: JSON.stringify({
          name: formName,
          slug: formSlug,
          primaryAdminName: formAdminName || `${formName} Admin`,
          primaryAdminEmail: formAdminEmail,
          tempPassword: formTempPassword,
          plan: formPlan,
          status: formStatus,
          maxAdmins: Number(formMaxAdmins) || 25,
          maxJobs: Number(formMaxJobs) || 100,
        }),
      });
      setBannerSuccess(
        `Provisioned isolated database "${res.company.dbName}" for ${res.company.name} (/${res.company.slug}) and created primary admin ${res.company.primaryAdminEmail}.`,
      );
      setShowCreateCompanyModal(false);
      setFormName("");
      setFormSlug("");
      setSlugEdited(false);
      setFormAdminName("");
      setFormAdminEmail("");
      setFormTempPassword("Welcome@123");
      setFormPlan("ENTERPRISE");
      setFormStatus("ACTIVE");
      await loadDashboard();
    } catch (err: unknown) {
      setCreateCompanyError(err instanceof Error ? err.message : "Failed to provision company database.");
    } finally {
      setCreatingCompany(false);
    }
  }

  async function handleCreateSuperAdmin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreatingSuperAdmin(true);
    setAddSaError(null);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const res = await saFetch<{ superAdmin: SuperAdminUser }>("/super-admins", {
        method: "POST",
        body: JSON.stringify({
          name: saName,
          email: saEmail,
          password: saPassword,
        }),
      });
      setBannerSuccess(`Created Super Admin account for ${res.superAdmin.name} (${res.superAdmin.email}).`);
      setShowAddSuperAdminModal(false);
      setSaName("");
      setSaEmail("");
      setSaPassword("");
      await loadDashboard();
    } catch (err: unknown) {
      setAddSaError(err instanceof Error ? err.message : "Failed to create Super Admin.");
    } finally {
      setCreatingSuperAdmin(false);
    }
  }

  async function handleToggleSuperAdminStatus(target: SuperAdminUser) {
    setBusySaId(target.id);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const nextActive = !target.isActive;
      await saFetch(`/super-admins/${target.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: nextActive }),
      });
      setBannerSuccess(`${target.email} is now ${nextActive ? "active" : "inactive"}.`);
      await loadDashboard();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Failed to update Super Admin status.");
    } finally {
      setBusySaId(null);
    }
  }

  async function handleStatusChange(company: CompanyRow, status: CompanyStatus) {
    setBusyCompanyId(company.id);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await saFetch(`/companies/${company.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setBannerSuccess(`${company.name} status updated to ${status}.`);
      await loadDashboard();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Status update failed.");
    } finally {
      setBusyCompanyId(null);
    }
  }

  async function handleHealthCheck(company: CompanyRow) {
    setBusyCompanyId(company.id);
    try {
      const res = await saFetch<HealthResult & { dbName: string }>(`/companies/${company.id}/health`);
      setHealthMap((prev) => ({
        ...prev,
        [company.id]: { healthy: res.healthy, latencyMs: res.latencyMs, error: res.error },
      }));
    } catch (err: unknown) {
      setHealthMap((prev) => ({
        ...prev,
        [company.id]: {
          healthy: false,
          latencyMs: 0,
          error: err instanceof Error ? err.message : "Check failed",
        },
      }));
    } finally {
      setBusyCompanyId(null);
    }
  }

  async function handleResetAdminPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resetTarget) return;
    setResetBusy(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const res = await saFetch<{ adminEmail?: string }>(`/companies/${resetTarget.id}/reset-admin-password`, {
        method: "POST",
        body: JSON.stringify({ newPassword: newAdminPassword }),
      });
      setBannerSuccess(
        `Password reset for primary admin ${res.adminEmail || resetTarget.primaryAdminEmail} (${resetTarget.name}).`,
      );
      setResetTarget(null);
      setNewAdminPassword("");
      await loadDashboard();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Failed to reset admin password.");
    } finally {
      setResetBusy(false);
    }
  }

  function openEditCompany(c: CompanyRow) {
    setEditCompany(c);
    setEditCompanyForm({
      name: c.name,
      slug: c.slug,
      dbName: c.dbName,
      plan: c.plan || "ENTERPRISE",
      status: c.status,
      primaryAdminEmail: c.primaryAdminEmail,
      maxAdmins: c.maxAdmins || 25,
      maxJobs: c.maxJobs || 100,
    });
  }

  async function handleUpdateCompany(e: FormEvent) {
    e.preventDefault();
    if (!editCompany) return;
    setEditCompanyBusy(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await saFetch(`/companies/${editCompany.id}`, {
        method: "PATCH",
        body: JSON.stringify(editCompanyForm),
      });
      setBannerSuccess(`Updated company "${editCompanyForm.name}".`);
      setEditCompany(null);
      await loadDashboard();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Failed to update company.");
    } finally {
      setEditCompanyBusy(false);
    }
  }

  async function handleDeleteCompany() {
    if (!deleteCompanyTarget) return;
    setDeleteCompanyBusy(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await saFetch(`/companies/${deleteCompanyTarget.id}?dropDatabase=${dropCompanyDb ? "true" : "false"}`, {
        method: "DELETE",
      });
      setBannerSuccess(
        dropCompanyDb
          ? `Deleted "${deleteCompanyTarget.name}" and dropped database "${deleteCompanyTarget.dbName}".`
          : `Removed "${deleteCompanyTarget.name}" from the control plane (database preserved).`,
      );
      setDeleteCompanyTarget(null);
      setDropCompanyDb(false);
      await loadDashboard();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Failed to delete company.");
    } finally {
      setDeleteCompanyBusy(false);
    }
  }

  function openEditSuperAdmin(sa: SuperAdminUser) {
    setEditSa(sa);
    setEditSaForm({
      name: sa.name,
      email: sa.email,
      newPassword: "",
      isActive: sa.isActive !== false,
    });
  }

  async function handleUpdateSuperAdmin(e: FormEvent) {
    e.preventDefault();
    if (!editSa) return;
    setEditSaBusy(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await saFetch(`/super-admins/${editSa.id}`, {
        method: "PATCH",
        body: JSON.stringify(editSaForm),
      });
      setBannerSuccess(`Updated Super Admin "${editSaForm.name}".`);
      setEditSa(null);
      await loadDashboard();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Failed to update Super Admin.");
    } finally {
      setEditSaBusy(false);
    }
  }

  async function handleDeleteSuperAdmin() {
    if (!deleteSaTarget) return;
    setDeleteSaBusy(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await saFetch(`/super-admins/${deleteSaTarget.id}`, { method: "DELETE" });
      setBannerSuccess(`Deleted Super Admin "${deleteSaTarget.email}".`);
      setDeleteSaTarget(null);
      await loadDashboard();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "Failed to delete Super Admin.");
    } finally {
      setDeleteSaBusy(false);
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="flex items-center gap-3 text-[#697b75] text-sm font-medium">
          <RefreshCw className="w-4 h-4 animate-spin text-[#007EA7]" />
          Loading Control Plane...
        </div>
      </div>
    );
  }

  // Super Admin Login Screen — matches /admin (AdminLoginPage) styling & controls
  if (!superAdmin) {
    return (
      <div className="relative isolate flex min-h-screen flex-col overflow-hidden bg-white text-ink">
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-[560px] w-[min(700px,100vw)] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(ellipse_at_center,rgba(0,153,198,0.18)_0%,rgba(11,27,72,0.08)_50%,transparent_72%)]"
          aria-hidden="true"
        />
        <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
          <section className="w-full max-w-[405px] rounded-[22px] border border-white/80 bg-white/85 px-6 py-8 shadow-[0_24px_70px_rgba(11,27,72,0.12)] backdrop-blur-xl sm:px-8 sm:py-9">
            <div className="flex justify-center">
              <TalentraLogo height={34} />
            </div>
            <h1 className="mt-5 text-center font-display text-[23px] font-bold tracking-tight text-[#172a25]">
              Super Admin Sign In
            </h1>
            <p className="mx-auto mt-2 max-w-[340px] text-center text-sm leading-relaxed text-[#697b75]">
              Enter your super administrator credentials to access the multi-tenant control plane.
            </p>

            <form className="mt-7 flex flex-col gap-4" onSubmit={handleLogin}>
              <Field label="SUPER ADMIN EMAIL" htmlFor="super-admin-email">
                <Input
                  id="super-admin-email"
                  type="email"
                  name="email"
                  autoComplete="username"
                  placeholder="superadmin@talentra.sg"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  required
                />
              </Field>
              <Field label="PASSWORD" htmlFor="super-admin-password">
                <div className="relative">
                  <Input
                    id="super-admin-password"
                    type={showLoginPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="pr-16"
                    required
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-3 text-xs font-semibold text-[#687771] hover:text-[#007EA7]"
                    onClick={() => setShowLoginPassword((visible) => !visible)}
                    aria-label={showLoginPassword ? "Hide password" : "Show password"}
                  >
                    {showLoginPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </Field>

              {loginError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {loginError}
                </div>
              )}

              <Button
                type="submit"
                block
                size="lg"
                loading={loginBusy}
                className="mt-1 rounded-[11px] bg-[#007EA7] shadow-[0_8px_16px_rgba(0,126,167,0.22)] hover:bg-[#0B1B48]"
              >
                Sign In as Super Admin
              </Button>
            </form>
          </section>
        </main>
        <footer className="relative z-10 px-4 pb-7 text-center text-xs text-[#71817b]">
          © {new Date().getFullYear()} Talentra AI · Multi-Tenant Control Plane
        </footer>
      </div>
    );
  }

  const activeCompanies = companies.filter((c) => c.status === "ACTIVE").length;
  const trialCompanies = companies.filter((c) => c.status === "TRIAL").length;
  const suspendedCompanies = companies.filter((c) => c.status === "SUSPENDED").length;
  const activeSuperAdmins = superAdmins.filter((s) => s.isActive !== false).length;

  const filteredCompanies = companies.filter((c) => {
    const q = companySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.slug.toLowerCase().includes(q) ||
      c.dbName.toLowerCase().includes(q) ||
      c.primaryAdminEmail.toLowerCase().includes(q)
    );
  });

  const filteredAuditLogs = auditLogs.filter((log) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      log.action.toLowerCase().includes(q) ||
      (log.company?.name || "").toLowerCase().includes(q) ||
      (log.company?.slug || "").toLowerCase().includes(q) ||
      (log.superAdmin?.email || "").toLowerCase().includes(q)
    );
  });

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: "overview", label: "Overview", icon: <LayoutDashboard className="w-[17px] h-[17px]" /> },
    { id: "companies", label: "Companies", icon: <Building2 className="w-[17px] h-[17px]" />, badge: companies.length },
    {
      id: "super-admins",
      label: "Super Admins",
      icon: <ShieldCheck className="w-[17px] h-[17px]" />,
      badge: superAdmins.length,
    },
    { id: "audit-logs", label: "Audit Logs", icon: <FileText className="w-[17px] h-[17px]" />, badge: auditLogs.length },
  ];

  const pageTitle: Record<NavTab, string> = {
    overview: "Control Plane Overview",
    companies: "Company Tenants & Databases",
    "super-admins": "Super Administrators",
    "audit-logs": "Control Plane Audit Logs",
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#F4F7FA] text-slate-900">
      {/* Left Sidebar Rail */}
      <aside
        className={`flex h-screen shrink-0 border-r border-slate-200 bg-white flex-col justify-between px-3 py-4 shadow-sm transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-y-auto overflow-x-hidden ${
          sidebarOpen ? "w-60 xl:w-64" : "w-[72px]"
        }`}
      >
        <div className="space-y-6">
          {/* Brand Header */}
          <div className="flex items-center justify-between pl-1.5 pt-1">
            {sidebarOpen ? (
              <div className="min-w-0 space-y-1">
                <TalentraLogo height={28} />
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Super Admin Control Plane
                </div>
              </div>
            ) : (
              <div
                title="Talentra AI Super Admin"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#0B1B48] text-[#00A8C8] font-bold text-sm shadow-xs mx-auto"
              >
                T
              </div>
            )}
          </div>

          {/* Primary Nav */}
          <nav className="space-y-1" aria-label="Super Admin navigation">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  title={!sidebarOpen ? item.label : undefined}
                  className={`w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-[#0B1B48] text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-[#0B1B48]"
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className={isActive ? "text-[#38BDF8]" : "text-slate-400"}>{item.icon}</span>
                    {sidebarOpen && <span className="truncate">{item.label}</span>}
                  </span>
                  {sidebarOpen && typeof item.badge === "number" && (
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isActive ? "bg-white/15 text-white" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Quick Actions in Sidebar */}
          {sidebarOpen && (
            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Provisioning
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreateCompanyError(null);
                  setShowCreateCompanyModal(true);
                }}
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#007EA7] bg-[#007EA7]/8 hover:bg-[#007EA7]/15 transition"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>New Company + Admin</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddSaError(null);
                  setShowAddSuperAdminModal(true);
                }}
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
              >
                <UserPlus className="w-4 h-4 shrink-0 text-slate-500" />
                <span>Add Super Admin</span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom User & Collapse Controls */}
        <div className="space-y-2 pt-4 border-t border-slate-100">
          {sidebarOpen ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 border border-slate-200/70 px-2.5 py-2">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#0B1B48] text-white text-xs font-bold">
                {getInitials(superAdmin.name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-800">{superAdmin.name}</div>
                <div className="truncate text-[11px] text-slate-500">{superAdmin.email}</div>
              </div>
            </div>
          ) : (
            <div
              title={`${superAdmin.name} (${superAdmin.email})`}
              className="mx-auto grid h-9 w-9 place-items-center rounded-lg bg-[#0B1B48] text-white text-xs font-bold"
            >
              {getInitials(superAdmin.name)}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 px-2.5 py-2 text-xs font-medium text-slate-600 transition`}
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              {sidebarOpen && <span>Sign Out</span>}
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen((open) => !open)}
              title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 p-2 text-slate-500 transition"
            >
              {sidebarOpen ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden">
        {/* Top Bar */}
        <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-base font-bold text-[#0B1B48] truncate">{pageTitle[activeTab]}</h1>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              <Database className="w-3 h-3 text-[#007EA7]" />
              Master DB
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadDashboard()}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {activeTab === "super-admins" ? (
              <button
                type="button"
                onClick={() => {
                  setAddSaError(null);
                  setShowAddSuperAdminModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white text-xs font-semibold shadow-xs transition"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add Super Admin
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCreateCompanyError(null);
                  setShowCreateCompanyModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white text-xs font-semibold shadow-xs transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Company &amp; Admin
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Global Banners */}
          {bannerError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center justify-between gap-3">
              <span>{bannerError}</span>
              <button type="button" onClick={() => setBannerError(null)} className="text-rose-600 hover:text-rose-900">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {bannerSuccess && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center justify-between gap-3">
              <span>{bannerSuccess}</span>
              <button
                type="button"
                onClick={() => setBannerSuccess(null)}
                className="text-emerald-600 hover:text-emerald-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* OVERVIEW TAB */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Companies</div>
                    <div className="text-2xl font-bold text-[#0B1B48] mt-1">{companies.length}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{trialCompanies} on trial</div>
                  </div>
                  <Building2 className="w-8 h-8 text-[#007EA7]/75" />
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Active Tenants</div>
                    <div className="text-2xl font-bold text-emerald-700 mt-1">{activeCompanies}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Isolated DBs online</div>
                  </div>
                  <CheckCircle2 className="w-8 h-8 text-emerald-500/80" />
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Suspended</div>
                    <div className="text-2xl font-bold text-amber-700 mt-1">{suspendedCompanies}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Access blocked</div>
                  </div>
                  <PauseCircle className="w-8 h-8 text-amber-500/80" />
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Super Admins</div>
                    <div className="text-2xl font-bold text-[#0B1B48] mt-1">{activeSuperAdmins}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{superAdmins.length} total accounts</div>
                  </div>
                  <ShieldCheck className="w-8 h-8 text-[#007EA7]/75" />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Recent Companies */}
                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-[#0B1B48]">Recent Company Tenants</h2>
                      <p className="text-xs text-slate-500">Each tenant owns an isolated PostgreSQL database.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("companies")}
                      className="text-xs font-semibold text-[#007EA7] hover:underline"
                    >
                      View all ({companies.length})
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {companies.slice(0, 5).map((c) => (
                      <div key={c.id} className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-[#0B1B48] truncate">{c.name}</span>
                            <code className="text-[11px] text-slate-500">/{c.slug}</code>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">
                            DB: <span className="font-mono">{c.dbName}</span> • Owner: {c.primaryAdminEmail}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            STATUS_BADGE[c.status]
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                    ))}
                    {companies.length === 0 && (
                      <div className="px-5 py-8 text-center text-sm text-slate-400">
                        No companies provisioned yet.
                      </div>
                    )}
                  </div>
                </div>

                {/* Quick Actions + Recent Audit */}
                <div className="space-y-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <h2 className="text-sm font-bold text-[#0B1B48]">Quick Provisioning</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateCompanyError(null);
                        setShowCreateCompanyModal(true);
                      }}
                      className="w-full flex items-center justify-between rounded-xl border border-slate-200 hover:border-[#007EA7] hover:bg-sky-50/40 px-4 py-3 text-left transition"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#0B1B48]">Create Company &amp; First Admin</div>
                        <div className="text-xs text-slate-500">Provisions isolated DB + COMPANY_OWNER</div>
                      </div>
                      <Plus className="w-4 h-4 text-[#007EA7]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddSaError(null);
                        setShowAddSuperAdminModal(true);
                      }}
                      className="w-full flex items-center justify-between rounded-xl border border-slate-200 hover:border-[#007EA7] hover:bg-sky-50/40 px-4 py-3 text-left transition"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#0B1B48]">Add New Super Admin</div>
                        <div className="text-xs text-slate-500">Grant control plane access</div>
                      </div>
                      <UserPlus className="w-4 h-4 text-[#007EA7]" />
                    </button>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="text-sm font-bold text-[#0B1B48]">Recent Activity</h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab("audit-logs")}
                        className="text-xs font-semibold text-[#007EA7] hover:underline"
                      >
                        All logs
                      </button>
                    </div>
                    <div className="space-y-2.5">
                      {auditLogs.slice(0, 5).map((log) => (
                        <div key={log.id} className="text-xs border-l-2 border-[#007EA7]/40 pl-3 py-0.5">
                          <div className="font-mono font-semibold text-[#0B1B48] truncate">{log.action}</div>
                          <div className="text-slate-500 truncate">
                            {log.company ? `${log.company.name} • ` : ""}
                            {log.superAdmin?.email || "system"}
                          </div>
                        </div>
                      ))}
                      {auditLogs.length === 0 && <p className="text-xs text-slate-400">No audit events yet.</p>}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* COMPANIES TAB */}
          {activeTab === "companies" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative w-full sm:max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={companySearch}
                    onChange={(e) => setCompanySearch(e.target.value)}
                    placeholder="Search company, slug, DB, or admin email..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCreateCompanyError(null);
                    setShowCreateCompanyModal(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white text-sm font-semibold shadow-xs transition"
                >
                  <Plus className="w-4 h-4" />
                  Create Company &amp; First Admin
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-5">Company &amp; Slug</th>
                        <th className="py-3.5 px-5">Isolated Database</th>
                        <th className="py-3.5 px-5">First Company Admin</th>
                        <th className="py-3.5 px-5">Plan / Limits</th>
                        <th className="py-3.5 px-5">Status</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredCompanies.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-slate-400">
                            No matching companies found.
                          </td>
                        </tr>
                      ) : (
                        filteredCompanies.map((c) => {
                          const health = healthMap[c.id];
                          const busy = busyCompanyId === c.id;
                          return (
                            <tr key={c.id} className="hover:bg-slate-50/70 transition">
                              <td className="py-4 px-5">
                                <div className="font-semibold text-[#0B1B48]">{c.name}</div>
                                <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                                  <code>/{c.slug}</code>
                                  <a
                                    href={`/${c.slug}/admin`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-0.5 text-[#007EA7] hover:underline"
                                  >
                                    Admin <ExternalLink className="w-3 h-3" />
                                  </a>
                                  <a
                                    href={`/${c.slug}/careers`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-0.5 text-[#007EA7] hover:underline"
                                  >
                                    Careers <ExternalLink className="w-3 h-3" />
                                  </a>
                                </div>
                              </td>
                              <td className="py-4 px-5">
                                <div className="inline-flex items-center gap-1.5 font-mono text-xs bg-slate-100 px-2.5 py-1 rounded-md text-slate-700">
                                  <Database className="w-3.5 h-3.5 text-[#007EA7]" />
                                  {c.dbName}
                                </div>
                                {health && (
                                  <div
                                    className={`text-[11px] mt-1 font-medium ${
                                      health.healthy ? "text-emerald-600" : "text-rose-600"
                                    }`}
                                  >
                                    {health.healthy ? `Healthy (${health.latencyMs}ms)` : `Unhealthy: ${health.error}`}
                                  </div>
                                )}
                              </td>
                              <td className="py-4 px-5 text-slate-700">{c.primaryAdminEmail}</td>
                              <td className="py-4 px-5">
                                <div className="font-medium text-slate-800">{c.plan}</div>
                                <div className="text-xs text-slate-500">
                                  {c.maxAdmins} admins • {c.maxJobs} jobs
                                </div>
                              </td>
                              <td className="py-4 px-5">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                                    STATUS_BADGE[c.status]
                                  }`}
                                >
                                  {c.status}
                                </span>
                              </td>
                              <td className="py-4 px-5">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleHealthCheck(c)}
                                    disabled={busy}
                                    title="Check DB Health"
                                    className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition"
                                  >
                                    <Activity className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditCompany(c)}
                                    disabled={busy}
                                    title="Edit Company"
                                    className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetTarget(c);
                                      setNewAdminPassword("");
                                    }}
                                    disabled={busy}
                                    title="Reset Primary Admin Password"
                                    className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition"
                                  >
                                    <KeyRound className="w-4 h-4" />
                                  </button>
                                  {c.status === "ACTIVE" || c.status === "TRIAL" ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleStatusChange(c, "SUSPENDED")}
                                      disabled={busy}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition"
                                    >
                                      <PauseCircle className="w-3.5 h-3.5" />
                                      Suspend
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => void handleStatusChange(c, "ACTIVE")}
                                      disabled={busy}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition"
                                    >
                                      <PlayCircle className="w-3.5 h-3.5" />
                                      Activate
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteCompanyTarget(c);
                                      setDropCompanyDb(false);
                                    }}
                                    disabled={busy}
                                    title="Delete Company"
                                    className="p-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SUPER ADMINS TAB */}
          {activeTab === "super-admins" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#0B1B48]">Control Plane Super Administrators</h2>
                  <p className="text-xs text-slate-500">
                    Manage Super Admin accounts stored in <code className="font-mono">super_admins</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAddSaError(null);
                    setShowAddSuperAdminModal(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white text-sm font-semibold shadow-xs transition"
                >
                  <UserPlus className="w-4 h-4" />
                  Add Super Admin
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-5">Name</th>
                        <th className="py-3.5 px-5">Email</th>
                        <th className="py-3.5 px-5">Status</th>
                        <th className="py-3.5 px-5">Created</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {superAdmins.map((sa) => {
                        const isSelf = sa.id === superAdmin.id;
                        const active = sa.isActive !== false;
                        return (
                          <tr key={sa.id} className="hover:bg-slate-50/70 transition">
                            <td className="py-4 px-5 font-semibold text-[#0B1B48]">
                              <div className="flex items-center gap-2.5">
                                <div className="grid h-8 w-8 place-items-center rounded-lg bg-[#0B1B48]/10 text-[#0B1B48] text-xs font-bold">
                                  {getInitials(sa.name)}
                                </div>
                                <span>{sa.name}</span>
                                {isSelf && (
                                  <span className="rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                                    You
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-4 px-5 text-slate-700">{sa.email}</td>
                            <td className="py-4 px-5">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                                  active
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-slate-100 text-slate-600 border-slate-200"
                                }`}
                              >
                                {active ? "ACTIVE" : "INACTIVE"}
                              </span>
                            </td>
                            <td className="py-4 px-5 text-xs text-slate-500">
                              {sa.createdAt ? new Date(sa.createdAt).toLocaleDateString() : "—"}
                            </td>
                            <td className="py-4 px-5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditSuperAdmin(sa)}
                                  title="Edit Super Admin"
                                  className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                {!isSelf && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busySaId === sa.id}
                                      onClick={() => void handleToggleSuperAdminStatus(sa)}
                                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                                        active
                                          ? "border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800"
                                          : "border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
                                      }`}
                                    >
                                      {active ? "Deactivate" : "Activate"}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busySaId === sa.id}
                                      onClick={() => setDeleteSaTarget(sa)}
                                      title="Delete Super Admin"
                                      className="p-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {superAdmins.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-slate-400">
                            No Super Admins found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* AUDIT LOGS TAB */}
          {activeTab === "audit-logs" && (
            <div className="space-y-4">
              <div className="relative w-full sm:max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter by action, company, or super admin..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
                />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5">
                {filteredAuditLogs.length === 0 ? (
                  <p className="text-sm text-slate-400 py-6 text-center">No audit events recorded.</p>
                ) : (
                  <div className="space-y-2.5">
                    {filteredAuditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs py-2.5 px-3.5 rounded-lg bg-slate-50 border border-slate-100"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-[#0B1B48]">{log.action}</span>
                          {log.company && (
                            <span className="text-slate-700 font-medium">
                              • {log.company.name} (/{log.company.slug})
                            </span>
                          )}
                          {log.superAdmin && <span className="text-slate-500">by {log.superAdmin.email}</span>}
                        </div>
                        <span className="text-slate-400 shrink-0">{new Date(log.createdAt).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Create Company + First Admin Modal */}
      {showCreateCompanyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 bg-[#0B1B48] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold">Create Company &amp; First Admin</h3>
                <p className="text-xs text-slate-300">
                  Provisions an isolated PostgreSQL DB, pushes schema, and creates the initial COMPANY_OWNER.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateCompanyModal(false)}
                className="text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCompany} className="p-6 space-y-5 overflow-y-auto">
              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-[#007EA7]">
                  1. Company &amp; Database Setup
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name</label>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => {
                        const next = e.target.value;
                        setFormName(next);
                        if (!slugEdited) setFormSlug(slugify(next));
                      }}
                      placeholder="Acme Corp"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">URL Slug</label>
                    <input
                      type="text"
                      required
                      value={formSlug}
                      onChange={(e) => {
                        setSlugEdited(true);
                        setFormSlug(slugify(e.target.value));
                      }}
                      placeholder="acme-corp"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Plan</label>
                    <select
                      value={formPlan}
                      onChange={(e) => setFormPlan(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                    >
                      <option value="ENTERPRISE">ENTERPRISE</option>
                      <option value="GROWTH">GROWTH</option>
                      <option value="TRIAL">TRIAL</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as "ACTIVE" | "TRIAL")}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="TRIAL">TRIAL</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Max Admins</label>
                    <input
                      type="number"
                      min={1}
                      value={formMaxAdmins}
                      onChange={(e) => setFormMaxAdmins(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Max Jobs</label>
                    <input
                      type="number"
                      min={1}
                      value={formMaxJobs}
                      onChange={(e) => setFormMaxJobs(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#007EA7]">
                    2. First Company Admin (COMPANY_OWNER)
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Seeded inside the new company&apos;s <code className="font-mono">admins</code> table for immediate login at{" "}
                    <code className="font-mono">/{formSlug || "slug"}/admin</code>.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Admin Full Name</label>
                    <input
                      type="text"
                      required
                      value={formAdminName}
                      onChange={(e) => setFormAdminName(e.target.value)}
                      placeholder="Jane Doe"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Admin Email</label>
                    <input
                      type="email"
                      required
                      value={formAdminEmail}
                      onChange={(e) => setFormAdminEmail(e.target.value)}
                      placeholder="admin@acme.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Initial Admin Password (min 8 characters)
                  </label>
                  <div className="relative">
                    <input
                      type={showFormTempPassword ? "text" : "password"}
                      required
                      minLength={8}
                      value={formTempPassword}
                      onChange={(e) => setFormTempPassword(e.target.value)}
                      className="w-full px-3 py-2 pr-14 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowFormTempPassword((v) => !v)}
                      className="absolute inset-y-0 right-3 text-xs font-semibold text-slate-500 hover:text-[#007EA7]"
                    >
                      {showFormTempPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
              </div>

              {createCompanyError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {createCompanyError}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateCompanyModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingCompany}
                  className="px-4 py-2 rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white text-sm font-semibold disabled:opacity-60 transition"
                >
                  {creatingCompany ? "Provisioning DB & Admin..." : "Create Company & Admin"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Super Admin Modal */}
      {showAddSuperAdminModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-[#0B1B48] text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Add New Super Admin</h3>
                <p className="text-xs text-slate-300">Creates an active control plane administrator.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddSuperAdminModal(false)}
                className="text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSuperAdmin} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={saName}
                  onChange={(e) => setSaName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Super Admin Email</label>
                <input
                  type="email"
                  required
                  value={saEmail}
                  onChange={(e) => setSaEmail(e.target.value)}
                  placeholder="alex@talentra.sg"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Password (min 8 characters)</label>
                <div className="relative">
                  <input
                    type={showSaPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={saPassword}
                    onChange={(e) => setSaPassword(e.target.value)}
                    placeholder="Enter strong password"
                    className="w-full px-3 py-2 pr-14 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSaPassword((v) => !v)}
                    className="absolute inset-y-0 right-3 text-xs font-semibold text-slate-500 hover:text-[#007EA7]"
                  >
                    {showSaPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {addSaError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {addSaError}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddSuperAdminModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingSuperAdmin}
                  className="px-4 py-2 rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white text-sm font-semibold disabled:opacity-60 transition"
                >
                  {creatingSuperAdmin ? "Creating..." : "Create Super Admin"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Primary Admin Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#0B1B48]">Reset Primary Admin Password</h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Company: <strong>{resetTarget.name}</strong> ({resetTarget.primaryAdminEmail})
            </p>
            <form onSubmit={handleResetAdminPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">New Password (min 8 chars)</label>
                <input
                  type="text"
                  required
                  minLength={8}
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  placeholder="Enter new temporary password"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="px-4 py-2 rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {resetBusy ? "Updating..." : "Reset Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Company Modal */}
      {editCompany && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#0B1B48]">Edit Company</h3>
              <button type="button" onClick={() => setEditCompany(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateCompany} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name</label>
                  <input
                    required
                    value={editCompanyForm.name}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Slug</label>
                  <input
                    required
                    value={editCompanyForm.slug}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, slug: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Database Name</label>
                  <input
                    required
                    value={editCompanyForm.dbName}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, dbName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Primary Admin Email</label>
                  <input
                    type="email"
                    required
                    value={editCompanyForm.primaryAdminEmail}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, primaryAdminEmail: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Plan</label>
                  <select
                    value={editCompanyForm.plan}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, plan: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    <option value="STARTER">STARTER</option>
                    <option value="GROWTH">GROWTH</option>
                    <option value="ENTERPRISE">ENTERPRISE</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                  <select
                    value={editCompanyForm.status}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, status: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="TRIAL">TRIAL</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Max Admins</label>
                  <input
                    type="number"
                    min={1}
                    value={editCompanyForm.maxAdmins}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, maxAdmins: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Max Jobs</label>
                  <input
                    type="number"
                    min={1}
                    value={editCompanyForm.maxJobs}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, maxJobs: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditCompany(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editCompanyBusy}
                  className="px-4 py-2 rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {editCompanyBusy ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Company Modal */}
      {deleteCompanyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-rose-700">Delete Company</h3>
              <button
                type="button"
                onClick={() => setDeleteCompanyTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 mb-3">
              Remove <strong>{deleteCompanyTarget.name}</strong> (<code className="font-mono text-xs">{deleteCompanyTarget.slug}</code>) from the control plane?
            </p>
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800 mb-4 cursor-pointer">
              <input
                type="checkbox"
                checked={dropCompanyDb}
                onChange={(e) => setDropCompanyDb(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Also permanently <strong>DROP</strong> PostgreSQL database{" "}
                <code className="font-mono font-semibold">{deleteCompanyTarget.dbName}</code>. This cannot be undone.
              </span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteCompanyTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteCompanyBusy}
                onClick={() => void handleDeleteCompany()}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {deleteCompanyBusy ? "Deleting..." : "Delete Company"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Super Admin Modal */}
      {editSa && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#0B1B48]">Edit Super Admin</h3>
              <button type="button" onClick={() => setEditSa(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateSuperAdmin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                <input
                  required
                  value={editSaForm.name}
                  onChange={(e) => setEditSaForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={editSaForm.email}
                  onChange={(e) => setEditSaForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">New Password (optional, min 8 chars)</label>
                <input
                  type="password"
                  minLength={8}
                  value={editSaForm.newPassword}
                  onChange={(e) => setEditSaForm((f) => ({ ...f, newPassword: e.target.value }))}
                  placeholder="Leave blank to keep current password"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditSa(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaBusy}
                  className="px-4 py-2 rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {editSaBusy ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Super Admin Modal */}
      {deleteSaTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-rose-700">Delete Super Admin</h3>
              <button
                type="button"
                onClick={() => setDeleteSaTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 mb-4">
              Permanently delete Super Admin <strong>{deleteSaTarget.name}</strong> ({deleteSaTarget.email})?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteSaTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteSaBusy}
                onClick={() => void handleDeleteSuperAdmin()}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {deleteSaBusy ? "Deleting..." : "Delete Account"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
