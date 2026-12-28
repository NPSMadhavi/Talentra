import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Card, Pill } from "@/components/ui/Card";
import {
  Alert,
  Briefcase,
  Check,
  Clock,
  Eye,
  Plus,
  Shield,
  Sparkle,
  Trash,
  User,
  X,
} from "@/components/ui/icons";

export type ScreeningQuestionType = "MCQ" | "YES_NO";

export interface ScreeningQuestion {
  id: string;
  prompt: string;
  type: ScreeningQuestionType;
  options: string[];
  mcqOptions?: string[];
  mcqExpectedAnswer?: string;
  yesNoOptions?: string[];
  yesNoExpectedAnswer?: string;
  correctOptionIndex?: number;
  placeholder?: string;
  maxExpectedValue?: number;
  expectedAnswer?: string;
  points: number;
  category?: string;
  required?: boolean;
  isAiGenerated?: boolean;
  isManuallyEdited?: boolean;
  jdSnapshotHash?: string;
}

function buildContextualMcqOptions(prompt: string, category?: string): string[] {
  const text = `${category || ""} ${prompt}`.toLowerCase();
  if (text.includes("year") || text.includes("experience")) {
    return [
      "5+ years of relevant experience",
      "3–5 years of relevant experience",
      "1–3 years of relevant experience",
      "Less than 1 year",
    ];
  }
  if (text.includes("education") || text.includes("degree") || text.includes("qualification")) {
    return [
      "Master's / Postgraduate degree in a relevant field",
      "Bachelor's degree in a relevant field",
      "Diploma / Equivalent technical certification",
      "Other / Self-taught without formal degree",
    ];
  }
  if (text.includes("eligib") || text.includes("location") || text.includes("availab") || text.includes("relocat") || text.includes("notice") || text.includes("work")) {
    return [
      "Available immediately / within 15 days",
      "Available within 30 days",
      "Available within 60 days",
      "Unable to meet location or timeline requirements",
    ];
  }
  if (text.includes("skill") || text.includes("stack") || text.includes("tech") || text.includes("tool")) {
    return [
      "Hands-on production experience with all core technologies",
      "Strong working knowledge of most required technologies",
      "Basic familiarity from academic or personal projects",
      "No prior hands-on experience with these technologies",
    ];
  }
  return [
    "Fully meets and exceeds the requirement",
    "Meets the core requirement with hands-on experience",
    "Partially meets the requirement",
    "Does not meet this requirement",
  ];
}

export interface RoleThresholdPolicy {
  jobId: string;
  jobTitle: string;
  resumeScoreThreshold: number; // e.g. 75
  screeningScoreThreshold: number; // e.g. 70
  screeningDeadlineDays: number; // e.g. 3
  autoShortlistOnPass: boolean;
  strictProctoring: boolean;
  lastUpdated?: string;
}

interface JobItem {
  id: string;
  title: string;
  department?: string;
  location?: string;
  experience?: string;
  keywords?: string;
  compensationRange?: string;
  workplaceType?: string;
  status: string;
  applicantCount: number;
  externalRef: string;
}

function extractMaxLpaFromRange(compRange?: string): number | undefined {
  if (!compRange) return undefined;
  const matches = compRange.match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return undefined;
  const nums = matches.map(Number).filter((n) => !Number.isNaN(n) && n > 0 && n < 500);
  return nums.length > 0 ? Math.max(...nums) : undefined;
}

interface BrutallyScoreModuleProps {
  jobs: JobItem[];
  tenant: { slug: string; name: string };
  applications?: Array<{ id?: string; score?: number; jobId?: string; jobTitle?: string }>;
}

// Standard Universal Candidate Screening Questions:
// Basic candidate information questions applicable to all applicants:
// 1. Current Annual Compensation (SGD S$)
// 2. Expected Annual Compensation (SGD S$)
// 3. What is your official notice period?
// 4. Are you comfortable with the specified work location?
// 5. Total Experience
export function getStandardGlobalScreeningQuestions(): ScreeningQuestion[] {
  return [
    {
      id: "q-education",
      prompt: "Do you hold the educational qualifications required for this role?",
      type: "YES_NO",
      options: ["Yes", "No"],
      correctOptionIndex: 0,
      expectedAnswer: "Yes",
      points: 20,
      category: "Educational Qualifications",
      required: true,
    },
    {
      id: "q-core-skills",
      prompt: "How would you rate your hands-on experience with the core skills and technologies required?",
      type: "MCQ",
      options: [
        "Production experience across all required skills",
        "Strong working knowledge of most required skills",
        "Basic familiarity from academic or personal projects",
        "No prior hands-on experience",
      ],
      correctOptionIndex: 0,
      expectedAnswer: "Production experience across all required skills",
      points: 20,
      category: "Required Skills",
      required: true,
    },
    {
      id: "q-notice-period",
      prompt: "What is your official notice period?",
      type: "MCQ",
      options: [
        "Immediate Joiner (< 15 days / Serving Notice)",
        "30 Days",
        "60 Days",
        "90 Days (Standard official notice)",
      ],
      correctOptionIndex: 0,
      expectedAnswer: "Preferred: Immediate to 30 days joining window",
      points: 20,
      category: "Availability",
      required: true,
    },
    {
      id: "q-work-location",
      prompt: "Are you comfortable with the specified work location?",
      type: "MCQ",
      options: [
        "Yes, completely comfortable with the work location & hybrid schedule",
        "Yes, open to relocation",
        "Prefer 100% remote work only",
        "No, location is not feasible",
      ],
      correctOptionIndex: 0,
      expectedAnswer: "Candidate must be open to location requirements",
      points: 20,
      category: "Workplace & Relocation",
      required: true,
    },
    {
      id: "q-total-experience",
      prompt: "Total Experience",
      type: "MCQ",
      options: [
        "< 1 Year (Fresher / Entry Level)",
        "1 - 3 Years",
        "3 - 5 Years",
        "5+ Years (Mid to Senior)",
      ],
      correctOptionIndex: 1,
      placeholder: "e.g. 3 years 6 months in relevant industry role",
      expectedAnswer: "Relevant full-time professional experience",
      points: 20,
      category: "Experience",
      required: true,
    },
  ];
}

export function buildExperienceConfig(exp?: string): { options: string[]; correctOptionIndex: number; expectedAnswer: string } {
  const nums = (exp || "").match(/\d+/g)?.map(Number).filter((n) => !Number.isNaN(n)) || [];
  const minYears = nums.length > 0 ? Math.min(...nums) : 1;
  if (minYears >= 10) {
    return {
      options: ["1 - 3 Years", "3 - 5 Years", "5 - 10 Years", "10+ Years"],
      correctOptionIndex: 3,
      expectedAnswer: "10+ Years required for this role",
    };
  }
  if (minYears >= 5) {
    return {
      options: ["< 1 Year (Fresher / Entry Level)", "1 - 3 Years", "3 - 5 Years", "5+ Years (Mid to Senior)"],
      correctOptionIndex: 3,
      expectedAnswer: "5+ Years required for this role",
    };
  }
  if (minYears >= 3) {
    return {
      options: ["< 1 Year (Fresher / Entry Level)", "1 - 3 Years", "3 - 5 Years", "5+ Years (Mid to Senior)"],
      correctOptionIndex: 2,
      expectedAnswer: "3 - 5 Years required for this role",
    };
  }
  return {
    options: ["< 1 Year (Fresher / Entry Level)", "1 - 3 Years", "3 - 5 Years", "5+ Years (Mid to Senior)"],
    correctOptionIndex: 1,
    expectedAnswer: "1 - 3 Years relevant experience",
  };
}

export function buildRoleScreeningQuestions(job: {
  id: string;
  title: string;
  keywords?: string;
  experience?: string;
  compensationRange?: string;
}): ScreeningQuestion[] {
  const base = getStandardGlobalScreeningQuestions();
  const lpaMatches = (job.compensationRange || "").match(/\d+(?:\.\d+)?/g);
  const roleLpa = lpaMatches ? Math.max(...lpaMatches.map(Number).filter((n) => !Number.isNaN(n) && n > 0 && n < 500)) : undefined;
  const expCfg = buildExperienceConfig(job.experience);

  const synced = base.map((q) => {
    if (q.id === "q-expected-ctc" && roleLpa && Number.isFinite(roleLpa)) {
      return {
        ...q,
        placeholder: "Enter expected annual compensation",
        maxExpectedValue: roleLpa,
        expectedAnswer: `Up to S$${roleLpa} SGD (matching role budget)`,
      };
    }
    if (q.id === "q-total-experience") {
      return {
        ...q,
        options: expCfg.options,
        correctOptionIndex: expCfg.correctOptionIndex,
        expectedAnswer: expCfg.expectedAnswer,
      };
    }
    return q;
  });

  return synced;
}

// Helper to read current screening deadline (configurable, default 3 days = 72 hours)
export function getScreeningDeadlineDays(): number {
  const saved = localStorage.getItem("bh_screening_expiry_days");
  if (saved && !Number.isNaN(Number(saved)) && Number(saved) > 0) {
    return Number(saved);
  }
  return 3;
}

export function getDefaultPassPercentByExperience(experience?: string): number {
  const raw = String(experience || "").toLowerCase();
  const nums = raw.match(/\d+(?:\.\d+)?/g)?.map(Number).filter((n) => !Number.isNaN(n)) || [];
  if (raw.includes("0-1") || raw.includes("fresher") || raw.includes("intern") || (nums.length > 0 && Math.max(...nums) <= 1)) {
    return 73;
  }
  if (raw.includes("5+") || (nums.length > 0 && Math.max(...nums) >= 5)) {
    return 93;
  }
  return 83;
}

export function getScreeningCutoffThreshold(jobId?: string): number {
  if (typeof window === "undefined") return 70;
  if (jobId && jobId !== "ALL") {
    try {
      const saved = localStorage.getItem(`bh_role_threshold_${jobId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.screeningScoreThreshold === "number" && parsed.screeningScoreThreshold > 0) {
          return parsed.screeningScoreThreshold;
        }
      }
    } catch { }
  }
  try {
    const globalVal = localStorage.getItem("bh_screening_cutoff_threshold");
    if (globalVal) {
      const num = Number(globalVal);
      if (!isNaN(num) && num > 0) return num;
    }
  } catch { }
  return 70; // Default from Brutally Score module
}

export function BrutallyScoreModule({ jobs, tenant, applications = [] }: BrutallyScoreModuleProps) {
  // ── 1. SECTION 1: ROLE-SPECIFIC THRESHOLDS STATE ──
  const [selectedJobId, setSelectedJobId] = useState<string>(() => {
    return jobs[0]?.id || "default";
  });

  const selectedJob = jobs.find((j) => j.id === selectedJobId) || jobs[0] || {
    id: "default",
    title: "Software Developer",
    department: "Engineering",
    location: "Visakhapatnam (Hybrid)",
    experience: "1+ years",
    keywords: "TypeScript, React, Node.js, Distributed Systems",
    workplaceType: "HYBRID",
    status: "OPEN",
    applicantCount: 1,
    externalRef: "software-developer",
  };

  const [resumeThreshold, setResumeThreshold] = useState<number>(75);
  const [screeningThreshold, setScreeningThreshold] = useState<number>(70);
  const [roundPassThreshold, setRoundPassThreshold] = useState<number>(() => getDefaultPassPercentByExperience(selectedJob.experience));
  const [customRoundPass, setCustomRoundPass] = useState<boolean>(false);
  const [roleExperienceLabel, setRoleExperienceLabel] = useState<string>(() => selectedJob.experience || "1-5 years");
  const [screeningDeadlineDays, setScreeningDeadlineDays] = useState<number>(() => getScreeningDeadlineDays());
  const [autoShortlist, setAutoShortlist] = useState<boolean>(true);
  const [strictProctoring, setStrictProctoring] = useState<boolean>(true);
  const [roleNotice, setRoleNotice] = useState<string>("");

  // Load role thresholds when selected role changes
  useEffect(() => {
    const thresholdKey = `bh_role_threshold_${selectedJob.id}`;
    const savedThreshold = localStorage.getItem(thresholdKey);
    if (savedThreshold) {
      try {
        const parsed: RoleThresholdPolicy & {
          roundPassThreshold?: number;
          customRoundPass?: boolean;
          roleExperienceLabel?: string;
        } = JSON.parse(savedThreshold);
        setResumeThreshold(parsed.resumeScoreThreshold ?? 75);
        setScreeningThreshold(parsed.screeningScoreThreshold ?? 70);
        setRoleExperienceLabel(parsed.roleExperienceLabel || selectedJob.experience || "1-5 years");
        setRoundPassThreshold(parsed.roundPassThreshold ?? getDefaultPassPercentByExperience(selectedJob.experience));
        setCustomRoundPass(Boolean(parsed.customRoundPass));
        setScreeningDeadlineDays(parsed.screeningDeadlineDays ?? 3);
        setAutoShortlist(parsed.autoShortlistOnPass ?? true);
        setStrictProctoring(parsed.strictProctoring ?? true);
      } catch {
        // use defaults
      }
    } else {
      setResumeThreshold(75);
      setScreeningThreshold(70);
      setRoleExperienceLabel(selectedJob.experience || "1-5 years");
      setRoundPassThreshold(getDefaultPassPercentByExperience(selectedJob.experience));
      setCustomRoundPass(false);
      setScreeningDeadlineDays(getScreeningDeadlineDays());
      setAutoShortlist(true);
      setStrictProctoring(true);
    }
  }, [selectedJob.id]);

  const dispatchToast = (message: string, type: "success" | "error" = "success") => {
    window.dispatchEvent(new CustomEvent("bh_admin_toast", { detail: { message, type } }));
  };

  const handleSaveRoleThresholds = () => {
    const policy = {
      jobId: selectedJob.id,
      jobTitle: selectedJob.title,
      resumeScoreThreshold: resumeThreshold,
      screeningScoreThreshold: screeningThreshold,
      roundPassThreshold,
      customRoundPass,
      roleExperienceLabel,
      screeningDeadlineDays,
      autoShortlistOnPass: autoShortlist,
      strictProctoring,
      lastUpdated: new Date().toISOString(),
    };
    localStorage.setItem(`bh_role_threshold_${selectedJob.id}`, JSON.stringify(policy));
    localStorage.setItem("bh_screening_cutoff_threshold", String(screeningThreshold));
    localStorage.setItem("bh_round_pass_cutoff", String(roundPassThreshold));
    localStorage.setItem("bh_screening_expiry_days", String(screeningDeadlineDays));
    window.dispatchEvent(new Event("storage"));
    const msg = `Scoring policy saved for ${selectedJob.title}.`;
    setRoleNotice(msg);
    dispatchToast(msg, "success");
    setTimeout(() => setRoleNotice(""), 3000);
  };

  // ── 2. SECTION 2: PER-ROLE SCREENING QUESTIONS STATE ──
  const [screeningQuestions, setScreeningQuestions] = useState<ScreeningQuestion[]>(() => {
    const roleKey = `bh_role_screening_questions_${selectedJob.id}`;
    const savedRole = localStorage.getItem(roleKey);
    if (savedRole) {
      try {
        const parsed = JSON.parse(savedRole);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch { }
    }
    return buildRoleScreeningQuestions(selectedJob);
  });

  const [questionsNotice, setQuestionsNotice] = useState<string>("");
  const [questionsLoading, setQuestionsLoading] = useState<boolean>(false);
  const [regeneratingAi, setRegeneratingAi] = useState<boolean>(false);

  // Load or auto-generate 5 JD-driven AI screening questions from backend when selected role changes
  useEffect(() => {
    const roleKey = `bh_role_screening_questions_${selectedJob.id}`;
    let cancelled = false;

    if (selectedJob.id && selectedJob.id !== "default") {
      setQuestionsLoading(true);
      api<{ ok: boolean; questions: ScreeningQuestion[]; policy?: Partial<RoleThresholdPolicy> }>(
        `/t/${tenant.slug}/jobs/${selectedJob.id}/screening-questions`,
      )
        .then((res) => {
          if (cancelled) return;
          if (Array.isArray(res.questions) && res.questions.length > 0) {
            setScreeningQuestions(res.questions);
            localStorage.setItem(roleKey, JSON.stringify(res.questions));
            localStorage.setItem("bh_global_screening_questions", JSON.stringify(res.questions));
          }
          if (res.policy) {
            if (typeof res.policy.screeningScoreThreshold === "number") {
              setScreeningThreshold(res.policy.screeningScoreThreshold);
            }
            if (typeof res.policy.screeningDeadlineDays === "number") {
              setScreeningDeadlineDays(res.policy.screeningDeadlineDays);
            }
            if (typeof res.policy.autoShortlistOnPass === "boolean") {
              setAutoShortlist(res.policy.autoShortlistOnPass);
            }
          }
        })
        .catch(() => {
          if (cancelled) return;
          const fallback = buildRoleScreeningQuestions(selectedJob);
          setScreeningQuestions(fallback);
        })
        .finally(() => {
          if (!cancelled) setQuestionsLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }

    const savedRole = localStorage.getItem(roleKey);
    let nextQuestions: ScreeningQuestion[];
    if (savedRole) {
      try {
        const parsed = JSON.parse(savedRole);
        nextQuestions = Array.isArray(parsed) && parsed.length > 0 ? parsed : buildRoleScreeningQuestions(selectedJob);
      } catch {
        nextQuestions = buildRoleScreeningQuestions(selectedJob);
      }
    } else {
      nextQuestions = buildRoleScreeningQuestions(selectedJob);
    }
    setScreeningQuestions(nextQuestions);
    localStorage.setItem(roleKey, JSON.stringify(nextQuestions));
    localStorage.setItem("bh_global_screening_questions", JSON.stringify(nextQuestions));
  }, [selectedJob.id, tenant.slug]);

  const buildCurrentPolicyPayload = () => ({
    jobId: selectedJob.id,
    jobTitle: selectedJob.title,
    resumeScoreThreshold: resumeThreshold,
    screeningScoreThreshold: screeningThreshold,
    screeningDeadlineDays,
    autoShortlistOnPass: autoShortlist,
    strictProctoring,
  });

  const handleSaveScreeningQuestions = async () => {
    if (screeningQuestions.length !== 5) {
      dispatchToast("Screening must contain exactly 5 questions before saving.", "error");
      return;
    }
    const emptyPrompt = screeningQuestions.find((q) => !q.prompt.trim());
    if (emptyPrompt) {
      dispatchToast("Every screening question must have a prompt.", "error");
      return;
    }
    const normalizedQuestions = screeningQuestions.map((q) => ({
      ...q,
      required: true,
      options:
        q.type === "YES_NO"
          ? ["Yes", "No"]
          : q.options.length >= 3
            ? q.options.slice(0, 5)
            : ["Option 1", "Option 2", "Option 3"],
      points: Number(q.points) >= 1 ? Number(q.points) : 20,
    }));

    if (selectedJob.id && selectedJob.id !== "default") {
      try {
        const res = await api<{ ok: boolean; questions: ScreeningQuestion[] }>(
          `/t/${tenant.slug}/jobs/${selectedJob.id}/screening-questions`,
          {
            method: "PUT",
            json: {
              questions: normalizedQuestions,
              policy: buildCurrentPolicyPayload(),
            },
          },
        );
        if (Array.isArray(res.questions)) {
          setScreeningQuestions(res.questions);
          localStorage.setItem(`bh_role_screening_questions_${selectedJob.id}`, JSON.stringify(res.questions));
          localStorage.setItem("bh_global_screening_questions", JSON.stringify(res.questions));
        }
      } catch (err: any) {
        dispatchToast(err?.message || "Failed to save screening questions to server.", "error");
        return;
      }
    } else {
      localStorage.setItem(`bh_role_screening_questions_${selectedJob.id}`, JSON.stringify(screeningQuestions));
      localStorage.setItem("bh_global_screening_questions", JSON.stringify(screeningQuestions));
    }

    const msg = `Saved ${screeningQuestions.length} screening questions for ${selectedJob.title}.`;
    setQuestionsNotice("Saved");
    dispatchToast(msg, "success");
    setTimeout(() => setQuestionsNotice(""), 3000);
  };

  const handleResetScreeningQuestions = async () => {
    if (selectedJob.id && selectedJob.id !== "default") {
      setRegeneratingAi(true);
      try {
        const res = await api<{ ok: boolean; questions: ScreeningQuestion[] }>(
          `/t/${tenant.slug}/jobs/${selectedJob.id}/screening-questions/regenerate`,
          { method: "POST", json: { preserveManual: false } },
        );
        if (Array.isArray(res.questions) && res.questions.length > 0) {
          setScreeningQuestions(res.questions);
          localStorage.setItem(`bh_role_screening_questions_${selectedJob.id}`, JSON.stringify(res.questions));
          localStorage.setItem("bh_global_screening_questions", JSON.stringify(res.questions));
        }
      } catch (err: any) {
        dispatchToast(err?.message || "Failed to regenerate AI screening questions.", "error");
        setRegeneratingAi(false);
        return;
      } finally {
        setRegeneratingAi(false);
      }
    } else {
      const synced = buildRoleScreeningQuestions(selectedJob);
      setScreeningQuestions(synced);
      localStorage.setItem(`bh_role_screening_questions_${selectedJob.id}`, JSON.stringify(synced));
      localStorage.setItem("bh_global_screening_questions", JSON.stringify(synced));
    }

    const msg = `Regenerated 5 JD-based AI screening questions for ${selectedJob.title}.`;
    setQuestionsNotice("AI Regenerated");
    dispatchToast(msg, "success");
    setTimeout(() => setQuestionsNotice(""), 3000);
  };

  const handleRevertQuestionToAi = async (questionId: string) => {
    if (!selectedJob.id || selectedJob.id === "default") return;
    try {
      const res = await api<{ ok: boolean; questions: ScreeningQuestion[] }>(
        `/t/${tenant.slug}/jobs/${selectedJob.id}/screening-questions/${questionId}/revert`,
        { method: "POST", json: {} },
      );
      if (Array.isArray(res.questions)) {
        setScreeningQuestions(res.questions);
        localStorage.setItem(`bh_role_screening_questions_${selectedJob.id}`, JSON.stringify(res.questions));
        localStorage.setItem("bh_global_screening_questions", JSON.stringify(res.questions));
      }
      dispatchToast("Question reverted to Auto-AI JD generation.", "success");
    } catch (err: any) {
      dispatchToast(err?.message || "Failed to revert question to AI.", "error");
    }
  };

  const persistQuestions = (updated: ScreeningQuestion[]) => {
    setScreeningQuestions(updated);
    localStorage.setItem(`bh_role_screening_questions_${selectedJob.id}`, JSON.stringify(updated));
    localStorage.setItem("bh_global_screening_questions", JSON.stringify(updated));
  };

  const handleAddScreeningQuestion = () => {
    const newQ: ScreeningQuestion = {
      id: `q-custom-${Date.now()}`,
      prompt: "New Candidate Question",
      type: "MCQ",
      options: ["Option 1", "Option 2", "Option 3", "Option 4"],
      correctOptionIndex: 0,
      expectedAnswer: "Option 1",
      points: 20,
      category: "Custom",
      required: true,
      isAiGenerated: false,
      isManuallyEdited: true,
    };
    persistQuestions([...screeningQuestions, newQ]);
  };

  const handleDeleteScreeningQuestion = (id: string) => {
    persistQuestions(screeningQuestions.filter((q) => q.id !== id));
  };

  const handleUpdateScreeningQuestion = (id: string, updates: Partial<ScreeningQuestion>) => {
    persistQuestions(
      screeningQuestions.map((q) => {
        if (q.id !== id) return q;
        const next = { ...q, ...updates, isManuallyEdited: true };
        if (typeof updates.correctOptionIndex === "number" && next.options[updates.correctOptionIndex]) {
          next.expectedAnswer = next.options[updates.correctOptionIndex];
        }
        if (next.type === "MCQ") {
          next.mcqOptions = next.options;
          if (next.expectedAnswer) next.mcqExpectedAnswer = next.expectedAnswer;
        } else if (next.type === "YES_NO") {
          next.yesNoOptions = ["Yes", "No"];
          if (next.expectedAnswer === "Yes" || next.expectedAnswer === "No") {
            next.yesNoExpectedAnswer = next.expectedAnswer;
          }
        }
        return next;
      }),
    );
  };

  const handleUpdateOption = (questionId: string, optionIndex: number, newValue: string) => {
    persistQuestions(
      screeningQuestions.map((q) => {
        if (q.id === questionId) {
          const nextOpts = [...q.options];
          nextOpts[optionIndex] = newValue;
          const expectedAnswer = q.correctOptionIndex === optionIndex ? newValue : q.expectedAnswer;
          return { ...q, options: nextOpts, expectedAnswer };
        }
        return q;
      }),
    );
  };

  const handleAddOption = (questionId: string) => {
    persistQuestions(
      screeningQuestions.map((q) => {
        if (q.id === questionId) {
          return { ...q, options: [...q.options, `New Option ${q.options.length + 1}`] };
        }
        return q;
      }),
    );
  };

  const handleRemoveOption = (questionId: string, optIdx: number) => {
    persistQuestions(
      screeningQuestions.map((q) => {
        if (q.id === questionId) {
          return { ...q, options: q.options.filter((_, i) => i !== optIdx) };
        }
        return q;
      }),
    );
  };

  return (
    <div className="space-y-6">
      {/* ── MODULE HEADER WITH TOP ROLE SELECTOR ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink md:text-[28px]">
            Talentra Score
          </h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Set the passing scores and screening questions for each role.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="role-select" className="block text-[11px] font-semibold text-ink mb-1">
              Role
            </label>
            <select
              id="role-select"
              value={selectedJob.id}
              onChange={(e) => setSelectedJobId(e.target.value)}
              className="h-9 rounded-xl border border-line bg-white px-3 text-xs font-medium text-ink shadow-xs focus:border-[#007EA7] focus:outline-none cursor-pointer min-w-[180px]"
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="role-exp-input" className="block text-[11px] font-semibold text-ink mb-1">
              Role experience
            </label>
            <input
              id="role-exp-input"
              type="text"
              defaultValue={(selectedJob as JobItem).experience || "2–5 years"}
              className="h-9 w-28 rounded-xl border border-line bg-white px-3 text-xs font-medium text-ink shadow-xs focus:border-[#007EA7] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="deadline-select" className="block text-[11px] font-semibold text-ink mb-1">
              Deadline
            </label>
            <select
              id="deadline-select"
              defaultValue="3"
              className="h-9 rounded-xl border border-line bg-white px-3 text-xs font-medium text-ink shadow-xs focus:border-[#007EA7] focus:outline-none cursor-pointer"
            >
              <option value="1">1 days</option>
              <option value="3">3 days</option>
              <option value="5">5 days</option>
              <option value="7">7 days</option>
            </select>
          </div>

          <label className="flex h-9 items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
            <span className="relative inline-flex h-5 w-9 items-center rounded-full bg-[#007EA7]">
              <span className="inline-block h-4 w-4 translate-x-4 rounded-full bg-white transition-transform" />
            </span>
            <span>Auto-advance</span>
          </label>
        </div>
      </div>

      {/* ── SECTION 1: CLEAN SCORING & CUTOFF POLICY ── */}
      <Card className="space-y-5 p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-ink">Scoring cutoffs</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-3 rounded-2xl border border-[#E6EEE9] bg-[#F7FAF8] p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">Resume review</span>
              <span className="rounded-lg border border-[#E6EEE9] bg-white px-2.5 py-1 text-sm font-bold text-ink">
                {resumeThreshold} / 100
              </span>
            </div>
            <input
              type="range"
              min="40"
              max="95"
              step="1"
              value={resumeThreshold}
              onChange={(e) => setResumeThreshold(Number(e.target.value))}
              className="w-full accent-brand cursor-pointer"
            />
          </div>

          <div className="space-y-3 rounded-2xl border border-[#DCEEEA] bg-[#F5FAF9] p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">Screening pass</span>
              <span className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-sm font-bold text-teal-800">
                {screeningThreshold} / 100
              </span>
            </div>
            <input
              type="range"
              min="40"
              max="95"
              step="1"
              value={screeningThreshold}
              onChange={(e) => setScreeningThreshold(Number(e.target.value))}
              className="w-full accent-teal-600 cursor-pointer"
            />
          </div>

          <div className="space-y-3 rounded-2xl border border-[#DCEEEA] bg-[#F5FAF9] p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">Assessment pass</span>
              <span className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-sm font-bold text-emerald-800">
                {roundPassThreshold}%
              </span>
            </div>
            <input
              type="range"
              min="50"
              max="98"
              step="1"
              value={roundPassThreshold}
              onChange={(e) => {
                setRoundPassThreshold(Number(e.target.value));
                setCustomRoundPass(true);
              }}
              className="w-full accent-emerald-600 cursor-pointer"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
              <label className="inline-flex items-center gap-1.5">
                <span>Role exp:</span>
                <input
                  type="text"
                  aria-label="Role experience years"
                  value={roleExperienceLabel}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRoleExperienceLabel(val);
                    if (!customRoundPass) {
                      setRoundPassThreshold(getDefaultPassPercentByExperience(val));
                    }
                  }}
                  className="w-24 rounded-md border border-teal-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-ink focus:border-brand focus:outline-none"
                />
              </label>
              {customRoundPass && (
                <button
                  type="button"
                  onClick={() => {
                    setRoundPassThreshold(getDefaultPassPercentByExperience(roleExperienceLabel));
                    setCustomRoundPass(false);
                  }}
                  className="font-semibold text-brand hover:underline cursor-pointer"
                >
                  Reset ({getDefaultPassPercentByExperience(roleExperienceLabel)}%)
                </button>
              )}
            </div>
          </div>
        </div>

        
      </Card>

      {/* ────────────────────────────────────────────────────────── */}
      {/* SECTION 2: SCREENING QUESTIONS                             */}
      {/* ────────────────────────────────────────────────────────── */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-ink">Screening questions</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {questionsNotice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                <Check size={13} />
                {questionsNotice}
              </span>
            )}
            <button
              type="button"
              onClick={handleResetScreeningQuestions}
              disabled={regeneratingAi || questionsLoading}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-[#007EA7] bg-[#EBF7FB] px-3.5 text-xs font-semibold text-[#007EA7] hover:bg-[#E0F2F9] transition-colors disabled:opacity-50 cursor-pointer"
              title="Regenerate 5 questions from Job Description with AI"
              aria-label="Regenerate with AI"
            >
              <Sparkle size={14} className={regeneratingAi ? "animate-spin" : undefined} />
              <span>{regeneratingAi ? "Generating..." : "Regenerate with AI"}</span>
            </button>
            <Button
              variant="ghost"
              onClick={handleAddScreeningQuestion}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 text-xs font-semibold text-ink shadow-xs hover:border-brand hover:text-brand transition-colors"
              title="Add question"
            >
              <Plus size={14} />
              <span>Add question</span>
            </Button>
          </div>
        </div>

        {questionsLoading && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-medium text-sky-800">
            Generating / syncing AI screening questions from Job Description...
          </div>
        )}

        {/* Screening Questions List */}
        <div className="space-y-4">
          {jobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-white p-8 text-center shadow-xs">
              <p className="text-sm font-bold text-ink">No job created yet</p>
              <p className="mt-1 text-xs text-ink-muted">
                Create a job first to generate or view Talentra screening questions.
              </p>
            </div>
          ) : screeningQuestions.map((q, index) => (
            <Card key={q.id} className="p-4 sm:p-5 border-line hover:border-line-2 transition-all">
              {/* Question Header */}
              {/* Top Row: Number Circle + Question Prompt */}
              <div className="flex items-start gap-3">
                <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EBF7FB] text-xs font-bold text-[#007EA7]">
                  {index + 1}
                </span>
                <textarea
                  rows={2}
                  value={q.prompt}
                  onChange={(e) => handleUpdateScreeningQuestion(q.id, { prompt: e.target.value })}
                  placeholder="e.g. Current CTC (S$ SGD)"
                  className="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm font-semibold leading-relaxed text-ink focus:border-[#007EA7] focus:outline-none resize-y"
                />
              </div>

              {/* Yes / No Preferred Answer Editor */}
              {q.type === "YES_NO" && (
                <div className="mt-3 pl-10">
                  <div className="flex items-center gap-2.5">
                    {["Yes", "No"].map((choice) => {
                      const active = (q.expectedAnswer || "Yes").toLowerCase() === choice.toLowerCase();
                      return (
                        <label
                          key={choice}
                          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${active
                            ? "border-[#007EA7] bg-[#EBF7FB] text-ink"
                            : "border-line bg-white text-ink hover:bg-slate-50"
                            }`}
                        >
                          <input
                            type="radio"
                            name={`yesno-preferred-${q.id}`}
                            checked={active}
                            onChange={() => handleUpdateScreeningQuestion(q.id, { expectedAnswer: choice })}
                            className="accent-[#007EA7] cursor-pointer"
                          />
                          <span>{choice}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Multiple Choice Options Editor */}
              {q.type === "MCQ" && (
                <div className="mt-3 pl-10">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {q.options.map((opt, optIdx) => {
                      const isCorrect = q.correctOptionIndex === optIdx;

                      return (
                        <div
                          key={optIdx}
                          className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-xs transition-colors ${isCorrect
                            ? "border-[#007EA7] bg-[#EBF7FB]"
                            : "border-line bg-white"
                            }`}
                        >
                          <input
                            type="radio"
                            name={`preferred-opt-${q.id}`}
                            checked={isCorrect}
                            onChange={() =>
                              handleUpdateScreeningQuestion(q.id, { correctOptionIndex: optIdx })
                            }
                            className="accent-[#007EA7] cursor-pointer"
                            title={isCorrect ? "Preferred" : "Mark preferred"}
                          />
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => handleUpdateOption(q.id, optIdx, e.target.value)}
                            className="flex-1 border-0 bg-transparent text-xs text-ink font-medium focus:outline-none"
                            placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                          />
                          {q.options.length > 3 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveOption(q.id, optIdx)}
                              className="text-ink-muted hover:text-rose-600 p-0.5 cursor-pointer"
                              title="Remove"
                            >
                              <X size={12} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Bottom Bar */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 pl-10 pt-1">
                <span className="text-xs text-ink-muted">The selected circle is the preferred answer.</span>
                <div className="flex flex-wrap items-center gap-3">
                  {q.type === "MCQ" && q.options.length < 5 && (
                    <button
                      type="button"
                      onClick={() => handleAddOption(q.id)}
                      className="text-xs font-semibold text-[#007EA7] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={12} />
                      <span>Add option</span>
                    </button>
                  )}

                  <select
                    value={q.type === "YES_NO" ? "YES_NO" : "MCQ"}
                    onChange={(e) => {
                      const nextType = e.target.value as ScreeningQuestionType;
                      const isYesNoPair = (arr: string[]) =>
                        arr.length === 2 &&
                        arr.some((x) => x.toLowerCase() === "yes") &&
                        arr.some((x) => x.toLowerCase() === "no");

                      if (nextType === "YES_NO") {
                        const savedMcq =
                          q.options.length >= 3 && !isYesNoPair(q.options)
                            ? q.options.slice(0, 5)
                            : q.mcqOptions;
                        const savedMcqExpected =
                          q.type === "MCQ" && q.expectedAnswer ? q.expectedAnswer : q.mcqExpectedAnswer;
                        const ynOpts = q.yesNoOptions && q.yesNoOptions.length === 2 ? q.yesNoOptions : ["Yes", "No"];
                        const ynExpected = q.yesNoExpectedAnswer === "No" ? "No" : "Yes";
                        handleUpdateScreeningQuestion(q.id, {
                          type: "YES_NO",
                          mcqOptions: savedMcq,
                          mcqExpectedAnswer: savedMcqExpected,
                          yesNoOptions: ynOpts,
                          yesNoExpectedAnswer: ynExpected,
                          options: ynOpts,
                          correctOptionIndex: ynExpected === "No" ? 1 : 0,
                          expectedAnswer: ynExpected,
                        });
                      } else {
                        const savedYnExpected =
                          q.type === "YES_NO" && (q.expectedAnswer === "Yes" || q.expectedAnswer === "No")
                            ? q.expectedAnswer
                            : q.yesNoExpectedAnswer;
                        const nextOpts =
                          q.mcqOptions && q.mcqOptions.length >= 3 && !isYesNoPair(q.mcqOptions)
                            ? q.mcqOptions.slice(0, 5)
                            : q.options.length >= 3 && !isYesNoPair(q.options)
                              ? q.options.slice(0, 5)
                              : buildContextualMcqOptions(q.prompt, q.category);
                        const nextExpected =
                          q.mcqExpectedAnswer && nextOpts.includes(q.mcqExpectedAnswer)
                            ? q.mcqExpectedAnswer
                            : (nextOpts[0] ?? "");
                        const nextIdx = Math.max(0, nextOpts.indexOf(nextExpected));
                        handleUpdateScreeningQuestion(q.id, {
                          type: "MCQ",
                          yesNoExpectedAnswer: savedYnExpected,
                          mcqOptions: nextOpts,
                          mcqExpectedAnswer: nextExpected,
                          options: nextOpts,
                          correctOptionIndex: nextIdx,
                          expectedAnswer: nextExpected,
                        });
                      }
                    }}
                    className="h-8 rounded-lg border border-line bg-white px-2.5 text-xs font-medium text-ink"
                  >
                    <option value="MCQ">Multiple choice</option>
                    <option value="YES_NO">Yes / No</option>
                  </select>

                  <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={q.required ?? true}
                      onClick={() => handleUpdateScreeningQuestion(q.id, { required: !(q.required ?? true) })}
                      className={`relative h-5 w-9 rounded-full transition-colors ${q.required ?? true ? "bg-[#007EA7]" : "bg-slate-300"}`}
                    >
                      <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${q.required ?? true ? "translate-x-4" : ""}`} />
                    </button>
                    <span>Required</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => handleDeleteScreeningQuestion(q.id)}
                    className="text-ink-muted hover:text-rose-600 p-1 transition-colors cursor-pointer"
                    title="Delete"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={handleSaveScreeningQuestions}
            className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] px-5 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
          >
            Save questions
          </button>
        </div>

      </section>
    </div>
  );
}
