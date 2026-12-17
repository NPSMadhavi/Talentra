import { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Plus,
  Sparkle,
  Trash,
  User,
  Users,
  Video,
  Eye,
  Alert,
  X,
  Filter,
} from "@/components/ui/icons";
import { sendEmailNotification } from "@/lib/emailService";
import { AdminInterviewRoomModal, type AdminInterviewerInfo } from "./AdminInterviewRoomModal";

export type MeetingMode = "LIVEKIT_VIDEO" | "GOOGLE_MEET" | "MS_TEAMS" | "OFFLINE";
export type SlotFilter = "ALL" | "AVAILABLE" | "BOOKED" | "OVERDUE" | "COMPLETED" | "SELECTED_DATE";

export interface InterviewSlotItem {
  id: string;
  jobId: string;
  jobTitle: string;
  roundNumber: number;
  roundName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  interviewerName: string;
  interviewerEmail: string;
  conductedByName?: string;
  conductedByEmail?: string;
  mode: MeetingMode;
  status: "AVAILABLE" | "BOOKED" | "COMPLETED" | "CANCELLED";
  bookedCandidateId?: string;
  bookedCandidateName?: string;
  bookedCandidateEmail?: string;
  meetingLink?: string;
  notes?: string;
  createdAt: string;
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
}

interface InterviewSlotsModuleProps {
  jobs: JobItem[];
  applications: ApplicationItem[];
  tenant: { slug: string; name: string };
  currentAdmin?: AdminInterviewerInfo;
}

// Standard Assessment Rounds for slot assignment (0 = Shared Global Pool for all rounds)
const STANDARD_ROUNDS = [
  { roundNumber: 0, name: "All Rounds (Shared Pool)", duration: 60 },
  { roundNumber: 1, name: "Round 1: Technical & Architecture Practical Assignment", duration: 60 },
  { roundNumber: 2, name: "Round 2: Live Technical & System Deep-Dive", duration: 45 },
  { roundNumber: 3, name: "Round 3: Leadership, Product Strategy & Culture Alignment", duration: 45 },
];

export const PRESET_INTERVIEWERS = [
  { name: "Shared Interview Panel", email: "panel@brutallyhired.com", title: "Shared / All Interviewers" },
  { name: "Tanuja HR", email: "hr@brutallyhired.com", title: "Talent Acquisition Lead" },
  { name: "Arun K. (Principal Architect)", email: "arun@brutallyhired.com", title: "Principal System Architect" },
  { name: "Vikram M. (Staff Engineer)", email: "vikram@brutallyhired.com", title: "Staff Backend Engineer" },
  { name: "Sarah L. (Engineering Lead)", email: "sarah@brutallyhired.com", title: "Engineering Lead" },
  { name: "Lead System Architect", email: "architect@brutallyhired.com", title: "Lead Architect" },
  { name: "CUSTOM", email: "", title: "+ Custom Interviewer..." },
];

function formatTime12h(timeStr: string): string {
  if (!timeStr) return "";
  const [hStr = "0", mStr = "00"] = timeStr.split(":");
  let h = parseInt(hStr, 10);
  const m = mStr.padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${m} ${ampm}`;
}

function formatLocalDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatSelectedDateHuman(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split("-").map(Number);
    if (!y || !m || !d) return dateStr;
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  } catch {
    return dateStr;
  }
}

function formatShortDate(dateStr: string): string {
  try {
    const [year, month, day] = dateStr.split("-").map(Number);
    if (!year || !month || !day) return dateStr;
    return new Date(year, month - 1, day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  } catch {
    return dateStr;
  }
}

function formatSlotTime(time: string): string {
  return formatTime12h(time).toLowerCase();
}

function formatSelectedDateHeading(dateStr: string): string {
  try {
    const [year, month, day] = dateStr.split("-").map(Number);
    if (!year || !month || !day) return dateStr;
    return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  } catch {
    return dateStr;
  }
}

function parseTimeMinutes(timeStr: string): number {
  const [h = 0, m = 0] = (timeStr || "00:00").split(":").map(Number);
  return h * 60 + m;
}

function toTimeString(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function isSlotTimeInPast(dateStr: string, startTime: string): boolean {
  if (!dateStr || !startTime) return false;
  const dt = new Date(`${dateStr}T${startTime}:00`);
  if (Number.isNaN(dt.getTime())) return false;
  return dt.getTime() <= Date.now();
}

export function getMeetingModeLabel(mode: MeetingMode): string {
  switch (mode) {
    case "LIVEKIT_VIDEO":
      return "LiveKit Video Room";
    case "GOOGLE_MEET":
      return "Google Meet";
    case "MS_TEAMS":
      return "Microsoft Teams";
    case "OFFLINE":
      return "Offline / In-Person";
    default:
      return "LiveKit Video Room";
  }
}

export function generateMeetingLink(mode: MeetingMode, jobId: string, roundNum: number): string {
  const token = Math.random().toString(36).substring(2, 9);
  switch (mode) {
    case "LIVEKIT_VIDEO":
      return `https://meet.livekit.io/bh-${jobId.slice(0, 4)}-r${roundNum}-${token}`;
    case "GOOGLE_MEET":
      return `https://meet.google.com/bh-${token.slice(0, 3)}-${token.slice(3, 7)}`;
    case "MS_TEAMS":
      return `https://teams.microsoft.com/l/meetup-join/19:meeting_${token}@thread.v2/0`;
    case "OFFLINE":
      return "Brutallyhired HQ, 4th Floor, Executive Interview Suite A";
    default:
      return `https://meet.livekit.io/bh-${jobId.slice(0, 4)}-r${roundNum}-${token}`;
  }
}

/**
 * Checks for overlapping time slots for the same interviewer on the same date.
 * Returns overlap status and descriptive reason if a clash or duplicate is found.
 */
export function checkInterviewerOverlap(
  newSlot: { date: string; startTime: string; endTime: string; interviewerName: string; interviewerEmail?: string; id?: string },
  allSlots: InterviewSlotItem[],
): { hasOverlap: boolean; reason?: string; conflictingSlot?: InterviewSlotItem } {
  const [sH = 0, sM = 0] = newSlot.startTime.split(":").map(Number);
  const [eH = 0, eM = 0] = newSlot.endTime.split(":").map(Number);
  const newStart = sH * 60 + sM;
  const newEnd = eH * 60 + eM;

  const newHostName = newSlot.interviewerName.trim().toLowerCase();
  const newHostEmail = (newSlot.interviewerEmail || "").trim().toLowerCase();

  for (const slot of allSlots) {
    if (newSlot.id && slot.id === newSlot.id) continue;
    if (slot.status === "COMPLETED" || slot.status === "CANCELLED") continue;
    if (slot.date !== newSlot.date) continue;

    const sameHost =
      (newHostEmail && slot.interviewerEmail && slot.interviewerEmail.toLowerCase() === newHostEmail) ||
      (newHostName && slot.interviewerName && slot.interviewerName.toLowerCase() === newHostName);

    if (sameHost) {
      const [exSH = 0, exSM = 0] = slot.startTime.split(":").map(Number);
      const [exEH = 0, exEM = 0] = slot.endTime.split(":").map(Number);
      const exStart = exSH * 60 + exSM;
      const exEnd = exEH * 60 + exEM;

      // Duplicate check (exact same start and end)
      if (exStart === newStart && exEnd === newEnd) {
        return {
          hasOverlap: true,
          reason: `Duplicate slot: A slot from ${formatTime12h(slot.startTime)} to ${formatTime12h(slot.endTime)} already exists for ${slot.interviewerName}.`,
          conflictingSlot: slot,
        };
      }

      // Overlap check (any interval intersection)
      if (Math.max(newStart, exStart) < Math.min(newEnd, exEnd)) {
        return {
          hasOverlap: true,
          reason: `Schedule clash: ${slot.interviewerName} already has an interview scheduled from ${formatTime12h(slot.startTime)} to ${formatTime12h(slot.endTime)} on this date (${slot.roundName}).`,
          conflictingSlot: slot,
        };
      }
    }
  }

  return { hasOverlap: false };
}

const EditIcon = ({ size = 14, className = "" }: { size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
  </svg>
);

const MoreVertical = ({ size = 14, className = "" }: { size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="1.5" />
    <circle cx="12" cy="5" r="1.5" />
    <circle cx="12" cy="19" r="1.5" />
  </svg>
);

const CalendarSync = ({ size = 14, className = "" }: { size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
    <path d="M16 21h5v-5" />
  </svg>
);

export function InterviewSlotsModule({ jobs, applications, tenant, currentAdmin }: InterviewSlotsModuleProps) {
  const pad = (n: number) => String(n).padStart(2, "0");

  // Logged-in interviewer identity (derived from login session, never from a dropdown)
  const activeInterviewer: AdminInterviewerInfo = useMemo(() => {
    if (currentAdmin?.name) return currentAdmin;
    const email = sessionStorage.getItem("admin_email") || "admin@brutallyhired.com";
    const name = sessionStorage.getItem("admin_name") || (email === "admin@brutallyhired.com" ? "Tanuja HR" : email.split("@")[0] || "Interviewer");
    const role = sessionStorage.getItem("admin_role") || "ADMIN";
    return { name, email, role };
  }, [currentAdmin]);

  // Selected Job Role
  const [selectedJobId, setSelectedJobId] = useState<string>(() => jobs[0]?.id || "default");
  const selectedJob = jobs.find((j) => j.id === selectedJobId) || jobs[0] || {
    id: "default",
    title: "Software Developer",
    department: "Engineering",
    location: "Visakhapatnam (Hybrid)",
    experience: "1+ years",
    keywords: "TypeScript, React, Node.js",
    workplaceType: "HYBRID",
    status: "OPEN",
    applicantCount: 1,
    externalRef: "software-developer",
  };

  // Selected Round Number (1, 2, 3)
  const [selectedRoundNum, setSelectedRoundNum] = useState<number>(0);
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [fromDate, setFromDate] = useState<string>(() => formatLocalDateInput(new Date()));
  const [toDate, setToDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 6);
    return formatLocalDateInput(d);
  });
  const selectedRound = STANDARD_ROUNDS.find((r) => r.roundNumber === selectedRoundNum) || STANDARD_ROUNDS[0]!;

  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string>(() => formatLocalDateInput(new Date()));

  // Slots State
  const [slots, setSlots] = useState<InterviewSlotItem[]>(() => {
    try {
      const saved = localStorage.getItem("bh_interview_slots_all");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}

    const sampleDate = formatLocalDateInput(new Date());
    return [
      {
        id: "slot-sample-1",
        jobId: jobs[0]?.id || "default",
        jobTitle: jobs[0]?.title || "Software Developer",
        roundNumber: 1,
        roundName: "Round 1: Technical & Architecture Practical Assignment",
        date: sampleDate,
        startTime: "10:00",
        endTime: "11:00",
        durationMinutes: 60,
        interviewerName: "Tanuja HR",
        interviewerEmail: "hr@brutallyhired.com",
        mode: "LIVEKIT_VIDEO",
        status: "COMPLETED",
        meetingLink: `https://meet.livekit.io/brutallyhired-r1-tech-100`,
        createdAt: new Date().toISOString(),
      },
      {
        id: "slot-sample-2",
        jobId: jobs[0]?.id || "default",
        jobTitle: jobs[0]?.title || "Software Developer",
        roundNumber: 1,
        roundName: "Round 1: Technical & Architecture Practical Assignment",
        date: sampleDate,
        startTime: "11:30",
        endTime: "12:30",
        durationMinutes: 60,
        interviewerName: "Tanuja HR",
        interviewerEmail: "hr@brutallyhired.com",
        mode: "LIVEKIT_VIDEO",
        status: "AVAILABLE",
        meetingLink: `https://meet.livekit.io/brutallyhired-r1-tech-1130`,
        createdAt: new Date().toISOString(),
      },
      {
        id: "slot-sample-3",
        jobId: jobs[0]?.id || "default",
        jobTitle: jobs[0]?.title || "Software Developer",
        roundNumber: 1,
        roundName: "Round 1: Technical & Architecture Practical Assignment",
        date: sampleDate,
        startTime: "14:00",
        endTime: "15:00",
        durationMinutes: 60,
        interviewerName: "Tanuja HR",
        interviewerEmail: "hr@brutallyhired.com",
        mode: "LIVEKIT_VIDEO",
        status: "BOOKED",
        bookedCandidateId: applications[0]?.id || "app-101",
        bookedCandidateName: applications[0]?.candidateName || "Amirti Tanuja",
        bookedCandidateEmail: applications[0]?.email || "amirtitanuja12@gmail.com",
        meetingLink: `https://meet.livekit.io/brutallyhired-r1-tech-1400`,
        createdAt: new Date().toISOString(),
      },
      {
        id: "slot-sample-4",
        jobId: jobs[0]?.id || "default",
        jobTitle: jobs[0]?.title || "Software Developer",
        roundNumber: 1,
        roundName: "Round 1: Technical & Architecture Practical Assignment",
        date: sampleDate,
        startTime: "16:00",
        endTime: "17:00",
        durationMinutes: 60,
        interviewerName: "Tanuja HR",
        interviewerEmail: "hr@brutallyhired.com",
        mode: "LIVEKIT_VIDEO",
        status: "AVAILABLE",
        meetingLink: `https://meet.livekit.io/brutallyhired-r1-tech-1600`,
        createdAt: new Date().toISOString(),
      },
      {
        id: "slot-sample-5",
        jobId: jobs[0]?.id || "default",
        jobTitle: jobs[0]?.title || "Software Developer",
        roundNumber: 1,
        roundName: "Round 1: Technical & Architecture Practical Assignment",
        date: sampleDate,
        startTime: "17:00",
        endTime: "18:00",
        durationMinutes: 60,
        interviewerName: "Tanuja HR",
        interviewerEmail: "hr@brutallyhired.com",
        mode: "GOOGLE_MEET",
        status: "AVAILABLE",
        meetingLink: `https://meet.google.com/bh-abc-defg`,
        createdAt: new Date().toISOString(),
      },
      {
        id: "slot-sample-6",
        jobId: jobs[0]?.id || "default",
        jobTitle: jobs[0]?.title || "Software Developer",
        roundNumber: 1,
        roundName: "Round 1: Technical & Architecture Practical Assignment",
        date: sampleDate,
        startTime: "18:00",
        endTime: "19:00",
        durationMinutes: 60,
        interviewerName: "Tanuja HR",
        interviewerEmail: "hr@brutallyhired.com",
        mode: "MS_TEAMS",
        status: "AVAILABLE",
        meetingLink: `https://teams.microsoft.com/l/meetup-join/19:sample`,
        createdAt: new Date().toISOString(),
      },
      {
        id: "slot-sample-7",
        jobId: jobs[0]?.id || "default",
        jobTitle: jobs[0]?.title || "Software Developer",
        roundNumber: 1,
        roundName: "Round 1: Technical & Architecture Practical Assignment",
        date: "2026-11-24",
        startTime: "10:00",
        endTime: "11:00",
        durationMinutes: 60,
        interviewerName: "Tanuja HR",
        interviewerEmail: "hr@brutallyhired.com",
        mode: "LIVEKIT_VIDEO",
        status: "COMPLETED",
        meetingLink: `https://meet.livekit.io/brutallyhired-r1-tech-24`,
        createdAt: new Date().toISOString(),
      },
      {
        id: "slot-sample-8",
        jobId: jobs[0]?.id || "default",
        jobTitle: jobs[0]?.title || "Software Developer",
        roundNumber: 1,
        roundName: "Round 1: Technical & Architecture Practical Assignment",
        date: "2026-11-26",
        startTime: "11:00",
        endTime: "12:00",
        durationMinutes: 60,
        interviewerName: "Tanuja HR",
        interviewerEmail: "hr@brutallyhired.com",
        mode: "OFFLINE",
        status: "AVAILABLE",
        meetingLink: "Brutallyhired HQ, 4th Floor, Suite A",
        createdAt: new Date().toISOString(),
      },
    ];
  });

  // Generator State
  const [selectedInterviewerPreset, setSelectedInterviewerPreset] = useState<string>("Shared Interview Panel");
  const [genInterviewer, setGenInterviewer] = useState<string>("Shared Interview Panel");
  const [genEmail, setGenEmail] = useState<string>("panel@brutallyhired.com");
  const [genMode, setGenMode] = useState<MeetingMode>("LIVEKIT_VIDEO");
  const [genStartTime, setGenStartTime] = useState<string>("10:00");
  const [genEndTime, setGenEndTime] = useState<string>("17:00");
  const [genIntervalMinutes, setGenIntervalMinutes] = useState<number>(60);
  const [genBreakMinutes, setGenBreakMinutes] = useState<number>(0);
  const [durationText, setDurationText] = useState<string>("60");
  const [breakText, setBreakText] = useState<string>("0");

  // Filter State for Configured Slots
  const [slotFilter, setSlotFilter] = useState<SlotFilter>("ALL");

  // Notifications and Active Menus
  const [notice, setNotice] = useState<string>("");

  useEffect(() => {
    if (!notice) return;
    const isErr = /could not|error|invalid|please/i.test(notice);
    window.dispatchEvent(new CustomEvent("bh_admin_toast", { detail: { message: notice, type: isErr ? "error" : "success" } }));
  }, [notice]);
  const [copiedSlotId, setCopiedSlotId] = useState<string | null>(null);
  const [activeMenuSlotId, setActiveMenuSlotId] = useState<string | null>(null);

  // Modals State
  const [viewingSlot, setViewingSlot] = useState<InterviewSlotItem | null>(null);
  const [bookingSlot, setBookingSlot] = useState<InterviewSlotItem | null>(null);
  const [deletingSlot, setDeletingSlot] = useState<InterviewSlotItem | null>(null);
  const [reschedulingSlot, setReschedulingSlot] = useState<InterviewSlotItem | null>(null);
  const [cancellingSlot, setCancellingSlot] = useState<InterviewSlotItem | null>(null);
  const [completingSlot, setCompletingSlot] = useState<InterviewSlotItem | null>(null);
  const [joiningSlot, setJoiningSlot] = useState<InterviewSlotItem | null>(null);

  // Dynamic Custom Slot Modal State
  const [customSlotOpen, setCustomSlotOpen] = useState(false);
  const [customSlotDate, setCustomSlotDate] = useState<string>(() => formatLocalDateInput(new Date()));
  const [customSlotStart, setCustomSlotStart] = useState<string>("10:00");
  const [customSlotDuration, setCustomSlotDuration] = useState<number>(60);
  const [customSlotDurationText, setCustomSlotDurationText] = useState<string>("60");
  const [customSlotEnd, setCustomSlotEnd] = useState<string>("11:00");

  const openCustomSlotModal = (dateStr?: string, startStr?: string) => {
    const d = dateStr || selectedDate || formatLocalDateInput(new Date());
    const todayIso = formatLocalDateInput(new Date());
    let s = startStr || genStartTime || "10:00";
    if (d === todayIso && isSlotTimeInPast(d, s)) {
      const now = new Date();
      const nextMins = Math.ceil((now.getHours() * 60 + now.getMinutes() + 15) / 15) * 15;
      s = toTimeString(Math.min(23 * 60 + 30, nextMins));
    }
    const dur = Math.max(1, Number(genIntervalMinutes) || 60);
    setCustomSlotDate(d);
    setCustomSlotStart(s);
    setCustomSlotDuration(dur);
    setCustomSlotDurationText(String(dur));
    setCustomSlotEnd(toTimeString(parseTimeMinutes(s) + dur));
    setCustomSlotOpen(true);
  };

  const openInterviewRoomInNewTab = (slot: InterviewSlotItem) => {
    if (slot.date && slot.startTime) {
      const slotStart = new Date(`${slot.date}T${slot.startTime}:00`);
      if (!Number.isNaN(slotStart.getTime())) {
        const minsUntil = Math.ceil((slotStart.getTime() - Date.now()) / 60000);
        if (minsUntil > 5) {
          setNotice(`Interview room opens 5 minutes before scheduled time (${minsUntil}m remaining).`);
          setTimeout(() => setNotice(""), 3500);
          return;
        }
      }
    }
    const params = new URLSearchParams({
      tenant: tenant.slug,
      roomName: `bh-slot-${slot.id}`,
      slotId: slot.id,
      candidateId: slot.bookedCandidateId || "",
      candidateName: slot.bookedCandidateName || "Candidate",
      candidateEmail: slot.bookedCandidateEmail || "",
      jobTitle: slot.jobTitle || "",
      roundName: slot.roundNumber === 0 ? "Interview Session" : slot.roundName,
      scheduledTimeLabel: `${formatSelectedDateHuman(slot.date)} • ${formatTime12h(slot.startTime)} – ${formatTime12h(slot.endTime)}`,
      interviewerName: activeInterviewer.name,
      interviewerEmail: activeInterviewer.email,
    });
    window.open(`/admin/interview-room?${params.toString()}`, "_blank", "noopener,noreferrer");
  };

  // Reschedule Form Fields
  const [rescheduleDate, setRescheduleDate] = useState<string>("");
  const [rescheduleStartTime, setRescheduleStartTime] = useState<string>("");
  const [rescheduleEndTime, setRescheduleEndTime] = useState<string>("");
  const [rescheduleReason, setRescheduleReason] = useState<string>("");

  // Cancel Form Fields
  const [cancelReason, setCancelReason] = useState<string>("Candidate schedule adjustment request");
  const [cancelReleaseSlot, setCancelReleaseSlot] = useState<boolean>(true);

  // Complete Form Fields
  const [completeNotes, setCompleteNotes] = useState<string>("");

  // Close menus on outside click
  useEffect(() => {
    const handleGlobalClick = () => setActiveMenuSlotId(null);
    window.addEventListener("click", handleGlobalClick);
    return () => window.removeEventListener("click", handleGlobalClick);
  }, []);

  // ── BACKEND INTEGRATION: Fetch slots from DB on mount ──
  useEffect(() => {
    let active = true;
    async function loadBackendSlots() {
      try {
        const res = await fetch(`/api/t/${tenant.slug}/interview-slots`);
        if (res.ok) {
          const data = await res.json();
          if (active && data?.slots && Array.isArray(data.slots) && data.slots.length > 0) {
            setSlots(data.slots);
            localStorage.setItem("bh_interview_slots_all", JSON.stringify(data.slots));
          }
        }
      } catch (err) {
        console.warn("Backend slots fetch note:", err);
      }
    }
    loadBackendSlots();
    return () => {
      active = false;
    };
  }, [tenant.slug]);

  // Synchronize state and persist to backend and database
  const syncSlots = async (updatedList: InterviewSlotItem[]) => {
    setSlots(updatedList);
    localStorage.setItem("bh_interview_slots_all", JSON.stringify(updatedList));

    try {
      await fetch(`/api/t/${tenant.slug}/interview-slots`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({ slots: updatedList }),
      });
    } catch (err) {
      console.warn("Backend slots sync warning:", err);
    }
  };

  // Helper to determine if a slot's time window has elapsed
  const isSlotElapsed = (slot: InterviewSlotItem): boolean => {
    try {
      const [y, m, d] = slot.date.split("-").map(Number);
      const [h = 23, min = 59] = (slot.endTime || "23:59").split(":").map(Number);
      if (!y || !m || !d) return false;
      const slotEnd = new Date(y, m - 1, d, h, min, 0);
      return slotEnd.getTime() < Date.now();
    } catch {
      return false;
    }
  };

  const isSlotCompleted = (slot: InterviewSlotItem): boolean => {
    return slot.status === "COMPLETED";
  };

  // Single unified view: show all slots across all rounds
  const currentSlots = useMemo(() => {
    return slots;
  }, [slots]);

  // Slots specifically for the selected date on the calendar
  const dateSlots = useMemo(() => {
    return currentSlots.filter((s) => s.date === selectedDate);
  }, [currentSlots, selectedDate]);

  const handleSelectCalendarDate = (dateIso: string) => {
    setSelectedDate(dateIso);
    setFromDate(dateIso);
    setToDate(dateIso);
    const dayExisting = currentSlots
      .filter((s) => s.date === dateIso)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    if (dayExisting.length > 0) {
      const first = dayExisting[0]!;
      const last = dayExisting[dayExisting.length - 1]!;
      setGenStartTime(first.startTime);
      setGenEndTime(last.endTime);
      const dur = Math.max(1, first.durationMinutes || 60);
      setGenIntervalMinutes(dur);
      setDurationText(String(dur));
    }
  };

  // Filtered slots for bottom section
  const filteredSlots = useMemo(() => {
    switch (slotFilter) {
      case "AVAILABLE":
        return currentSlots.filter((s) => s.status === "AVAILABLE" && !isSlotElapsed(s));
      case "BOOKED":
        return currentSlots.filter((s) => s.status === "BOOKED");
      case "OVERDUE":
        return currentSlots.filter((s) => s.status === "AVAILABLE" && isSlotElapsed(s));
      case "COMPLETED":
        return currentSlots.filter((s) => s.status === "COMPLETED");
      case "SELECTED_DATE":
        return currentSlots.filter((s) => s.date === selectedDate);
      case "ALL":
      default:
        return currentSlots;
    }
  }, [currentSlots, slotFilter, selectedDate]);

  // Group filtered slots by date
  const groupedSlotsByDate = useMemo(() => {
    const groups: Record<string, InterviewSlotItem[]> = {};
    for (const slot of filteredSlots) {
      const existing = groups[slot.date];
      if (existing) {
        existing.push(slot);
      } else {
        groups[slot.date] = [slot];
      }
    }
    // Sort slots within each date chronologically by startTime
    for (const d of Object.keys(groups)) {
      const list = groups[d];
      if (list) {
        list.sort((a, b) => a.startTime.localeCompare(b.startTime));
      }
    }
    return groups;
  }, [filteredSlots]);

  // Recent dates visible at top (descending chronological order)
  const sortedDates = useMemo(() => {
    return Object.keys(groupedSlotsByDate).sort((a, b) => b.localeCompare(a));
  }, [groupedSlotsByDate]);

  // Accordion Expand/Collapse State (keyed by date string YYYY-MM-DD)
  const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>({});

  // Date-wise pagination state
  const [datePage, setDatePage] = useState<number>(1);
  const DATES_PER_PAGE = 5;
  const totalDatePages = Math.max(1, Math.ceil(sortedDates.length / DATES_PER_PAGE));

  // Reset or adjust page if out of bounds
  useEffect(() => {
    if (datePage > totalDatePages) {
      setDatePage(1);
    }
  }, [totalDatePages, datePage]);

  // Sliced dates for current page
  const paginatedDates = useMemo(() => {
    const start = (datePage - 1) * DATES_PER_PAGE;
    return sortedDates.slice(start, start + DATES_PER_PAGE);
  }, [sortedDates, datePage]);

  // Accordion toggle helper: check if date is expanded in the bottom section
  const isDateExpanded = (d: string): boolean => {
    return !!expandedDates[d];
  };

  // When clicking on a particular date in the bottom section:
  // ONLY toggle that date's dropdown in the bottom part.
  // Independent from calendar (does NOT change calendar selection or selectedDate).
  const handleToggleDate = (d: string) => {
    setExpandedDates((prev) => ({
      ...prev,
      [d]: !prev[d],
    }));
  };

  const handleExpandAll = () => {
    const next: Record<string, boolean> = {};
    sortedDates.forEach((d) => {
      next[d] = true;
    });
    setExpandedDates(next);
  };

  const handleCollapseAll = () => {
    const next: Record<string, boolean> = {};
    sortedDates.forEach((d) => {
      next[d] = false;
    });
    setExpandedDates(next);
  };

  // Handle Preset Interviewer Selection
  const handleSelectInterviewerPreset = (val: string) => {
    setSelectedInterviewerPreset(val);
    if (val === "CUSTOM") {
      setGenInterviewer("");
      setGenEmail("");
    } else {
      const found = PRESET_INTERVIEWERS.find((p) => p.name === val);
      if (found) {
        setGenInterviewer(found.name);
        setGenEmail(found.email);
      }
    }
  };

  const buildSlotsForDate = (targetDate: string, existingForKeep: InterviewSlotItem[]) => {
    const hostName = activeInterviewer.name;
    const hostEmail = activeInterviewer.email;
    const [startH = 10, startM = 0] = genStartTime.split(":").map(Number);
    const [endH = 17, endM = 0] = genEndTime.split(":").map(Number);
    const startTotal = startH * 60 + startM;
    const endTotal = endH * 60 + endM;
    if (endTotal <= startTotal) return [];

    const todayIso = formatLocalDateInput(new Date());
    if (targetDate < todayIso) return [];

    const interval = Math.max(1, Number(genIntervalMinutes) || 60);
    const breakBuffer = Math.max(0, Number(genBreakMinutes) || 0);
    const toTime = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

    const generated: InterviewSlotItem[] = [];
    let cur = startTotal;
    while (cur + interval <= endTotal) {
      const sTime = toTime(cur);
      const eTime = toTime(cur + interval);
      const inPast = isSlotTimeInPast(targetDate, sTime);
      const clashesBooked = existingForKeep.some(
        (ex) => ex.date === targetDate && !(eTime <= ex.startTime || sTime >= ex.endTime)
      );
      if (!inPast && !clashesBooked) {
        generated.push({
          id: `slot-${targetDate}-${sTime.replace(":", "")}-${Math.random().toString(36).slice(2, 6)}`,
          jobId: selectedRoundNum === 0 ? "all" : selectedJob.id,
          jobTitle: selectedRoundNum === 0 ? "All Roles" : selectedJob.title,
          roundNumber: selectedRoundNum,
          roundName: selectedRound.name,
          date: targetDate,
          startTime: sTime,
          endTime: eTime,
          durationMinutes: interval,
          interviewerName: hostName,
          interviewerEmail: hostEmail,
          mode: genMode,
          status: "AVAILABLE",
          meetingLink: generateMeetingLink(genMode, selectedJob.id, selectedRoundNum),
          createdAt: new Date().toISOString(),
        });
      }
      cur += interval + breakBuffer;
    }
    return generated;
  };

  /**
   * Reflows all open (AVAILABLE) slots on `targetDate` around fixed slots
   * (BOOKED, COMPLETED, and `anchorSlot`), respecting slot duration & break gap.
   */
  const reflowDaySlots = (
    targetDate: string,
    anchorSlot: InterviewSlotItem | null,
    sourceSlots: InterviewSlotItem[],
  ): InterviewSlotItem[] => {
    const dayStart = parseTimeMinutes(genStartTime || "10:00");
    const dayEnd = parseTimeMinutes(genEndTime || "17:00");
    const interval = Math.max(1, Number(genIntervalMinutes) || 60);
    const gap = Math.max(0, Number(genBreakMinutes) || 0);
    const todayIso = formatLocalDateInput(new Date());

    const otherDateSlots = sourceSlots.filter((s) => s.date !== targetDate);
    const lockedOnDate = sourceSlots.filter(
      (s) =>
        s.date === targetDate &&
        (s.status === "BOOKED" || s.status === "COMPLETED") &&
        (!anchorSlot || s.id !== anchorSlot.id),
    );
    const fixedSlots: InterviewSlotItem[] = anchorSlot
      ? [...lockedOnDate, anchorSlot]
      : [...lockedOnDate];

    const fixedIntervals = fixedSlots
      .map((s) => ({
        start: parseTimeMinutes(s.startTime),
        end: parseTimeMinutes(s.endTime),
      }))
      .sort((a, b) => a.start - b.start);

    const reflowedOpen: InterviewSlotItem[] = [];
    if (dayEnd > dayStart && targetDate >= todayIso) {
      let cur = dayStart;
      while (cur + interval <= dayEnd) {
        const candidateEnd = cur + interval;
        const sTime = toTimeString(cur);
        if (isSlotTimeInPast(targetDate, sTime)) {
          cur += interval + gap;
          continue;
        }
        const clash = fixedIntervals.find((f) => !(candidateEnd <= f.start || cur >= f.end));
        if (clash) {
          cur = Math.max(cur + 1, clash.end + gap);
          continue;
        }
        const eTime = toTimeString(candidateEnd);
        reflowedOpen.push({
          id: `slot-${targetDate}-${sTime.replace(":", "")}-${Math.random().toString(36).slice(2, 6)}`,
          jobId: selectedRoundNum === 0 ? "all" : selectedJob.id,
          jobTitle: selectedRoundNum === 0 ? "All Roles" : selectedJob.title,
          roundNumber: selectedRoundNum,
          roundName: selectedRound.name,
          date: targetDate,
          startTime: sTime,
          endTime: eTime,
          durationMinutes: interval,
          interviewerName: activeInterviewer.name,
          interviewerEmail: activeInterviewer.email,
          mode: genMode,
          status: "AVAILABLE",
          meetingLink: generateMeetingLink(genMode, selectedJob.id, selectedRoundNum),
          createdAt: new Date().toISOString(),
        });
        cur += interval + gap;
      }
    }

    const mergedDay = [...fixedSlots, ...reflowedOpen].sort((a, b) =>
      a.startTime.localeCompare(b.startTime),
    );
    return [...otherDateSlots, ...mergedDay];
  };

  const handleCreateCustomSlot = async () => {
    const startMin = parseTimeMinutes(customSlotStart);
    const endMin = parseTimeMinutes(customSlotEnd);
    if (!customSlotDate) {
      setNotice("Please choose a date for the custom slot.");
      return;
    }
    if (isSlotTimeInPast(customSlotDate, toTimeString(startMin))) {
      setNotice("Cannot create a slot in the past. Please choose a future date or time.");
      return;
    }
    if (endMin <= startMin) {
      setNotice("End time must be later than start time.");
      return;
    }
    const duration = endMin - startMin;

    // Only block if overlapping an already BOOKED or COMPLETED slot
    const bookedClash = slots.find(
      (s) =>
        s.date === customSlotDate &&
        (s.status === "BOOKED" || s.status === "COMPLETED") &&
        !(endMin <= parseTimeMinutes(s.startTime) || startMin >= parseTimeMinutes(s.endTime)),
    );
    if (bookedClash) {
      setNotice(
        `Clashes with booked interview (${formatTime12h(bookedClash.startTime)} – ${formatTime12h(bookedClash.endTime)}).`,
      );
      return;
    }

    const newSlot: InterviewSlotItem = {
      id: `slot-${customSlotDate}-${customSlotStart.replace(":", "")}-${Math.random().toString(36).slice(2, 6)}`,
      jobId: selectedRoundNum === 0 ? "all" : selectedJob.id,
      jobTitle: selectedRoundNum === 0 ? "All Roles" : selectedJob.title,
      roundNumber: selectedRoundNum,
      roundName: selectedRound.name,
      date: customSlotDate,
      startTime: toTimeString(startMin),
      endTime: toTimeString(endMin),
      durationMinutes: duration,
      interviewerName: activeInterviewer.name,
      interviewerEmail: activeInterviewer.email,
      mode: genMode,
      status: "AVAILABLE",
      meetingLink: generateMeetingLink(genMode, selectedJob.id, selectedRoundNum),
      createdAt: new Date().toISOString(),
    };

    const nextSlots = reflowDaySlots(customSlotDate, newSlot, slots);

    await syncSlots(nextSlots);
    setSelectedDate(customSlotDate);
    setCustomSlotOpen(false);
    setNotice(
      `Created ${formatTime12h(newSlot.startTime)} – ${formatTime12h(newSlot.endTime)} and adjusted ${formatShortDate(customSlotDate)}'s slots.`,
    );
    setTimeout(() => setNotice(""), 4000);
  };

  // Generate / Replace unbooked slots for the Selected Date using center timing, duration, and break gap
  const handleGenerateSlotsByInterval = async () => {
    if (!selectedDate) {
      setNotice("Please select a date on the calendar first!");
      setTimeout(() => setNotice(""), 3000);
      return;
    }
    const [startH = 10, startM = 0] = genStartTime.split(":").map(Number);
    const [endH = 17, endM = 0] = genEndTime.split(":").map(Number);
    if (endH * 60 + endM <= startH * 60 + startM) {
      setNotice("End time must be later than start time!");
      setTimeout(() => setNotice(""), 3000);
      return;
    }

    // Preserve BOOKED and COMPLETED slots on selectedDate; replace AVAILABLE slots with updated timing/duration/gap
    const kept = slots.filter(
      (s) => s.date !== selectedDate || s.status === "BOOKED" || s.status === "COMPLETED"
    );
    const newSlots = buildSlotsForDate(selectedDate, kept);
    if (newSlots.length === 0) {
      setNotice("Interval is too long for the selected time window.");
      setTimeout(() => setNotice(""), 3500);
      return;
    }
    await syncSlots([...kept, ...newSlots]);
    setNotice(`Generated ${newSlots.length} slots (${genIntervalMinutes}m, ${genBreakMinutes}m gap) for ${selectedDate}.`);
    setTimeout(() => setNotice(""), 3500);
  };

  // Apply center timing, slot duration, and break gap to ALL configured dates at once
  const handleApplyTimingToAllDates = async () => {
    const [startH = 10, startM = 0] = genStartTime.split(":").map(Number);
    const [endH = 17, endM = 0] = genEndTime.split(":").map(Number);
    if (endH * 60 + endM <= startH * 60 + startM) {
      setNotice("End time must be later than start time!");
      setTimeout(() => setNotice(""), 3000);
      return;
    }

    const datesToUpdate = Array.from(new Set([selectedDate, ...slots.map((s) => s.date)].filter(Boolean)));
    const kept = slots.filter((s) => s.status === "BOOKED" || s.status === "COMPLETED");
    const regenerated = datesToUpdate.flatMap((d) => buildSlotsForDate(d, kept));
    await syncSlots([...kept, ...regenerated]);
    setNotice(`Applied ${genStartTime}–${genEndTime} (${genIntervalMinutes}m, ${genBreakMinutes}m gap) across ${datesToUpdate.length} date(s).`);
    setTimeout(() => setNotice(""), 4000);
  };

  // Delete slot
  const handleDeleteSlot = async (slotId: string) => {
    const updated = slots.filter((s) => s.id !== slotId);
    await syncSlots(updated);
  };

  // Assign candidate to slot and send booking confirmation email
  const handleAssignCandidateToSlot = async (slotId: string, candidateId: string) => {
    const candidate = applications.find((a) => a.id === candidateId);
    if (!candidate) return;

    const slot = slots.find((s) => s.id === slotId);
    if (!slot) return;

    const bookedSlot: InterviewSlotItem = {
      ...slot,
      status: "BOOKED",
      bookedCandidateId: candidate.id,
      bookedCandidateName: candidate.candidateName || "Candidate",
      bookedCandidateEmail: candidate.email,
    };
    const withoutSlot = slots.filter((s) => s.id !== slotId);
    const updated = reflowDaySlots(slot.date, bookedSlot, withoutSlot);

    await syncSlots(updated);
    setBookingSlot(null);

    // Sync to bh_admin_interviews & candidate application
    try {
      const rawSched = localStorage.getItem("bh_admin_interviews");
      let parsed: Record<string, any> = {};
      if (rawSched) {
        try {
          const loaded = JSON.parse(rawSched);
          if (loaded && !Array.isArray(loaded)) parsed = loaded;
        } catch {}
      }
      const [sh = "10", sm = "00"] = slot.startTime.split(":");
      const [eh = "11", em = "00"] = slot.endTime.split(":");
      const sDate = new Date(`${slot.date}T${sh.padStart(2, "0")}:${sm.padStart(2, "0")}:00`);
      const eDate = new Date(`${slot.date}T${eh.padStart(2, "0")}:${em.padStart(2, "0")}:00`);
      const roundKey = `round-${selectedRound.roundNumber}`;
      parsed[`${candidate.id}_${roundKey}`] = {
        roundId: roundKey,
        appId: candidate.id,
        title: selectedRound.name,
        startsAt: sDate.toISOString(),
        endsAt: eDate.toISOString(),
        status: "SCHEDULED",
        panelists: slot.interviewerName,
      };
      parsed[roundKey] = parsed[`${candidate.id}_${roundKey}`];
      localStorage.setItem("bh_admin_interviews", JSON.stringify(parsed));

      const rawApps = localStorage.getItem("bh_admin_applications");
      if (rawApps) {
        const apps = JSON.parse(rawApps);
        if (Array.isArray(apps)) {
          const upApps = apps.map((a: any) =>
            a.id === candidate.id
              ? {
                  ...a,
                  stage: "INTERVIEW",
                  round1Passed: selectedRound.roundNumber >= 2 ? true : a.round1Passed,
                  round2Unlocked: selectedRound.roundNumber >= 2 ? true : a.round2Unlocked,
                  round2SlotBooked: selectedRound.roundNumber === 2 ? true : a.round2SlotBooked,
                }
              : a
          );
          localStorage.setItem("bh_admin_applications", JSON.stringify(upApps));
        }
      }
      window.dispatchEvent(new Event("storage"));
      window.dispatchEvent(new CustomEvent("bh_application_updated", { detail: { appId: candidate.id } }));
    } catch (err) {
      console.warn("Sync error in InterviewSlotsModule:", err);
    }

    // Send automatic booking confirmation email with meeting link
    try {
      const modeText = getMeetingModeLabel(slot.mode);
      const linkOrLoc =
        slot.mode === "OFFLINE"
          ? "Location: Brutallyhired HQ, Floor 4, Executive Interview Suite A"
          : `Meeting Room Link: ${slot.meetingLink || "LiveKit Proctored Room"}`;

      await sendEmailNotification({
        to: candidate.email,
        recipientName: candidate.candidateName || "Candidate",
        stage: "INTERVIEW",
        jobTitle: selectedJob.title,
        applicationId: candidate.id,
        roundNumber: selectedRound.roundNumber,
        portalPath: `/${tenant.slug}/applications/${candidate.id}/interviews`,
        tenantSlug: tenant.slug,
        customSubject: `Confirmed: Interview for ${selectedJob.title} (${selectedRound.name})`,
        customHeading: `Your Interview Slot is Confirmed!`,
        customBody: `Your interview for ${selectedRound.name} (${selectedJob.title}) has been confirmed for ${slot.date} from ${formatTime12h(slot.startTime)} to ${formatTime12h(slot.endTime)}. Interviewer Host: ${slot.interviewerName}. Meeting Mode: ${modeText}. ${linkOrLoc}.`,
      });
      setNotice(`✓ Assigned ${candidate.candidateName} & emailed slot confirmation!`);
    } catch {
      setNotice(`✓ Assigned ${candidate.candidateName} to slot.`);
    }

    setTimeout(() => setNotice(""), 3500);
  };

  // HR Reschedule Interview
  const handleOpenReschedule = (slot: InterviewSlotItem) => {
    setReschedulingSlot(slot);
    setRescheduleDate(slot.date);
    setRescheduleStartTime(slot.startTime);
    setRescheduleEndTime(slot.endTime);
    setRescheduleReason("");
  };

  const handleConfirmReschedule = async () => {
    if (!reschedulingSlot || !rescheduleDate || !rescheduleStartTime || !rescheduleEndTime) return;

    const rStart = parseTimeMinutes(rescheduleStartTime);
    const rEnd = parseTimeMinutes(rescheduleEndTime);
    if (rEnd <= rStart) {
      setNotice("End time must be later than start time.");
      return;
    }

    // Check overlap only against other BOOKED/COMPLETED slots; AVAILABLE slots will reflow automatically
    const nonOpenSlots = slots.filter((s) => s.status === "BOOKED" || s.status === "COMPLETED");
    const overlapCheck = checkInterviewerOverlap(
      {
        id: reschedulingSlot.id,
        date: rescheduleDate,
        startTime: rescheduleStartTime,
        endTime: rescheduleEndTime,
        interviewerName: reschedulingSlot.interviewerName,
        interviewerEmail: reschedulingSlot.interviewerEmail,
      },
      nonOpenSlots,
    );

    if (overlapCheck.hasOverlap) {
      setNotice(`⚠️ Cannot reschedule: ${overlapCheck.reason}`);
      setTimeout(() => setNotice(""), 4500);
      return;
    }

    const updatedSlot: InterviewSlotItem = {
      ...reschedulingSlot,
      date: rescheduleDate,
      startTime: rescheduleStartTime,
      endTime: rescheduleEndTime,
      durationMinutes: rEnd - rStart,
      status: "BOOKED",
    };

    const withoutOld = slots.filter((s) => s.id !== reschedulingSlot.id);
    const updated = reflowDaySlots(rescheduleDate, updatedSlot, withoutOld);

    await syncSlots(updated);

    // Call backend reschedule endpoint and send email
    try {
      await fetch(`/api/t/${tenant.slug}/interview-slots/reschedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slotId: reschedulingSlot.id,
          newDate: rescheduleDate,
          newStartTime: rescheduleStartTime,
          newEndTime: rescheduleEndTime,
          reason: rescheduleReason,
          candidateEmail: reschedulingSlot.bookedCandidateEmail,
          candidateName: reschedulingSlot.bookedCandidateName,
          jobTitle: reschedulingSlot.jobTitle,
          roundName: reschedulingSlot.roundName,
          meetingLink: reschedulingSlot.meetingLink,
          interviewerName: reschedulingSlot.interviewerName,
        }),
      });

      if (reschedulingSlot.bookedCandidateEmail) {
        await sendEmailNotification({
          to: reschedulingSlot.bookedCandidateEmail,
          recipientName: reschedulingSlot.bookedCandidateName || "Candidate",
          stage: "INTERVIEW",
          jobTitle: reschedulingSlot.jobTitle,
          portalPath: `/${tenant.slug}/interviews`,
          tenantSlug: tenant.slug,
          customSubject: `Rescheduled: Interview for ${reschedulingSlot.jobTitle} (${reschedulingSlot.roundName})`,
          customHeading: `Your Interview Has Been Rescheduled`,
          customBody: `Your interview session for ${reschedulingSlot.jobTitle} (${reschedulingSlot.roundName}) has been rescheduled to ${rescheduleDate} from ${formatTime12h(rescheduleStartTime)} to ${formatTime12h(rescheduleEndTime)}.${rescheduleReason ? ` Reason: ${rescheduleReason}.` : ""} Interviewer: ${reschedulingSlot.interviewerName}. Meeting Mode: ${getMeetingModeLabel(reschedulingSlot.mode)}. Meeting Link: ${reschedulingSlot.meetingLink || "Please view in candidate portal"}.`,
        });
      }
    } catch (e) {
      console.warn("Reschedule notification error", e);
    }

    setNotice(`✓ Interview rescheduled to ${rescheduleDate} & candidate emailed.`);
    setReschedulingSlot(null);
    setTimeout(() => setNotice(""), 3500);
  };

  // HR Cancel Booked Interview
  const handleOpenCancel = (slot: InterviewSlotItem) => {
    setCancellingSlot(slot);
    setCancelReason("Candidate requested rescheduling / schedule conflict");
    setCancelReleaseSlot(true);
  };

  const handleConfirmCancel = async () => {
    if (!cancellingSlot) return;

    let updated: InterviewSlotItem[];
    if (cancelReleaseSlot) {
      // Release slot as Available for other candidates
      updated = slots.map((s) => {
        if (s.id === cancellingSlot.id) {
          return {
            ...s,
            status: "AVAILABLE" as const,
            bookedCandidateId: undefined,
            bookedCandidateName: undefined,
            bookedCandidateEmail: undefined,
          };
        }
        return s;
      });
    } else {
      // Remove slot entirely
      updated = slots.filter((s) => s.id !== cancellingSlot.id);
    }

    await syncSlots(updated);

    // Call backend cancel endpoint and send cancellation email
    try {
      await fetch(`/api/t/${tenant.slug}/interview-slots/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slotId: cancellingSlot.id,
          reason: cancelReason,
          releaseSlot: cancelReleaseSlot,
          candidateEmail: cancellingSlot.bookedCandidateEmail,
          candidateName: cancellingSlot.bookedCandidateName,
          jobTitle: cancellingSlot.jobTitle,
          roundName: cancellingSlot.roundName,
        }),
      });

      if (cancellingSlot.bookedCandidateEmail) {
        await sendEmailNotification({
          to: cancellingSlot.bookedCandidateEmail,
          recipientName: cancellingSlot.bookedCandidateName || "Candidate",
          stage: "INTERVIEW",
          jobTitle: cancellingSlot.jobTitle,
          portalPath: `/${tenant.slug}/interviews`,
          tenantSlug: tenant.slug,
          customSubject: `Cancelled: Interview for ${cancellingSlot.jobTitle} (${cancellingSlot.roundName})`,
          customHeading: `Interview Cancellation Notice`,
          customBody: `We are writing to inform you that your interview for ${cancellingSlot.jobTitle} (${cancellingSlot.roundName}) originally scheduled for ${cancellingSlot.date} at ${formatTime12h(cancellingSlot.startTime)} has been cancelled.${cancelReason ? ` Reason: ${cancelReason}.` : ""} Our talent team will be in touch regarding next steps.`,
        });
      }
    } catch (e) {
      console.warn("Cancel notification error", e);
    }

    setNotice(`✓ Interview cancelled & cancellation email sent to candidate.`);
    setCancellingSlot(null);
    setTimeout(() => setNotice(""), 3500);
  };

  // HR Mark Interview as Completed (Requires explicit HR confirmation)
  const handleOpenComplete = (slot: InterviewSlotItem) => {
    setCompletingSlot(slot);
    setCompleteNotes(slot.notes || "");
  };

  const handleConfirmComplete = async () => {
    if (!completingSlot) return;

    const updated = slots.map((s) => {
      if (s.id === completingSlot.id) {
        return {
          ...s,
          status: "COMPLETED" as const,
          interviewerName: activeInterviewer.name,
          interviewerEmail: activeInterviewer.email,
          conductedByName: activeInterviewer.name,
          conductedByEmail: activeInterviewer.email,
          notes: completeNotes || s.notes,
        };
      }
      return s;
    });

    await syncSlots(updated);

    try {
      await fetch(`/api/t/${tenant.slug}/interview-slots/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slotId: completingSlot.id,
          notes: completeNotes,
          candidateEmail: completingSlot.bookedCandidateEmail,
          roundName: completingSlot.roundName,
          jobTitle: completingSlot.jobTitle,
        }),
      });
    } catch (e) {
      console.warn("Complete backend error", e);
    }

    setNotice(`✓ Interview marked as Completed.`);
    setCompletingSlot(null);
    setTimeout(() => setNotice(""), 3500);
  };

  // Copy slot meeting link
  const handleCopyMeetingLink = (slot: InterviewSlotItem) => {
    const link = slot.meetingLink || `https://meet.livekit.io/bh-room-${slot.id}`;
    navigator.clipboard.writeText(link);
    setCopiedSlotId(slot.id);
    setTimeout(() => setCopiedSlotId(null), 2500);
  };

  // ── CALENDAR COMPUTATION ──
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth(); // 0-based
  const monthName = calendarMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const firstDayIndex = new Date(year, month, 1).getDay(); // 0 is Sunday
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // Days grid
  const daysArray = useMemo(() => {
    const list: Array<{ dayNum: number; dateStr: string } | null> = [];
    for (let i = 0; i < firstDayIndex; i++) {
      list.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dStr = `${year}-${pad(month + 1)}-${pad(d)}`;
      list.push({ dayNum: d, dateStr: dStr });
    }
    return list;
  }, [year, month, firstDayIndex, daysInMonth]);

  // Statistics for selected date table
  const selectedDateStats = useMemo(() => {
    const available = dateSlots.filter((s) => s.status === "AVAILABLE").length;
    const booked = dateSlots.filter((s) => s.status === "BOOKED").length;
    const completed = dateSlots.filter((s) => s.status === "COMPLETED").length;
    return { available, booked, completed, total: dateSlots.length };
  }, [dateSlots]);

  // Statistics for configured slots bottom bar
  const totalRoundStats = useMemo(() => {
    const available = currentSlots.filter((s) => s.status === "AVAILABLE" && !isSlotElapsed(s)).length;
    const booked = currentSlots.filter((s) => s.status === "BOOKED").length;
    const overdue = currentSlots.filter((s) => s.status === "AVAILABLE" && isSlotElapsed(s)).length;
    const completed = currentSlots.filter((s) => s.status === "COMPLETED").length;
    const onSelectedDate = currentSlots.filter((s) => s.date === selectedDate).length;
    return { available, booked, overdue, completed, onSelectedDate, total: currentSlots.length };
  }, [currentSlots, selectedDate]);

  return (
    <div className="space-y-6">
      {!(reschedulingSlot || cancellingSlot || completingSlot || viewingSlot || bookingSlot || deletingSlot) && (
        <>
      {/* ── 1. HEADER matching Screenshot 9 ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-[30px] font-semibold tracking-tight text-[#14211D] font-display">Interview Slots</h1>
        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-[#CFE5DB] bg-[#F0F8F4] px-4 py-2.5 text-sm font-semibold text-[#007EA7]">
            <Check size={16} />
            <span>{notice}</span>
          </div>
        )}
      </div>

      {/* ── 1B. WEEKLY CALENDAR + WAITING FOR SLOTS (Screenshot 9 Layout) ── */}
      {(() => {
        const today = new Date();
        const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const dayOfWeek = today.getDay(); // 0=Sun..6=Sat
        const mondayDelta = (dayOfWeek === 0 ? -6 : 1 - dayOfWeek) + weekOffset * 7;
        const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() + mondayDelta);
        const weekDays = Array.from({ length: 7 }, (_, i) => {
          const d = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i);
          const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
          const isToday =
            d.getFullYear() === today.getFullYear() &&
            d.getMonth() === today.getMonth() &&
            d.getDate() === today.getDate();
          return {
            iso,
            dayName: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"][i],
            dateNum: d.getDate(),
            isToday,
            isPast: d < todayStart,
          };
        });
        const weekEnd = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6);
        const fmtMonth = (dt: Date) =>
          dt.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
        const weekIsoSet = new Set(weekDays.map((w) => w.iso));
        const weekSlotHours = currentSlots
          .filter((s) => weekIsoSet.has(s.date))
          .flatMap((s) => [Math.floor(parseTimeMinutes(s.startTime) / 60), Math.floor(Math.max(0, parseTimeMinutes(s.endTime) - 1) / 60)]);
        const startHourCfg = Math.floor(parseTimeMinutes(genStartTime || "10:00") / 60);
        const endHourCfg = Math.floor(Math.max(startHourCfg * 60, parseTimeMinutes(genEndTime || "17:00") - 1) / 60);
        const minHour = Math.max(0, Math.min(startHourCfg, ...(weekSlotHours.length ? weekSlotHours : [startHourCfg])));
        const maxHour = Math.min(23, Math.max(endHourCfg, ...(weekSlotHours.length ? weekSlotHours : [endHourCfg])));
        const hours = Array.from({ length: Math.max(1, maxHour - minHour + 1) }, (_, idx) => minHour + idx);

        const bookedCandidateIds = new Set(
          currentSlots
            .filter((s) => s.status === "BOOKED" && s.bookedCandidateId)
            .map((s) => s.bookedCandidateId)
        );
        const waitingCandidates = applications.filter(
          (a) =>
            ["INTERVIEW", "SHORTLISTED", "ASSESSMENT"].includes(a.stage) &&
            !bookedCandidateIds.has(a.id)
        );

        return (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[330px_minmax(0,1fr)]">
            {/* Left: Admin Global Time-Window Slot Configurator */}
            <Card className="self-start space-y-4 rounded-2xl border-[#E1EAE6] p-5 lg:sticky lg:top-4">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[#14211D]">Set interview timings</h2>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#48564F]">From date</label>
                    <input
                      type="date"
                      min={formatLocalDateInput(new Date())}
                      value={fromDate}
                      onChange={(e) => {
                        setFromDate(e.target.value);
                        setSelectedDate(e.target.value);
                      }}
                      className="h-[42px] w-full rounded-xl border border-[#D8E3DE] bg-white px-3 text-sm font-medium text-[#14211D] focus:border-[#007EA7] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#48564F]">To date</label>
                    <input
                      type="date"
                      min={fromDate || formatLocalDateInput(new Date())}
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="h-[42px] w-full rounded-xl border border-[#D8E3DE] bg-white px-3 text-sm font-medium text-[#14211D] focus:border-[#007EA7] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#48564F]">Start time</label>
                    <input
                      type="time"
                      value={genStartTime}
                      onChange={(e) => setGenStartTime(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleGenerateSlotsByInterval();
                        }
                      }}
                      className="h-[42px] w-full rounded-xl border border-[#D8E3DE] bg-white px-3 text-sm font-medium text-[#14211D] focus:border-[#007EA7] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#48564F]">End time</label>
                    <input
                      type="time"
                      value={genEndTime}
                      onChange={(e) => setGenEndTime(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleGenerateSlotsByInterval();
                        }
                      }}
                      className="h-[42px] w-full rounded-xl border border-[#D8E3DE] bg-white px-3 text-sm font-medium text-[#14211D] focus:border-[#007EA7] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#48564F]">Slot duration (min)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={durationText}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
                        setDurationText(clean);
                        const num = Number(clean);
                        if (clean && num >= 1) setGenIntervalMinutes(Math.min(480, num));
                      }}
                      onBlur={() => {
                        const val = Math.max(1, Math.min(480, Number(durationText) || 60));
                        setGenIntervalMinutes(val);
                        setDurationText(String(val));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const val = Math.max(1, Math.min(480, Number(durationText) || 60));
                          setGenIntervalMinutes(val);
                          setDurationText(String(val));
                          void handleGenerateSlotsByInterval();
                        }
                      }}
                      className="h-[42px] w-full rounded-xl border border-[#D8E3DE] bg-white px-3 text-sm font-medium text-[#14211D] focus:border-[#007EA7] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#48564F]">Break gap (min)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={breakText}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
                        setBreakText(clean);
                        const num = Number(clean);
                        setGenBreakMinutes(clean === "" ? 0 : Math.min(240, num));
                      }}
                      onBlur={() => {
                        const val = Math.max(0, Math.min(240, Number(breakText) || 0));
                        setGenBreakMinutes(val);
                        setBreakText(String(val));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const val = Math.max(0, Math.min(240, Number(breakText) || 0));
                          setGenBreakMinutes(val);
                          setBreakText(String(val));
                          void handleGenerateSlotsByInterval();
                        }
                      }}
                      className="h-[42px] w-full rounded-xl border border-[#D8E3DE] bg-white px-3 text-sm font-medium text-[#14211D] focus:border-[#007EA7] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      const start = new Date(`${fromDate}T00:00:00`);
                      const end = new Date(`${toDate}T00:00:00`);
                      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
                        await handleGenerateSlotsByInterval();
                        return;
                      }
                      const [startH = 10, startM = 0] = genStartTime.split(":").map(Number);
                      const [endH = 17, endM = 0] = genEndTime.split(":").map(Number);
                      if (endH * 60 + endM <= startH * 60 + startM) {
                        setNotice("End time must be later than start time!");
                        setTimeout(() => setNotice(""), 3000);
                        return;
                      }

                      const rangeDates: string[] = [];
                      const cur = new Date(start);
                      for (let i = 0; i < 45 && cur <= end; i++) {
                        rangeDates.push(`${cur.getFullYear()}-${pad(cur.getMonth() + 1)}-${pad(cur.getDate())}`);
                        cur.setDate(cur.getDate() + 1);
                      }

                      const rangeSet = new Set(rangeDates);
                      // Preserve BOOKED/COMPLETED slots and slots outside the target date range; replace AVAILABLE slots on target dates
                      const kept = slots.filter(
                        (s) => !rangeSet.has(s.date) || s.status === "BOOKED" || s.status === "COMPLETED"
                      );
                      const created = rangeDates.flatMap((dIso) => buildSlotsForDate(dIso, kept));
                      await syncSlots([...kept, ...created]);
                      setNotice(`Applied ${genStartTime}–${genEndTime} across ${rangeDates.length} day(s) (${created.length} slots).`);
                      setTimeout(() => setNotice(""), 4000);
                    }}
                    className="w-full rounded-xl bg-[#007EA7] px-3 py-3 text-sm font-semibold text-white shadow-[0_5px_12px_rgba(15,98,77,0.18)] transition-all hover:bg-[#0B1B48] cursor-pointer"
                  >
                    {fromDate && toDate && fromDate === toDate
                      ? `Apply for ${formatShortDate(fromDate)}`
                      : "Apply availability"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openCustomSlotModal(selectedDate, genStartTime)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D8E3DE] bg-white px-3 py-2.5 text-sm font-semibold text-[#14211D] transition-colors hover:border-[#007EA7] hover:text-[#007EA7] cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Add custom slot</span>
                  </button>
                </div>
              </div>

              <div className="border-t border-[#E7EEEA] pt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#687771]">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#007EA7]" />
                  <span>Booked interview</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded border border-dashed border-[#0F8067] bg-white" />
                  <span>Open slot (candidate selectable)</span>
                </div>
              </div>
            </Card>

            {/* Right: Weekly Calendar Grid */}
            <Card className="min-w-0 space-y-4 rounded-2xl border-[#E1EAE6] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white py-1 lg:sticky lg:top-0 lg:z-30">
                <div className="flex items-center gap-2">
                  <Calendar size={18} className="text-[#007EA7]" />
                  <span className="text-base font-semibold text-[#14211D]">
                    {fmtMonth(weekStart)} – {fmtMonth(weekEnd)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWeekOffset((w) => w - 1)}
                    className="flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-[#D8E3DE] bg-white text-[#48564F] transition-colors hover:border-[#007EA7] hover:text-[#007EA7] cursor-pointer"
                    aria-label="Previous week"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setWeekOffset(0)}
                    className="h-[34px] rounded-xl border border-[#D8E3DE] bg-white px-3.5 text-sm font-medium text-[#687771] transition-colors hover:border-[#007EA7] hover:text-[#007EA7] cursor-pointer"
                  >
                    This week
                  </button>
                  <button
                    type="button"
                    onClick={() => setWeekOffset((w) => w + 1)}
                    className="flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-[#D8E3DE] bg-white text-[#48564F] transition-colors hover:border-[#007EA7] hover:text-[#007EA7] cursor-pointer"
                    aria-label="Next week"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto lg:overflow-visible">
                <div className="min-w-[900px] rounded-xl border border-[#E2EAE6] bg-white lg:min-w-0">
                  {/* Day Header */}
                  <div className="grid grid-cols-8 border-b border-[#E2EAE6] bg-[#FBFCFB] lg:sticky lg:top-[52px] lg:z-20">
                    <div className="p-2 text-[10px] font-semibold text-ink-muted" />
                    {weekDays.map((wd) => {
                      const isSelected = wd.iso === selectedDate;
                      return (
                      <div
                        key={wd.iso}
                        onClick={() => handleSelectCalendarDate(wd.iso)}
                        className={`border-l border-[#E8EEEB] p-2.5 text-center transition-colors cursor-pointer ${
                          isSelected ? "bg-[#EAF4F0]" : "hover:bg-[#F4F8F6]"
                        }`}
                      >
                        <span className={`block text-[11px] font-semibold uppercase tracking-wide ${isSelected || wd.isToday ? "text-[#007EA7]" : "text-[#75827D]"}`}>
                          {wd.dayName}
                        </span>
                        <span
                          className={`mt-1 inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                            isSelected
                              ? "bg-[#007EA7] text-white"
                              : wd.isToday
                                ? "ring-1 ring-[#007EA7]/40 text-[#007EA7]"
                                : "text-[#14211D]"
                          }`}
                        >
                          {wd.dateNum}
                        </span>
                      </div>
                      );
                    })}
                  </div>

                  {/* Hourly Grid */}
                  <div className="divide-y divide-line/60">
                    {hours.map((hr) => {
                      const hrLabel = hr === 12 ? "12 pm" : hr > 12 ? `${hr - 12} pm` : `${hr} am`;
                      const hrPrefix = `${pad(hr)}:`;
                      return (
                        <div key={hr} className="grid min-h-[58px] grid-cols-8">
                          <div className="px-2 py-2 text-right pr-2.5 text-[11px] font-medium text-[#89958F]">
                            {hrLabel}
                          </div>
                          {weekDays.map((wd) => {
                            const rawCellSlots = currentSlots.filter(
                              (s) => s.date === wd.iso && s.startTime.startsWith(hrPrefix)
                            );
                            const dedupMap = new Map<string, InterviewSlotItem>();
                            for (const s of rawCellSlots) {
                              const prev = dedupMap.get(s.startTime);
                              if (!prev || (prev.status === "AVAILABLE" && s.status !== "AVAILABLE")) {
                                dedupMap.set(s.startTime, s);
                              }
                            }
                            const cellSlots = Array.from(dedupMap.values()).sort((a, b) =>
                              a.startTime.localeCompare(b.startTime)
                            );
                            const isPastHour = wd.isPast || (wd.isToday && hr < today.getHours());
                            return (
                              <div
                                key={`${wd.iso}-${hr}`}
                                onClick={(e) => {
                                  if (e.target === e.currentTarget && !isPastHour) {
                                    openCustomSlotModal(wd.iso, `${pad(hr)}:00`);
                                  }
                                }}
                                title={isPastHour ? undefined : `Click to create a dynamic slot at ${hrLabel}`}
                                className={`group/cell relative space-y-1 border-l border-[#EDF1EF] p-1 ${
                                  wd.isToday ? "bg-[#F4FAF7]" : isPastHour ? "" : "bg-white hover:bg-[#F7FBFC] cursor-pointer"
                                }`}
                                style={isPastHour ? {
                                  backgroundImage: "repeating-linear-gradient(135deg, #F3F6F5 0px, #F3F6F5 5px, #FFFFFF 5px, #FFFFFF 10px)",
                                } : undefined}
                              >
                                {cellSlots.map((slot) => {
                                  const isBooked = slot.status === "BOOKED";
                                  return (
                                    <button
                                      key={slot.id}
                                      type="button"
                                      onClick={() =>
                                        isBooked && slot.mode !== "OFFLINE"
                                          ? openInterviewRoomInNewTab(slot)
                                          : setViewingSlot(slot)
                                      }
                                      className={`flex min-h-[48px] w-full flex-col justify-center truncate rounded-xl px-2.5 py-1.5 text-left text-[11px] font-semibold transition-all cursor-pointer ${
                                        isBooked
                                          ? "bg-[#007EA7] text-white shadow-[0_3px_8px_rgba(15,98,77,0.18)] hover:bg-[#0B1B48]"
                                          : "border border-dashed border-[#8AB9AA] bg-white/90 text-[#28745F] hover:border-[#007EA7] hover:bg-[#F3FAF6]"
                                      }`}
                                      title={`${slot.startTime}-${slot.endTime} • ${slot.bookedCandidateName || slot.roundName}`}
                                    >
                                      <span className="truncate">
                                        {isBooked
                                          ? `${formatSlotTime(slot.startTime)} · ${slot.bookedCandidateName || "Booked"}`
                                          : formatSlotTime(slot.startTime)}
                                      </span>
                                      {isBooked && <span className="truncate text-[10px] font-medium text-white/75">Interview</span>}
                                    </button>
                                  );
                                })}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </Card>
          </div>
        );
      })()}

      <Card id="slot-generator-panel" className="rounded-2xl border-[#E1EAE6] p-5 shadow-[0_1px_3px_rgba(16,39,30,0.04)]">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-base font-semibold text-[#14211D]">
            Interview slots for {formatSelectedDateHeading(selectedDate)} <span className="font-normal text-[#687771]">({dateSlots.length} slots)</span>
          </h3>
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-[#28745F]">
              <span className="h-2.5 w-2.5 rounded-full border border-dashed border-[#0F8067]" />
              Open: {selectedDateStats.available}
            </span>
            <span className="flex items-center gap-1.5 text-[#14211D]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#007EA7]" />
              Booked: {selectedDateStats.booked}
            </span>
            <span className="flex items-center gap-1.5 text-[#687771]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#77847E]" />
              Completed: {selectedDateStats.completed}
            </span>
          </div>
        </div>

        {dateSlots.length === 0 ? (
          <div className="rounded-xl bg-[#F6F9F7] py-10 text-center text-sm text-[#687771]">
            No slots configured for {formatShortDate(selectedDate)}. Apply availability to add slots.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {dateSlots.map((slot) => {
              const completed = isSlotCompleted(slot);
              const isBooked = slot.status === "BOOKED";
              const isAvailable = slot.status === "AVAILABLE";
              const elapsed = isSlotElapsed(slot);
              const isOpen = isAvailable && !elapsed;
              const cardClass = isBooked
                ? "border-[#007EA7] bg-[#007EA7] text-white"
                : completed
                  ? "border-[#E1E9E5] bg-[#F3F7F5] text-[#48564F]"
                  : elapsed
                    ? "border-rose-200 bg-rose-50 text-rose-800"
                    : "border-dashed border-[#82B4A3] bg-white text-[#14211D]";

              return (
                <div
                  key={slot.id}
                  className={`flex min-h-[72px] items-center gap-2 rounded-2xl border px-3.5 py-2.5 transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(16,39,30,0.08)] ${cardClass}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isOpen) setBookingSlot(slot);
                      else setViewingSlot(slot);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-[15px] font-semibold">
                      {formatSlotTime(slot.startTime)} – {formatSlotTime(slot.endTime)}
                    </span>
                    <span className={`mt-0.5 block truncate text-sm ${isBooked ? "text-white/80" : completed || elapsed ? "text-current/75" : "text-[#687771]"}`}>
                      {isBooked
                        ? `${slot.bookedCandidateName || "Booked"} · ${slot.roundNumber === 0 ? "Interview" : slot.roundName.replace(/^Round \d+:\s*/i, "")}`
                        : completed
                          ? `${slot.bookedCandidateName || "Interview"} · Completed`
                          : elapsed
                            ? "Overdue"
                            : "Open"}
                    </span>
                  </button>

                  {isBooked && slot.mode !== "OFFLINE" && (
                    <button
                      type="button"
                      onClick={() => openInterviewRoomInNewTab(slot)}
                      title="Join interview"
                      aria-label={`Join interview with ${slot.bookedCandidateName || "candidate"}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15 hover:text-white"
                    >
                      <Video size={16} />
                    </button>
                  )}
                  {isBooked && (
                    <button
                      type="button"
                      onClick={() => setViewingSlot(slot)}
                      className="shrink-0 rounded-lg px-1.5 py-1 text-sm font-semibold text-white transition-colors hover:bg-white/15"
                    >
                      View
                    </button>
                  )}
                  {!isBooked && (
                    <button
                      type="button"
                      onClick={() => setDeletingSlot(slot)}
                      title="Delete slot"
                      aria-label={`Delete ${formatSlotTime(slot.startTime)} slot`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#687771] transition-colors hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash size={15} />
                    </button>
                  )}
                  {completed && (
                    <button
                      type="button"
                      onClick={() => setViewingSlot(slot)}
                      title="View slot"
                      aria-label="View completed slot"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#687771] transition-colors hover:bg-white hover:text-[#007EA7]"
                    >
                      <Eye size={15} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

        </>
      )}

      {/* ── MODAL: RESCHEDULE INTERVIEW ── */}
      {reschedulingSlot && (
        <div className="space-y-6">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xs border border-line space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-200">
                  <CalendarSync size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-ink font-display">Reschedule Interview</h3>
                  <p className="text-[11px] text-ink-muted">Candidate will receive an automatic update email.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReschedulingSlot(null)}
                className="text-ink-muted hover:text-ink p-1 rounded-lg hover:bg-canvas transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-line p-3 space-y-1 text-xs">
              <div className="text-ink-muted">
                Candidate: <strong className="text-ink">{reschedulingSlot.bookedCandidateName}</strong> ({reschedulingSlot.bookedCandidateEmail})
              </div>
              <div className="text-ink-muted">
                Current Slot: <strong>{reschedulingSlot.date}</strong> ({formatTime12h(reschedulingSlot.startTime)} – {formatTime12h(reschedulingSlot.endTime)})
              </div>
              <div className="text-ink-muted">
                Interviewer Host: <strong>{reschedulingSlot.interviewerName}</strong>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[11px] font-bold text-ink-muted block mb-1">New Interview Date</label>
                <input
                  type="date"
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="w-full rounded-xl border border-line p-2 text-xs font-bold text-ink focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-ink-muted block mb-1">New Start Time</label>
                  <input
                    type="time"
                    value={rescheduleStartTime}
                    onChange={(e) => setRescheduleStartTime(e.target.value)}
                    className="w-full rounded-xl border border-line p-2 text-xs font-bold text-ink focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-ink-muted block mb-1">New End Time</label>
                  <input
                    type="time"
                    value={rescheduleEndTime}
                    onChange={(e) => setRescheduleEndTime(e.target.value)}
                    className="w-full rounded-xl border border-line p-2 text-xs font-bold text-ink focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-ink-muted block mb-1">Reason for Rescheduling (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Interviewer urgent schedule adjustment"
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  className="w-full rounded-xl border border-line p-2 text-xs text-ink focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-line flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setReschedulingSlot(null)} className="text-xs font-bold">
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleConfirmReschedule}
                className="text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                Confirm Reschedule & Email Candidate
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: CANCEL BOOKED INTERVIEW ── */}
      {cancellingSlot && (
        <div className="space-y-6">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xs border border-line space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-50 text-amber-600 rounded-xl border border-amber-200">
                  <Alert size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-ink font-display">Cancel Booked Interview</h3>
                  <p className="text-[11px] text-ink-muted">Candidate will be notified via email.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCancellingSlot(null)}
                className="text-ink-muted hover:text-ink p-1 rounded-lg hover:bg-canvas transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-line p-3 space-y-1 text-xs">
              <div>Candidate: <strong>{cancellingSlot.bookedCandidateName}</strong> ({cancellingSlot.bookedCandidateEmail})</div>
              <div>Interview: <strong>{cancellingSlot.date}</strong> ({formatTime12h(cancellingSlot.startTime)} – {formatTime12h(cancellingSlot.endTime)})</div>
              <div>Round: <strong>{cancellingSlot.roundName}</strong></div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[11px] font-bold text-ink-muted block mb-1">Reason for Cancellation</label>
                <textarea
                  rows={2}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full rounded-xl border border-line p-2 text-xs text-ink focus:border-indigo-500 focus:outline-none"
                  placeholder="Explain why this interview is cancelled..."
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="releaseSlot"
                  checked={cancelReleaseSlot}
                  onChange={(e) => setCancelReleaseSlot(e.target.checked)}
                  className="rounded border-line text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="releaseSlot" className="text-xs text-ink font-semibold cursor-pointer">
                  Release this time slot back to Open (keep in schedule)
                </label>
              </div>
            </div>

            <div className="pt-2 border-t border-line flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCancellingSlot(null)} className="text-xs font-bold">
                Keep Interview
              </Button>
              <Button
                variant="primary"
                onClick={handleConfirmCancel}
                className="text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white border-amber-600"
              >
                Confirm Cancellation
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: CONFIRM INTERVIEW COMPLETION ── */}
      {completingSlot && (
        <div className="space-y-6">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xs border border-line space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-200">
                  <Check size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-ink font-display">Confirm Interview Completion</h3>
                  <p className="text-[11px] text-ink-muted">Interviews are completed only after HR confirmation.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCompletingSlot(null)}
                className="text-ink-muted hover:text-ink p-1 rounded-lg hover:bg-canvas transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-line p-3 space-y-1 text-xs">
              <div>Candidate: <strong>{completingSlot.bookedCandidateName}</strong></div>
              <div>Round: <strong>{completingSlot.roundName}</strong></div>
              <div>Conducted on: <strong>{completingSlot.date}</strong> ({formatTime12h(completingSlot.startTime)} – {formatTime12h(completingSlot.endTime)})</div>
              <div>Interviewer: <strong>{completingSlot.interviewerName}</strong></div>
            </div>

            <div className="space-y-2 text-xs">
              <label className="text-[11px] font-bold text-ink-muted block">
                Evaluation Notes / Comments (Optional)
              </label>
              <textarea
                rows={3}
                value={completeNotes}
                onChange={(e) => setCompleteNotes(e.target.value)}
                placeholder="Candidate demonstrated strong system architecture fundamentals..."
                className="w-full rounded-xl border border-line p-2 text-xs text-ink focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="pt-2 border-t border-line flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCompletingSlot(null)} className="text-xs font-bold">
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleConfirmComplete}
                className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Confirm as Completed
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: VIEW SLOT DETAILS ── */}
      {viewingSlot && (
        <div className="space-y-6">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xs border border-line space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h3 className="font-bold text-base text-ink font-display">Interview Slot Details</h3>
              <button
                type="button"
                onClick={() => setViewingSlot(null)}
                className="text-ink-muted hover:text-ink p-1 rounded-lg hover:bg-canvas transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-ink-muted block text-[10px] font-bold uppercase">Date & Time</span>
                <span className="text-sm font-bold text-ink">
                  {formatSelectedDateHuman(viewingSlot.date)} ({formatTime12h(viewingSlot.startTime)} – {formatTime12h(viewingSlot.endTime)})
                </span>
              </div>

              <div>
                <span className="text-ink-muted block text-[10px] font-bold uppercase">Assessment Round</span>
                <span className="text-xs font-semibold text-ink">{viewingSlot.roundName}</span>
              </div>

              <div>
                <span className="text-ink-muted block text-[10px] font-bold uppercase">Status</span>
                <span className="inline-block mt-0.5 font-bold">{viewingSlot.status}</span>
              </div>

              {viewingSlot.bookedCandidateName && (
                <div className="rounded-xl bg-purple-50 p-3 border border-purple-200 space-y-1">
                  <span className="text-purple-700 font-bold block text-[10px] uppercase">Booked Candidate</span>
                  <div className="text-xs font-bold text-ink">{viewingSlot.bookedCandidateName}</div>
                  <div className="text-[11px] text-ink-muted">{viewingSlot.bookedCandidateEmail}</div>
                </div>
              )}

              <div>
                <span className="text-ink-muted block text-[10px] font-bold uppercase">Interviewer Host</span>
                <span className="text-xs font-semibold text-ink">{viewingSlot.interviewerName} ({viewingSlot.interviewerEmail})</span>
              </div>

              <div>
                <span className="text-ink-muted block text-[10px] font-bold uppercase">Meeting Mode & Location</span>
                <span className="text-xs font-bold text-ink">{getMeetingModeLabel(viewingSlot.mode)}</span>
                <div className="mt-1">
                  {viewingSlot.mode === "OFFLINE" ? (
                    <span className="text-xs text-ink font-semibold">{viewingSlot.meetingLink}</span>
                  ) : (
                    <a
                      href={viewingSlot.meetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-indigo-600 hover:underline break-all"
                    >
                      {viewingSlot.meetingLink}
                    </a>
                  )}
                </div>
              </div>

              {viewingSlot.notes && (
                <div className="rounded-xl bg-slate-50 p-2.5 border border-line text-xs">
                  <span className="text-ink-muted font-bold block text-[10px] uppercase">Notes / Evaluation:</span>
                  <p className="text-ink mt-0.5">{viewingSlot.notes}</p>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-line flex justify-end gap-2">
              {viewingSlot.status === "BOOKED" && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    const target = viewingSlot;
                    setViewingSlot(null);
                    handleOpenReschedule(target);
                  }}
                  className="text-xs font-bold text-indigo-600"
                >
                  Reschedule
                </Button>
              )}
              <Button variant="primary" onClick={() => setViewingSlot(null)} className="text-xs font-bold bg-indigo-600 text-white">
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: BOOK CANDIDATE ── */}
      {bookingSlot && (
        <div className="space-y-6">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xs border border-line space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h3 className="font-bold text-base text-ink font-display">Book Candidate into Slot</h3>
              <button
                type="button"
                onClick={() => setBookingSlot(null)}
                className="text-ink-muted hover:text-ink p-1 rounded-lg hover:bg-canvas transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="text-xs text-ink-muted">
              Select a candidate to book into the slot on <strong>{bookingSlot.date}</strong> ({formatTime12h(bookingSlot.startTime)} – {formatTime12h(bookingSlot.endTime)}):
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-bold text-ink-muted uppercase block">Candidates</label>
              <select
                id="booking-select"
                className="w-full rounded-xl border border-line bg-white p-2.5 text-xs font-bold text-ink focus:border-indigo-500 focus:outline-none cursor-pointer"
              >
                {applications.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.candidateName || "Candidate"} — {app.jobTitle} ({app.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 border-t border-line flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setBookingSlot(null)} className="text-xs font-bold">
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  const sel = document.getElementById("booking-select") as HTMLSelectElement;
                  if (sel?.value) handleAssignCandidateToSlot(bookingSlot.id, sel.value);
                }}
                className="text-xs font-bold bg-indigo-600 text-white"
              >
                Confirm Booking
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: CONFIRM DELETE SLOT ── */}
      {deletingSlot && (
        <div className="space-y-6">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xs border border-line space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-rose-50 text-rose-600 rounded-xl border border-rose-200">
                  <Trash size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-ink font-display">Delete Interview Slot</h3>
                  <p className="text-[11px] text-ink-muted">Are you sure you want to remove this interview slot?</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeletingSlot(null)}
                className="text-ink-muted hover:text-ink p-1 rounded-lg hover:bg-canvas transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-line p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted text-[11px] font-semibold">Date:</span>
                <span className="font-bold text-ink">{deletingSlot.date}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted text-[11px] font-semibold">Time Window:</span>
                <span className="font-bold text-ink">
                  {formatTime12h(deletingSlot.startTime)} – {formatTime12h(deletingSlot.endTime)} ({deletingSlot.durationMinutes} mins)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted text-[11px] font-semibold">Assessment Round:</span>
                <span className="font-semibold text-ink">{deletingSlot.roundName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted text-[11px] font-semibold">Interviewer Host:</span>
                <span className="font-semibold text-ink">{deletingSlot.interviewerName}</span>
              </div>
              {deletingSlot.bookedCandidateName && (
                <div className="mt-2 rounded-lg bg-rose-50 p-2.5 border border-rose-200 text-rose-700 text-[11px] font-semibold">
                  ⚠️ Warning: This slot is booked for <strong>{deletingSlot.bookedCandidateName}</strong> ({deletingSlot.bookedCandidateEmail}). Deleting will cancel their booking.
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-line flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => setDeletingSlot(null)}
                className="text-xs font-bold"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  handleDeleteSlot(deletingSlot.id);
                  setDeletingSlot(null);
                  setNotice("✓ Slot deleted successfully.");
                  setTimeout(() => setNotice(""), 3000);
                }}
                className="text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white"
              >
                Delete Slot
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* ── MODAL 6: LIVEKIT ADMIN INTERVIEW ROOM ── */}
      {joiningSlot && (
        <AdminInterviewRoomModal
          open={Boolean(joiningSlot)}
          onClose={() => setJoiningSlot(null)}
          tenantSlug={tenant.slug}
          roomName={`bh-slot-${joiningSlot.id}`}
          candidateName={joiningSlot.bookedCandidateName || "Candidate"}
          candidateEmail={joiningSlot.bookedCandidateEmail}
          jobTitle={joiningSlot.jobTitle}
          roundName={joiningSlot.roundNumber === 0 ? "Interview Session" : joiningSlot.roundName}
          scheduledTimeLabel={`${formatSelectedDateHuman(joiningSlot.date)} • ${formatTime12h(joiningSlot.startTime)} – ${formatTime12h(joiningSlot.endTime)}`}
          interviewer={activeInterviewer}
          onJoinStarted={async (interviewer) => {
            const updated = slots.map((s) =>
              s.id === joiningSlot.id
                ? {
                    ...s,
                    interviewerName: interviewer.name,
                    interviewerEmail: interviewer.email,
                    conductedByName: interviewer.name,
                    conductedByEmail: interviewer.email,
                  }
                : s
            );
            await syncSlots(updated);
            setNotice(`✓ Joined room as ${interviewer.name} (${interviewer.email}).`);
            setTimeout(() => setNotice(""), 3500);
          }}
          onMarkCompleted={async (interviewer, notes) => {
            const updated = slots.map((s) =>
              s.id === joiningSlot.id
                ? {
                    ...s,
                    status: "COMPLETED" as const,
                    interviewerName: interviewer.name,
                    interviewerEmail: interviewer.email,
                    conductedByName: interviewer.name,
                    conductedByEmail: interviewer.email,
                    notes: notes || s.notes,
                  }
                : s
            );
            await syncSlots(updated);
            setNotice(`✓ Interview completed & recorded under ${interviewer.name}.`);
            setTimeout(() => setNotice(""), 3500);
          }}
        />
      )}
      {/* ── MODAL: CREATE DYNAMIC CUSTOM SLOT (PORTALED VIEWPORT-FIXED, NO GREY BACKDROP) ── */}
      {customSlotOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 pointer-events-none"
          >
            <div
              className="pointer-events-auto w-full max-w-md rounded-2xl border border-[#D8E3DE] bg-white p-6 shadow-[0_20px_50px_rgba(15,27,61,0.16)] space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-line pb-3">
                <h3 className="text-base font-bold text-[#14211D]">Create Dynamic Interview Slot</h3>
                <button
                  type="button"
                  onClick={() => setCustomSlotOpen(false)}
                  className="rounded-lg p-1 text-ink-muted hover:bg-canvas hover:text-ink transition-colors cursor-pointer"
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-2">Date</label>
                  <input
                    type="date"
                    min={formatLocalDateInput(new Date())}
                    value={customSlotDate}
                    onChange={(e) => setCustomSlotDate(e.target.value)}
                    className="h-[40px] w-full rounded-xl border border-line bg-white px-3 text-sm font-medium text-ink focus:border-brand focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink-2">Start time</label>
                    <input
                      type="time"
                      value={customSlotStart}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomSlotStart(val);
                        setCustomSlotEnd(toTimeString(parseTimeMinutes(val) + customSlotDuration));
                      }}
                      className="h-[40px] w-full rounded-xl border border-line bg-white px-2.5 text-sm font-medium text-ink focus:border-brand focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink-2">Duration (min)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={customSlotDurationText}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
                        setCustomSlotDurationText(clean);
                        const dur = Number(clean);
                        if (clean && dur >= 1) {
                          const clamped = Math.min(480, dur);
                          setCustomSlotDuration(clamped);
                          setCustomSlotEnd(toTimeString(parseTimeMinutes(customSlotStart) + clamped));
                        }
                      }}
                      onBlur={() => {
                        const dur = Math.max(1, Math.min(480, Number(customSlotDurationText) || 60));
                        setCustomSlotDuration(dur);
                        setCustomSlotDurationText(String(dur));
                        setCustomSlotEnd(toTimeString(parseTimeMinutes(customSlotStart) + dur));
                      }}
                      className="h-[40px] w-full rounded-xl border border-line bg-white px-2.5 text-sm font-medium text-ink focus:border-brand focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink-2">End time</label>
                    <input
                      type="time"
                      value={customSlotEnd}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomSlotEnd(val);
                        const diff = parseTimeMinutes(val) - parseTimeMinutes(customSlotStart);
                        if (diff >= 1) {
                          setCustomSlotDuration(diff);
                          setCustomSlotDurationText(String(diff));
                        }
                      }}
                      className="h-[40px] w-full rounded-xl border border-line bg-white px-2.5 text-sm font-medium text-ink focus:border-brand focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
                <Button variant="ghost" onClick={() => setCustomSlotOpen(false)} className="text-xs font-semibold">
                  Cancel
                </Button>
                <Button variant="primary" onClick={() => void handleCreateCustomSlot()} className="text-xs font-bold">
                  Create Slot
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
