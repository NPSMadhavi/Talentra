import { useCallback, useEffect, useState, type FormEvent } from "react";
import { TalentraLogo } from "@/components/layout/BrandMark";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/form";
import { notifyPortalAuthExpired, onPortalAuthExpired } from "@/lib/api";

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

import { buildApiUrl } from "@/config/apiConfig";

async function saFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method || "GET").toUpperCase();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(method !== "GET" ? { "x-verity-csrf": "1" } : {}),
    ...((init?.headers as Record<string, string>) || {}),
  };
  const res = await fetch(buildApiUrl(`/api/super-admin${path}`), {
    credentials: "include",
    cache: "no-store",
    ...init,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errObj = data?.error;
    const code = typeof errObj === "object" && errObj !== null ? errObj.code : undefined;
    const msg =
      typeof errObj === "object" && errObj !== null
        ? errObj.message || errObj.code
        : data?.message || (typeof errObj === "string" ? errObj : undefined);
    if (res.status === 401 && path !== "/login" && path !== "/logout") {
      notifyPortalAuthExpired("super-admin", code || "super_admin_unauthorized");
    }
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
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [statusConfirmTarget, setStatusConfirmTarget] = useState<{
    company: CompanyRow;
    nextStatus: "SUSPENDED" | "ACTIVE";
  } | null>(null);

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
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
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
    return onPortalAuthExpired((portal) => {
      if (portal !== "super-admin") return;
      setSuperAdmin(null);
      setLoginError("Your Super Admin session expired. Please sign in again.");
      void fetch(buildApiUrl("/api/super-admin/logout"), {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        credentials: "include",
      }).catch(() => undefined);
    });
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
    { id: "overview", label: "Overview", icon: <LayoutDashboard className="w-[16px] h-[16px]" /> },
    { id: "companies", label: "Companies", icon: <Building2 className="w-[16px] h-[16px]" />, badge: companies.length },
    {
      id: "super-admins",
      label: "Administrators",
      icon: <ShieldCheck className="w-[16px] h-[16px]" />,
      badge: superAdmins.length,
    },
  ];

  const pageTitle: Record<NavTab, string> = {
    overview: "Overview",
    companies: "Company Tenants & Databases",
    "super-admins": "Super Administrators",
    "audit-logs": "Control Plane Audit Logs",
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#F4F7FA] text-slate-900">
      {/* Left Sidebar Rail */}
      <div className="relative shrink-0 flex">
        <aside
          className={`flex h-screen shrink-0 border-r border-slate-200 bg-white flex-col justify-between px-3.5 py-5 shadow-sm transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-y-auto overflow-x-hidden ${sidebarOpen ? "w-64 xl:w-[272px]" : "w-[76px]"
            }`}
        >
          <div className="space-y-5">
            {/* Brand Header */}
            <div className="flex items-center justify-between pl-1.5 pb-4 border-b border-slate-100">
              {sidebarOpen ? (
                <div className="flex items-center gap-3 min-w-0">
                  <svg className="h-9 w-9 shrink-0" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                    <path d="M4 22C10.5 10.5 17 6 28 6H60C53.5 17.5 47 22 36 22H4Z" fill="#00A4C8" />
                    <path d="M20 34C22.5 26 27.5 23.5 34.5 23.5H42L32 49C29.5 56 24.5 58 17.5 58H10L20 34Z" fill="#0D1F4F" />
                  </svg>
                  <div className="min-w-0 leading-tight">
                    <div className="text-[19px] font-bold tracking-[-0.02em] text-[#0B1B48]">
                      Talentra <span className="text-[#00A4C8]">AI<sup className="text-[10px] font-bold">™</sup></span>
                    </div>
                    <div className="text-[12.5px] font-medium text-slate-500">
                      Super Admin
                    </div>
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
            <nav className="space-y-2" aria-label="Super Admin navigation">
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    title={!sidebarOpen ? item.label : undefined}
                    className={`relative w-full flex items-center justify-between rounded-xl px-2.5 py-2.5 text-[14.5px] transition ${
                      isActive
                        ? "bg-[linear-gradient(90deg,#E2F4FC_0%,#F4FAFE_100%)] text-[#0B1B48] font-semibold"
                        : "text-slate-600 font-medium hover:bg-slate-50 hover:text-[#0B1B48]"
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute -left-3.5 top-1/2 -translate-y-1/2 h-7 w-1 rounded-r-full bg-[linear-gradient(180deg,#00A4C8_0%,#0B1B48_100%)]"
                      />
                    )}
                    <span className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl transition ${
                          isActive
                            ? "bg-[linear-gradient(135deg,#0B1B48_0%,#007EA7_100%)] text-white shadow-xs"
                            : "bg-white border border-slate-200 text-slate-500"
                        }`}
                      >
                        {item.icon}
                      </span>
                      {sidebarOpen && <span className="truncate">{item.label}</span>}
                    </span>
                    {sidebarOpen && typeof item.badge === "number" && (
                      <span className="ml-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-[12px] font-semibold text-slate-600">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom User Card */}
          <div className="pt-4">
            {sidebarOpen ? (
              <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0B1B48] text-white text-xs font-bold">
                    {getInitials(superAdmin.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-semibold text-[#0B1B48]">{superAdmin.name}</div>
                    <div className="truncate text-[12px] text-slate-500">{superAdmin.email}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white py-2.5 text-[14px] font-semibold text-[#007EA7] hover:border-[#007EA7] transition"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div
                  title={`${superAdmin.name} (${superAdmin.email})`}
                  className="mx-auto grid h-9 w-9 place-items-center rounded-xl bg-[#0B1B48] text-white text-xs font-bold"
                >
                  {getInitials(superAdmin.name)}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  className="mx-auto grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-[#007EA7] hover:border-[#007EA7] transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Middle Collapse Arrow */}
        <button
          type="button"
          onClick={() => setSidebarOpen((open) => !open)}
          title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          className="absolute -right-3 top-1/2 -translate-y-1/2 z-20 grid h-6 w-6 place-items-center rounded-full bg-[#0B1B48] text-white shadow-md ring-2 ring-transparent hover:bg-[#006994] hover:ring-[#00A4C8] hover:shadow-[0_0_12px_rgba(0,164,200,0.45)] transition-all duration-200 cursor-pointer"
        >
          {sidebarOpen ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden">
        {/* Top Bar */}
        <header
          className={
            activeTab === "overview" || activeTab === "companies" || activeTab === "super-admins"
              ? "shrink-0 px-6 pt-6 pb-2 flex items-center justify-between gap-4"
              : "h-14 shrink-0 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4"
          }
        >
          {activeTab === "overview" ? (
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold text-[#0B1B48] leading-tight">Overview</h1>
              <p className="text-[13px] text-slate-500 mt-0.5">Platform status</p>
            </div>
          ) : activeTab === "companies" ? (
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold text-[#0B1B48] leading-tight">Companies</h1>
              <p className="text-[13px] text-slate-500 mt-0.5">Each company has its own isolated database.</p>
            </div>
          ) : activeTab === "super-admins" ? (
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold text-[#0B1B48] leading-tight">Administrators</h1>
              <p className="text-[13px] text-slate-500 mt-0.5">People with full control of the platform</p>
            </div>
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="text-base font-bold text-[#0B1B48] truncate">{pageTitle[activeTab]}</h1>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                <Database className="w-3 h-3 text-[#007EA7]" />
                Master DB
              </span>
            </div>
          )}

          <div className="flex items-center gap-2.5">
            {activeTab === "overview" || activeTab === "companies" ? (
              <button
                type="button"
                onClick={() => {
                  setCreateCompanyError(null);
                  setShowCreateCompanyModal(true);
                }}
                className="inline-flex items-center justify-center rounded-xl bg-[#007EA7] px-4 py-2 text-[13px] font-semibold text-white shadow-xs hover:-translate-y-0.5 hover:bg-[#006A8E] hover:shadow-[0_12px_24px_-8px_rgba(0,126,167,0.55)] transition-all duration-200"
              >
                Create company
              </button>
            ) : activeTab === "super-admins" ? (
              <button
                type="button"
                onClick={() => {
                  setAddSaError(null);
                  setShowAddSuperAdminModal(true);
                }}
                className="inline-flex items-center justify-center rounded-xl bg-[#007EA7] px-4 py-2 text-[13px] font-semibold text-white shadow-xs hover:-translate-y-0.5 hover:bg-[#006A8E] hover:shadow-[0_12px_24px_-8px_rgba(0,126,167,0.55)] transition-all duration-200"
              >
                Add administrator
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void loadDashboard()}
                disabled={loadingData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? "animate-spin" : ""}`} />
                Refresh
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
            <div className="space-y-5">
              {/* 4 Stat Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200/90 rounded-2xl px-5 py-5 flex items-center gap-4 shadow-[0_1px_2px_rgba(11,27,72,0.03)]">
                  <div className="w-11 h-11 rounded-xl bg-[#E6F6FC] text-[#007EA7] flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[28px] font-bold text-[#0B1B48] leading-none">{companies.length}</div>
                    <div className="text-[13.5px] font-medium text-slate-500 mt-1.5">Total companies</div>
                  </div>
                </div>

                <div className="bg-white border border-slate-200/90 rounded-2xl px-5 py-5 flex items-center gap-4 shadow-[0_1px_2px_rgba(11,27,72,0.03)]">
                  <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[28px] font-bold text-[#0B1B48] leading-none">{activeCompanies}</div>
                    <div className="text-[13.5px] font-medium text-slate-500 mt-1.5">Active</div>
                  </div>
                </div>

                <div className="bg-white border border-slate-200/90 rounded-2xl px-5 py-5 flex items-center gap-4 shadow-[0_1px_2px_rgba(11,27,72,0.03)]">
                  <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[28px] font-bold text-[#0B1B48] leading-none">{trialCompanies}</div>
                    <div className="text-[13.5px] font-medium text-slate-500 mt-1.5">Trial</div>
                  </div>
                </div>

                <div className="bg-white border border-slate-200/90 rounded-2xl px-5 py-5 flex items-center gap-4 shadow-[0_1px_2px_rgba(11,27,72,0.03)]">
                  <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">
                    <PauseCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[28px] font-bold text-[#0B1B48] leading-none">{suspendedCompanies}</div>
                    <div className="text-[13.5px] font-medium text-slate-500 mt-1.5">Suspended</div>
                  </div>
                </div>
              </div>

              {/* Add a backup administrator banner */}
              <div className="rounded-2xl border border-[#CFE9F7] bg-[linear-gradient(90deg,#E8F6FD_0%,#F4FAFE_100%)] px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-[17px] font-bold text-[#0B1B48]">Add a backup administrator</div>
                  <p className="text-[14.5px] text-[#566078] mt-0.5">
                    Only one person can manage the platform. If they lose access, no one else can sign in.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAddSaError(null);
                    setShowAddSuperAdminModal(true);
                  }}
                  className="shrink-0 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-[14px] font-semibold text-[#0B1B48] shadow-xs hover:border-[#007EA7] hover:text-[#007EA7] transition"
                >
                  Add administrator
                </button>
              </div>

              {/* Companies Table */}
              <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(11,27,72,0.03)]">
                <div className="px-6 py-4 flex items-center justify-between">
                  <h2 className="text-[17px] font-bold text-[#0B1B48]">Companies</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("companies")}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-[13.5px] font-semibold text-[#0B1B48] hover:border-[#007EA7] hover:text-[#007EA7] transition"
                  >
                    View all companies
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-t border-b border-slate-100 text-[13px] font-medium text-slate-500">
                        <th className="py-3 px-6 font-medium">Company</th>
                        <th className="py-3 px-6 font-medium">Owner</th>
                        <th className="py-3 px-6 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[14.5px]">
                      {companies.slice(0, 5).map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-6">
                            <div className="flex items-center gap-3">
                              <span className="w-8 h-8 rounded-lg bg-[#E6F6FC] text-[#007EA7] font-bold text-xs flex items-center justify-center shrink-0">
                                {c.name.charAt(0).toUpperCase()}
                              </span>
                              <span className="font-semibold text-[#0B1B48]">{c.name}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-6 text-slate-600">{c.primaryAdminEmail}</td>
                          <td className="py-3.5 px-6">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_BADGE[c.status]}`}
                            >
                              {c.status.charAt(0).toUpperCase() + c.status.slice(1).toLowerCase()}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {companies.length === 0 && (
                        <tr>
                          <td colSpan={3} className="px-6 py-8 text-center text-sm text-slate-400">
                            No companies provisioned yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* COMPANIES TAB */}
          {activeTab === "companies" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative w-full sm:max-w-xs">
                  <input
                    type="text"
                    value={companySearch}
                    onChange={(e) => setCompanySearch(e.target.value)}
                    placeholder="Search by name, slug, database or email"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-[13px] text-[#0B1B48] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
                  />
                </div>
                <select
                  aria-label="Filter by status"
                  defaultValue="ALL"
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] text-[#0B1B48] focus:outline-none focus:ring-2 focus:ring-[#007EA7]"
                >
                  <option value="ALL">All statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="TRIAL">Trial</option>
                  <option value="SUSPENDED">Suspended</option>
                </select>
              </div>

              <div className="bg-white border border-slate-200/90 rounded-2xl p-3 overflow-hidden shadow-[0_1px_2px_rgba(11,27,72,0.03)]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#EBF6FC] text-[12px] font-semibold text-[#0B1B48]">
                        <th className="py-3 px-4 rounded-l-xl">Company</th>
                        <th className="py-3 px-4">Pages</th>
                        <th className="py-3 px-4">Owner email</th>
                        <th className="py-3 px-4">Database</th>
                        <th className="py-3 px-4">Plan and limits</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 rounded-r-xl text-right">Actions</th>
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
                              {/* 1. Company */}
                              <td className="py-4 px-4">
                                <div className="font-semibold text-[#0B1B48]">{c.name}</div>
                                <div className="text-xs text-slate-500 mt-0.5">/{c.slug}</div>
                              </td>

                              {/* 2. Pages */}
                              <td className="py-4 px-4">
                                <div className="flex flex-col gap-1 text-xs font-medium">
                                  <a
                                    href="/admin"
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[#007EA7] hover:underline"
                                  >
                                    Admin <ExternalLink className="w-3 h-3" />
                                  </a>
                                  <a
                                    href={`/${c.slug}/careers`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[#007EA7] hover:underline"
                                  >
                                    Careers <ExternalLink className="w-3 h-3" />
                                  </a>
                                </div>
                              </td>

                              {/* 3. Owner email */}
                              <td className="py-4 px-4 text-slate-700">{c.primaryAdminEmail}</td>

                              {/* 4. Database */}
                              <td className="py-4 px-4">
                                <div className="font-mono text-xs text-slate-600">{c.dbName}</div>
                                {health && (
                                  <div
                                    className={`text-[11px] mt-1 font-medium ${health.healthy ? "text-emerald-600" : "text-rose-600"}`}
                                  >
                                    {health.healthy ? `Healthy (${health.latencyMs}ms)` : `Unhealthy: ${health.error}`}
                                  </div>
                                )}
                              </td>

                              {/* 5. Plan and limits */}
                              <td className="py-4 px-4">
                                <div className="font-medium text-[#0B1B48]">
                                  {c.plan.charAt(0).toUpperCase() + c.plan.slice(1).toLowerCase()}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {c.maxAdmins} admins, {c.maxJobs} jobs
                                </div>
                              </td>

                              {/* 6. Status */}
                              <td className="py-4 px-4">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_BADGE[c.status]}`}
                                >
                                  {c.status.charAt(0).toUpperCase() + c.status.slice(1).toLowerCase()}
                                </span>
                              </td>

                              {/* 7. Actions */}
                              <td className="py-4 px-4">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleHealthCheck(c)}
                                    disabled={busy}
                                    title="Check DB Health"
                                    className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-[#007EA7] transition"
                                  >
                                    <Activity className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditCompany(c)}
                                    disabled={busy}
                                    title="Edit Company"
                                    className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-[#007EA7] transition"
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
                                    className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-[#007EA7] transition"
                                  >
                                    <KeyRound className="w-4 h-4" />
                                  </button>
                                  {c.status === "ACTIVE" || c.status === "TRIAL" ? (
                                    <button
                                      type="button"
                                      onClick={() => setStatusConfirmTarget({ company: c, nextStatus: "SUSPENDED" })}
                                      disabled={busy}
                                      title="Suspend Company"
                                      className="p-2 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700 transition"
                                    >
                                      <PauseCircle className="w-4 h-4" />
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setStatusConfirmTarget({ company: c, nextStatus: "ACTIVE" })}
                                      disabled={busy}
                                      title="Activate Company"
                                      className="p-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition"
                                    >
                                      <PlayCircle className="w-4 h-4" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteCompanyTarget(c);
                                      setDropCompanyDb(false);
                                      setDeleteConfirmText("");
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
              <div className="bg-white border border-slate-200/90 rounded-2xl p-3 overflow-hidden shadow-[0_1px_2px_rgba(11,27,72,0.03)]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-slate-100 text-[12px] font-medium text-slate-500">
                        <th className="py-3 px-4 rounded-l-xl">Name</th>
                        <th className="py-3 px-4">Email</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Added</th>
                        <th className="py-3 px-4 rounded-r-xl text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {superAdmins.map((sa) => {
                        const isSelf = sa.id === superAdmin.id;
                        const active = sa.isActive !== false;
                        return (
                          <tr key={sa.id} className="hover:bg-slate-50/70 transition">
                            <td className="py-4 px-4">
                              <div className="font-semibold text-[#0B1B48]">{sa.name}</div>
                              {isSelf && <div className="text-xs text-slate-500 mt-0.5">You</div>}
                            </td>
                            <td className="py-4 px-4 text-slate-700">{sa.email}</td>
                            <td className="py-4 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${active
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-slate-100 text-slate-600 border-slate-200"
                                  }`}
                              >
                                {active ? "Active" : "Inactive"}
                              </span>
                            </td>
                            <td className="py-4 px-4 text-xs text-slate-600">
                              {sa.createdAt
                                ? new Date(sa.createdAt).toLocaleDateString("en-GB", {
                                    day: "2-digit",
                                    month: "short",
                                    year: "numeric",
                                  })
                                : "—"}
                            </td>
                            <td className="py-4 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditSuperAdmin(sa)}
                                  title="Edit Super Admin"
                                  className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-[#007EA7] transition"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                {!isSelf && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busySaId === sa.id}
                                      onClick={() => void handleToggleSuperAdminStatus(sa)}
                                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${active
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
          <div className="w-full max-w-[780px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] grid grid-cols-1 md:grid-cols-[240px_1fr]">
            <div className="bg-[#F0F9FB] border-b md:border-b-0 md:border-r border-slate-100 p-7 flex flex-col">
              <div className="w-12 h-12 rounded-full bg-white border border-sky-100 shadow-xs flex items-center justify-center mb-5">
                <Building2 className="w-5 h-5 text-[#007EA7]" />
              </div>
              <h3 className="text-xl font-bold text-[#0B1B48] leading-snug">Create company</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Set up the company, its limits and its owner.
              </p>
            </div>

            <div className="relative p-7 overflow-y-auto">
              <button
                type="button"
                onClick={() => setShowCreateCompanyModal(false)}
                aria-label="Close"
                className="absolute top-4 right-4 w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition"
              >
                <X className="w-4 h-4" />
              </button>

              <form onSubmit={handleCreateCompany} className="mt-2 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Company name</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => {
                      const next = e.target.value;
                      setFormName(next);
                      if (!slugEdited) setFormSlug(slugify(next));
                    }}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0099C8] focus:border-[#0099C8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">
                    URL slug (lowercase letters, numbers and hyphens)
                  </label>
                  <input
                    type="text"
                    required
                    value={formSlug}
                    onChange={(e) => {
                      setSlugEdited(true);
                      setFormSlug(slugify(e.target.value));
                    }}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0099C8] focus:border-[#0099C8]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Plan</label>
                    <select
                      value={formPlan}
                      onChange={(e) => setFormPlan(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0099C8] focus:border-[#0099C8]"
                    >
                      <option value="ENTERPRISE">Enterprise</option>
                      <option value="GROWTH">Growth</option>
                      <option value="TRIAL">Trial</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Status</label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as "ACTIVE" | "TRIAL")}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0099C8] focus:border-[#0099C8]"
                    >
                      <option value="ACTIVE">Active</option>
                      <option value="TRIAL">Trial</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Maximum admins</label>
                    <input
                      type="number"
                      min={1}
                      value={formMaxAdmins}
                      onChange={(e) => setFormMaxAdmins(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0099C8] focus:border-[#0099C8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Maximum jobs</label>
                    <input
                      type="number"
                      min={1}
                      value={formMaxJobs}
                      onChange={(e) => setFormMaxJobs(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0099C8] focus:border-[#0099C8]"
                    />
                  </div>
                </div>

                <div className="pt-1 space-y-3">
                  <div className="text-sm font-bold text-[#0B1B48]">Company owner</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Full name</label>
                      <input
                        type="text"
                        required
                        value={formAdminName}
                        onChange={(e) => setFormAdminName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0099C8] focus:border-[#0099C8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Email</label>
                      <input
                        type="email"
                        required
                        value={formAdminEmail}
                        onChange={(e) => setFormAdminEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0099C8] focus:border-[#0099C8]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">
                      Password (at least 8 characters)
                    </label>
                    <div className="relative">
                      <input
                        type={showFormTempPassword ? "text" : "password"}
                        required
                        minLength={8}
                        value={formTempPassword}
                        onChange={(e) => setFormTempPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 pr-14 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0099C8] focus:border-[#0099C8]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowFormTempPassword((v) => !v)}
                        className="absolute inset-y-0 right-3.5 text-xs font-semibold text-[#007EA7] hover:text-[#0B1B48]"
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

                <div className="pt-3 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowCreateCompanyModal(false)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-[#0B1B48] hover:bg-slate-50 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingCompany}
                    className="px-5 py-2 rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white text-sm font-semibold disabled:opacity-60 transition"
                  >
                    {creatingCompany ? "Creating..." : "Create company"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Add Super Admin Modal */}
      {showAddSuperAdminModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-[700px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden grid grid-cols-1 md:grid-cols-[230px_1fr]">
            <div className="bg-[#F0F9FB] border-b md:border-b-0 md:border-r border-slate-100 p-7 flex flex-col">
              <div className="w-12 h-12 rounded-full bg-white border border-sky-100 shadow-xs flex items-center justify-center mb-5">
                <ShieldCheck className="w-5 h-5 text-[#007EA7]" />
              </div>
              <h3 className="text-xl font-bold text-[#0B1B48] leading-snug whitespace-nowrap">Add administrator</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Administrators have full control of the platform.
              </p>
            </div>

            <div className="relative p-7">
              <button
                type="button"
                onClick={() => setShowAddSuperAdminModal(false)}
                aria-label="Close"
                className="absolute top-4 right-4 w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition"
              >
                <X className="w-4 h-4" />
              </button>

              <form onSubmit={handleCreateSuperAdmin} className="mt-2 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Full name</label>
                  <input
                    type="text"
                    required
                    value={saName}
                    onChange={(e) => setSaName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0099C8] focus:border-[#0099C8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Email</label>
                  <input
                    type="email"
                    required
                    value={saEmail}
                    onChange={(e) => setSaEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0099C8] focus:border-[#0099C8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Password (at least 8 characters)</label>
                  <div className="relative">
                    <input
                      type={showSaPassword ? "text" : "password"}
                      required
                      minLength={8}
                      value={saPassword}
                      onChange={(e) => setSaPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 pr-14 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0099C8] focus:border-[#0099C8]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSaPassword((v) => !v)}
                      className="absolute inset-y-0 right-3.5 text-xs font-semibold text-[#007EA7] hover:text-[#0B1B48]"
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

                <div className="pt-3 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowAddSuperAdminModal(false)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-[#0B1B48] hover:bg-slate-50 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingSuperAdmin}
                    className="px-5 py-2 rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white text-sm font-semibold disabled:opacity-60 transition"
                  >
                    {creatingSuperAdmin ? "Adding..." : "Add administrator"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Reset Primary Admin Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden grid grid-cols-1 sm:grid-cols-[245px_1fr]">
            <div className="bg-[#EBF6FC] p-7 flex flex-col justify-start border-b sm:border-b-0 sm:border-r border-slate-100">
              <div className="w-11 h-11 rounded-full bg-white border border-slate-200/70 flex items-center justify-center text-[#007EA7] mb-5">
                <KeyRound className="w-4 h-4" />
              </div>
              <h3 className="text-[18px] font-bold text-[#0B1B48] leading-tight whitespace-nowrap">
                Reset owner password
              </h3>
              <p className="text-[13px] text-slate-500 mt-1.5 leading-relaxed">
                The owner uses the new password to sign in.
              </p>
            </div>

            <div className="p-7 relative flex flex-col justify-between">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="absolute right-5 top-5 w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-[#0B1B48] transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>

              <form onSubmit={handleResetAdminPassword} className="space-y-4 mt-2">
                <p className="text-sm text-slate-500 pr-8">
                  Set a new password for {resetTarget.primaryAdminEmail}.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">
                    Password (at least 8 characters)
                  </label>
                  <div className="relative">
                    <input
                      type={showResetPw ? "text" : "password"}
                      required
                      minLength={8}
                      value={newAdminPassword}
                      onChange={(e) => setNewAdminPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 pr-16 rounded-xl border border-slate-200 text-sm text-[#0B1B48] focus:outline-none focus:ring-2 focus:ring-[#00A4C8]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPw((v) => !v)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[#007EA7] hover:text-[#00557A] cursor-pointer"
                    >
                      {showResetPw ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1B48] hover:border-slate-300 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resetBusy}
                    className="px-5 py-2 rounded-xl bg-[#006994] hover:bg-[#00557A] text-white text-sm font-semibold shadow-sm disabled:opacity-60 transition"
                  >
                    {resetBusy ? "Updating..." : "Reset password"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Edit Company Modal */}
      {editCompany && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden grid grid-cols-1 sm:grid-cols-[210px_1fr]">
            <div className="bg-[#EBF6FC] p-7 flex flex-col justify-start border-b sm:border-b-0 sm:border-r border-slate-100">
              <div className="w-11 h-11 rounded-full bg-white border border-slate-200/70 flex items-center justify-center text-[#007EA7] mb-5">
                <Pencil className="w-4 h-4" />
              </div>
              <h3 className="text-[20px] font-bold text-[#0B1B48] leading-tight whitespace-nowrap">Edit company</h3>
              <p className="text-[13px] text-slate-500 mt-1.5 leading-relaxed">
                Change the plan, status or limits.
              </p>
            </div>

            <div className="p-7 relative">
              <button
                type="button"
                onClick={() => setEditCompany(null)}
                className="absolute right-5 top-5 w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-[#0B1B48] transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>

              <form onSubmit={handleUpdateCompany} className="space-y-4 mt-2">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Company name</label>
                  <input
                    required
                    value={editCompanyForm.name}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0B1B48] focus:outline-none focus:ring-2 focus:ring-[#00A4C8]"
                  />
                </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Plan</label>
                  <select
                    value={editCompanyForm.plan}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, plan: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    <option value="STARTER">Starter</option>
                    <option value="GROWTH">Growth</option>
                    <option value="ENTERPRISE">Enterprise</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                  <select
                    value={editCompanyForm.status}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, status: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="TRIAL">Trial</option>
                    <option value="SUSPENDED">Suspended</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Maximum admins</label>
                  <input
                    type="number"
                    min={1}
                    value={editCompanyForm.maxAdmins}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, maxAdmins: Number(e.target.value) }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0B1B48] focus:outline-none focus:ring-2 focus:ring-[#00A4C8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Maximum jobs</label>
                  <input
                    type="number"
                    min={1}
                    value={editCompanyForm.maxJobs}
                    onChange={(e) => setEditCompanyForm((f) => ({ ...f, maxJobs: Number(e.target.value) }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0B1B48] focus:outline-none focus:ring-2 focus:ring-[#00A4C8]"
                  />
                </div>
              </div>
                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditCompany(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1B48] hover:border-slate-300 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editCompanyBusy}
                    className="px-5 py-2 rounded-xl bg-[#006994] hover:bg-[#00557A] text-white text-sm font-semibold shadow-sm disabled:opacity-60 transition"
                  >
                    {editCompanyBusy ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Suspend / Activate Company Modal */}
      {statusConfirmTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden grid grid-cols-1 sm:grid-cols-[210px_1fr]">
            <div className="bg-[#EBF6FC] p-5 flex flex-col justify-start border-b sm:border-b-0 sm:border-r border-slate-100">
              <div
                className={`w-10 h-10 rounded-full bg-white border border-slate-200/70 flex items-center justify-center mb-3 ${
                  statusConfirmTarget.nextStatus === "SUSPENDED" ? "text-amber-700" : "text-emerald-700"
                }`}
              >
                {statusConfirmTarget.nextStatus === "SUSPENDED" ? (
                  <PauseCircle className="w-4 h-4" />
                ) : (
                  <PlayCircle className="w-4 h-4" />
                )}
              </div>
              <h3 className="text-[20px] font-bold text-[#0B1B48] leading-tight whitespace-nowrap">
                {statusConfirmTarget.nextStatus === "SUSPENDED" ? "Suspend company" : "Activate company"}
              </h3>
              <p className="text-[13px] text-slate-500 mt-1.5 leading-relaxed">
                {statusConfirmTarget.nextStatus === "SUSPENDED"
                  ? "You can reactivate it later."
                  : "Sign-in will be restored."}
              </p>
            </div>

            <div className="p-5 relative flex flex-col justify-between">
              <button
                type="button"
                onClick={() => setStatusConfirmTarget(null)}
                className="absolute right-4 top-4 w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-[#0B1B48] transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>

              <p className="text-sm text-slate-600 mt-1 pr-8">
                {statusConfirmTarget.nextStatus === "SUSPENDED"
                  ? `Block sign-in for everyone at ${statusConfirmTarget.company.name}?`
                  : `Restore sign-in for everyone at ${statusConfirmTarget.company.name}?`}
              </p>

              <div className="flex justify-end gap-2.5 pt-4">
                <button
                  type="button"
                  onClick={() => setStatusConfirmTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1B48] hover:border-slate-300 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyCompanyId === statusConfirmTarget.company.id}
                  onClick={() => {
                    const target = statusConfirmTarget;
                    setStatusConfirmTarget(null);
                    void handleStatusChange(target.company, target.nextStatus);
                  }}
                  className="px-5 py-2 rounded-xl bg-[#006994] hover:bg-[#00557A] text-white text-sm font-semibold shadow-sm disabled:opacity-60 transition"
                >
                  {statusConfirmTarget.nextStatus === "SUSPENDED" ? "Suspend" : "Activate"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Company Modal */}
      {deleteCompanyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden grid grid-cols-1 sm:grid-cols-[210px_1fr]">
            <div className="bg-[#EBF6FC] p-7 flex flex-col justify-start border-b sm:border-b-0 sm:border-r border-slate-100">
              <div className="w-11 h-11 rounded-full bg-white border border-slate-200/70 flex items-center justify-center text-rose-600 mb-5">
                <Trash2 className="w-4 h-4" />
              </div>
              <h3 className="text-[20px] font-bold text-rose-700 leading-tight whitespace-nowrap">Delete company</h3>
              <p className="text-[13px] text-slate-500 mt-1.5 leading-relaxed">
                This action is permanent.
              </p>
            </div>

            <div className="p-7 relative flex flex-col justify-between">
              <button
                type="button"
                onClick={() => setDeleteCompanyTarget(null)}
                className="absolute right-5 top-5 w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-[#0B1B48] transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="mt-2 space-y-3">
                <p className="text-sm text-slate-600 pr-8">
                  This permanently deletes <strong>{deleteCompanyTarget.name}</strong> and all its data. It cannot be undone.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-rose-700 mb-1.5">
                    Type {deleteCompanyTarget.slug} to confirm
                  </label>
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0B1B48] focus:outline-none focus:ring-2 focus:ring-[#00A4C8]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-5">
                <button
                  type="button"
                  onClick={() => setDeleteCompanyTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1B48] hover:border-slate-300 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleteCompanyBusy || deleteConfirmText.trim() !== deleteCompanyTarget.slug}
                  onClick={() => void handleDeleteCompany()}
                  className="px-5 py-2 rounded-xl bg-[#006994] hover:bg-[#00557A] text-white text-sm font-semibold shadow-sm disabled:opacity-60 transition"
                >
                  {deleteCompanyBusy ? "Deleting..." : "Delete permanently"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Super Admin Modal */}
      {editSa && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden grid grid-cols-1 sm:grid-cols-[225px_1fr]">
            <div className="bg-[#EBF6FC] p-7 flex flex-col justify-start border-b sm:border-b-0 sm:border-r border-slate-100">
              <div className="w-11 h-11 rounded-full bg-white border border-slate-200/70 flex items-center justify-center text-[#007EA7] mb-5">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h3 className="text-[20px] font-bold text-[#0B1B48] leading-tight whitespace-nowrap">
                Edit administrator
              </h3>
              <p className="text-[13px] text-slate-500 mt-1.5 leading-relaxed">
                Update their name or email.
              </p>
            </div>

            <div className="p-7 relative">
              <button
                type="button"
                onClick={() => setEditSa(null)}
                className="absolute right-5 top-5 w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-[#0B1B48] transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>

              <form onSubmit={handleUpdateSuperAdmin} className="space-y-4 mt-2">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Full name</label>
                  <input
                    required
                    value={editSaForm.name}
                    onChange={(e) => setEditSaForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0B1B48] focus:outline-none focus:ring-2 focus:ring-[#00A4C8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1B48] mb-1.5">Email</label>
                  <input
                    type="email"
                    required
                    value={editSaForm.email}
                    onChange={(e) => setEditSaForm((f) => ({ ...f, email: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#0B1B48] focus:outline-none focus:ring-2 focus:ring-[#00A4C8]"
                  />
                </div>
                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditSa(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1B48] hover:border-slate-300 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editSaBusy}
                    className="px-5 py-2 rounded-xl bg-[#006994] hover:bg-[#00557A] text-white text-sm font-semibold shadow-sm disabled:opacity-60 transition"
                  >
                    {editSaBusy ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </form>
            </div>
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
