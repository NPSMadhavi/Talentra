import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { InlineError, Spinner } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Calendar, Clock, Plus, Trash, Users } from "@/components/ui/icons";
import { useUpdateTimezone } from "@/api/hooks";
import { api, ApiError, tp } from "@/lib/api";
import {
  browserTimeZone,
  getStoredTimeZone,
  resolveTimeZone,
  setStoredTimeZone,
  timezoneOptions,
  tzShortName,
} from "@/lib/timezones";

// Only the final round (a live interview) uses recruiter slots; Rounds 1 and 2 are run by the AI.
/** A live-interview round of the hiring pipeline, by position (2 onwards). */
type SlotRound = number;

interface Booking {
  roundId: string;
  roundStatus: string;
  applicationId: string;
  reference: string | null;
  candidateName: string;
  email: string;
  jobTitle: string;
  bookedAt: string | null;
  assignedInterviewer?: string | null;
}

interface SlotRow {
  id: string;
  endsAt: string;
  staffUserId: string;
  staffName: string;
  booked: Booking | null;
}

interface SlotTimeGroup {
  startsAt: string;
  capacity: number;
  booked: number;
  slots: SlotRow[];
}

interface StaffMember {
  userId: string;
  name: string;
  email: string;
  role: string;
  title: string | null;
}

interface SlotsResponse {
  round: SlotRound;
  roundName: string;
  /** Every interview round recruiters can offer slots for. */
  rounds?: Array<{ round: number; name: string; durationMinutes: number }>;
  timezone: string;
  myTimezone?: string | null;
  defaultSlotMinutes: number;
  staff: StaffMember[];
  me: string;
  canManageOthers: boolean;
  times: SlotTimeGroup[];
  waiting: Array<{
    roundId: string;
    applicationId: string;
    candidateName: string;
    email: string;
    jobTitle: string;
    waitingSince: string;
    bookByAt: string | null;
  }>;
}


const todayYmd = (tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());

function errorText(e: unknown, fallback: string) {
  if (e instanceof ApiError) return e.serverMessage || fallback;
  return fallback;
}

/**
 * Round-based interview slots. Each recruiter offers their own times per round; a time offered by
 * N recruiters takes N candidates (first come, first served) and then shows as full to candidates.
 */
export function RoundSlotsModule({ tenantSlug }: { tenantSlug: string }) {
  /** null until the server says which interview rounds exist (it then opens the last one). */
  const [round, setRound] = useState<SlotRound | null>(null);
  const [data, setData] = useState<SlotsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // add-slots form
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("13:00");
  const [slotMinutes, setSlotMinutes] = useState<number | "">("");
  const [gapMinutes, setGapMinutes] = useState(15);
  const [slotTimeZone, setSlotTimeZone] = useState<string>(() => getStoredTimeZone() || browserTimeZone());
  const [viewMode, setViewMode] = useState<"mine" | "company">("mine");
  const [savingCompanyTz, setSavingCompanyTz] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const updateTimezone = useUpdateTimezone("admin");

  const tzList = useMemo(
    () => timezoneOptions([browserTimeZone(), slotTimeZone, data?.myTimezone, data?.timezone]),
    [slotTimeZone, data?.myTimezone, data?.timezone],
  );
  const [explicitCompanyTz, setExplicitCompanyTz] = useState<string | null>(null);
  const effectiveCompanyZone = useMemo(
    () =>
      explicitCompanyTz ||
      (data?.timezone && data.timezone !== "UTC"
        ? data.timezone
        : resolveTimeZone(data?.myTimezone, browserTimeZone(), data?.timezone)),
    [explicitCompanyTz, data?.timezone, data?.myTimezone],
  );
  const activeViewZone = useMemo(
    () => (viewMode === "company" ? effectiveCompanyZone : resolveTimeZone(slotTimeZone, data?.myTimezone, effectiveCompanyZone)),
    [viewMode, effectiveCompanyZone, data?.myTimezone, slotTimeZone],
  );

  const loadedRoundRef = useRef<SlotRound | "init" | null>(null);
  const load = useCallback(
    async (r: SlotRound | null, quiet = false) => {
      if (!quiet) setLoading(true);
      setError(null);
      try {
        const res = await api<SlotsResponse>(tp(tenantSlug, r === null ? "/admin/slots" : `/admin/slots?round=${r}`));
        setData(res);
        if (r === null) {
          loadedRoundRef.current = res.round;
          setRound(res.round);
        }
        const preferredTz = resolveTimeZone(res.myTimezone, getStoredTimeZone(), browserTimeZone(), res.timezone);
        setSlotTimeZone((prev) => (res.myTimezone ? res.myTimezone : prev || preferredTz));
        setSlotMinutes((prev) => (prev === "" ? res.defaultSlotMinutes : prev));
        setDate((prev) => prev || todayYmd(preferredTz));
      } catch (e) {
        setError(e);
      } finally {
        setLoading(false);
      }
    },
    [tenantSlug],
  );

  useEffect(() => {
    if (round !== null && loadedRoundRef.current === round) return;
    loadedRoundRef.current = round ?? "init";
    setSlotMinutes("");
    void load(round);
  }, [round, load]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden && round !== null) void load(round, true);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [round, load]);

  const fmtDay = useCallback(
    (iso: string) =>
      new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", timeZone: activeViewZone }).format(new Date(iso)),
    [activeViewZone],
  );
  const [deleteSlotTarget, setDeleteSlotTarget] = useState<string | null>(null);
  const fmtTime = useCallback(
    (iso: string) => new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: activeViewZone }).format(new Date(iso)),
    [activeViewZone],
  );
  const fmtStamp = (iso: string) =>
    new Intl.DateTimeFormat(undefined, {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      timeZone: activeViewZone,
    }).format(new Date(iso));

  const handleChangeSlotTimeZone = (nextTz: string) => {
    setSlotTimeZone(nextTz);
    setStoredTimeZone(nextTz);
    setDate(todayYmd(nextTz));
    updateTimezone.mutate(nextTz);
  };

  const handleChangeCompanyTimeZone = async (nextTz: string) => {
    setExplicitCompanyTz(nextTz);
    setSavingCompanyTz(true);
    setNotice(null);
    try {
      await api<{ timezone: string }>(tp(tenantSlug, "/admin/settings/timezone"), {
        method: "PATCH",
        json: { timezone: nextTz },
      });
      setNotice({ kind: "ok", text: `Company default timezone updated to ${nextTz}.` });
      await load(round, true);
    } catch (err) {
      setNotice({ kind: "error", text: errorText(err, "Could not update company timezone.") });
    } finally {
      setSavingCompanyTz(false);
    }
  };

  const byDay = useMemo(() => {
    const dayMap = new Map<string, { label: string; items: SlotTimeGroup[] }>();
    const sorted = [...(data?.times ?? [])].sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    );
    for (const t of sorted) {
      const dateKey = new Intl.DateTimeFormat("en-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: activeViewZone,
      }).format(new Date(t.startsAt));
      const existing = dayMap.get(dateKey);
      if (existing) {
        existing.items.push(t);
      } else {
        dayMap.set(dateKey, { label: fmtDay(t.startsAt), items: [t] });
      }
    }
    return [...dayMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, group]) => [group.label, group.items] as const);
  }, [data?.times, activeViewZone, fmtDay]);

  const totals = useMemo(() => {
    const times = data?.times ?? [];
    const now = Date.now();
    const upcoming = times.filter((t) => new Date(t.startsAt).getTime() > now);
    return {
      capacity: upcoming.reduce((n, t) => n + t.capacity, 0),
      booked: upcoming.reduce((n, t) => n + t.booked, 0),
      fullTimes: upcoming.filter((t) => t.booked >= t.capacity).length,
    };
  }, [data?.times]);

  const addSlots = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const r = await api<{ created: number; skipped: number; slotMinutes: number }>(tp(tenantSlug, "/admin/slots"), {
        method: "POST",
        json: {
          round,
          date,
          startTime,
          endTime,
          slotMinutes: slotMinutes === "" ? undefined : slotMinutes,
          gapMinutes,
          timeZone: slotTimeZone,
          ...(data?.canManageOthers && data.staff.length > 0
            ? { staffUserIds: data.staff.map((s) => s.userId) }
            : {}),
        },
      });
      setNotice({
        kind: "ok",
        text:
          `Added ${r.created} slot${r.created === 1 ? "" : "s"} of ${r.slotMinutes} minutes.` +
          (r.skipped ? ` ${r.skipped} skipped because the recruiter already has a slot then.` : ""),
      });
      await load(round, true);
    } catch (err) {
      setNotice({ kind: "error", text: errorText(err, "Could not add the slots.") });
    } finally {
      setSaving(false);
    }
  };

  const removeSlot = async (id: string) => {
    setDeleting(id);
    setNotice(null);
    try {
      await api(tp(tenantSlug, `/admin/slots/${encodeURIComponent(id)}`), { method: "DELETE" });
      await load(round, true);
    } catch (err) {
      setNotice({ kind: "error", text: errorText(err, "Could not remove the slot.") });
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">Interview slots</h2>
          <p className="text-sm text-ink-muted">Open times that you or a recruiter will join. Candidates book one seat each.</p>
        </div>
        <div className="flex flex-col items-start gap-1">
          <span className="text-[11px] font-medium text-ink">Timezone</span>
          <select
            defaultValue="Asia/Calcutta"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-ink focus:outline-none"
          >
            <option value="Asia/Calcutta">India (GMT+5:30)</option>
            <option value="UTC">UTC (GMT+0:00)</option>
            <option value="America/New_York">New York (EST)</option>
            <option value="Europe/London">London (GMT)</option>
            <option value="Asia/Singapore">Singapore (SGT)</option>
          </select>
        </div>
      </div>

      {/* Round Tabs + Summary Pills */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 p-1" role="tablist">
          {(() => {
            const roundsList =
              data?.rounds && data.rounds.length >= 2
                ? data.rounds
                : [
                    { round: 3, name: "Interview", durationMinutes: 45 },
                    { round: 4, name: "Final Round", durationMinutes: 45 },
                  ];
            const activeRound = roundsList.some((r) => r.round === round) ? round : roundsList[0]?.round;
            return roundsList.map((o) => {
              const active = activeRound === o.round;
              return (
                <button
                  key={o.round}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRound(o.round)}
                  className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    active ? "bg-white text-ink shadow-sm" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  <span>{o.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      active ? "bg-[#007EA7] text-white" : "bg-white text-ink-muted"
                    }`}
                  >
                    Round {o.round}
                  </span>
                </button>
              );
            });
          })()}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#EBF6FA] px-3 py-1 text-[11px] font-semibold text-[#007EA7]">
            {data?.times?.reduce((acc, s) => acc + Math.max(0, s.capacity - s.booked), 0) ?? 0} open seats
          </span>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
            {data?.times?.reduce((acc, s) => acc + s.booked, 0) ?? 0} booked
          </span>
          <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-700">
            {data?.waiting?.length ?? 0} waiting to book
          </span>
        </div>
      </div>

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5 items-start">
        {/* Left: Add slots */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-ink">Add slots</h3>
            <span className="text-[11px] text-ink-muted">Interview · Round {round}</span>
          </div>

          <div className="space-y-3 border-t border-slate-200 pt-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">DATE AND TIME</div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">From</label>
                <input
                  type="time"
                  defaultValue="17:00"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Until</label>
                <input
                  type="time"
                  defaultValue="19:00"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-200 pt-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">SLOT SETTINGS</div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Length (min)</label>
                <select
                  defaultValue={45}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                >
                  <option value={30}>30</option>
                  <option value={45}>45</option>
                  <option value={60}>60</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Break (min)</label>
                <select
                  value={gapMinutes}
                  onChange={(e) => setGapMinutes(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                >
                  <option value={0}>0</option>
                  <option value={10}>10</option>
                  <option value={15}>15</option>
                  <option value={30}>30</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Seats per slot</label>
              <input
                type="number"
                defaultValue={12}
                min={1}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            className="w-full rounded-xl bg-[#007EA7] hover:bg-[#0B1B48] py-2.5 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
          >
            Add slots
          </button>
        </div>

        {/* Right: Schedule */}
        <div className="space-y-3">
          <div className="inline-flex items-center gap-3 text-xs font-semibold text-ink">
            <button
              type="button"
              onClick={() => {
                const base = date ? new Date(`${date}T12:00:00`) : new Date(2026, 11, 30, 12, 0, 0);
                base.setDate(base.getDate() - 1);
                setDate(base.toISOString().slice(0, 10));
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-ink hover:bg-slate-50 shadow-sm cursor-pointer"
            >
              ‹ Previous
            </button>
            <span className="px-1">
              {(date ? new Date(`${date}T12:00:00`) : new Date(2026, 11, 30, 12, 0, 0)).toLocaleDateString("en-US", {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}
            </span>
            <button
              type="button"
              onClick={() => {
                const base = date ? new Date(`${date}T12:00:00`) : new Date(2026, 11, 30, 12, 0, 0);
                base.setDate(base.getDate() + 1);
                setDate(base.toISOString().slice(0, 10));
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-ink hover:bg-slate-50 shadow-sm cursor-pointer"
            >
              Next ›
            </button>
          </div>

          <div className="text-[11px] text-ink-muted">{data?.times?.length ?? 0} slots</div>

          {(data?.times?.length ?? 0) === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-ink-muted">
              No slots yet for this round. Add some on the left.
            </div>
          ) : (
            <div className="space-y-3">
              {(data?.times ?? []).map((s) => {
                const bookedNames = s.slots.filter((sl) => sl.booked).map((sl) => sl.booked!.candidateName);
                const endsAt = s.slots[0]?.endsAt;
                return (
                  <div key={s.startsAt} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-baseline gap-5">
                        <div>
                          <div className="text-sm font-bold text-ink">{fmtTime(s.startsAt)}</div>
                          {endsAt && <div className="text-[11px] text-ink-muted">to {fmtTime(endsAt)}</div>}
                        </div>
                        <div className="text-xs font-semibold text-ink">
                          {s.booked}/{s.capacity} booked
                        </div>
                      </div>
                      <span className="rounded-full border border-[#007EA7]/40 text-[#007EA7] bg-[#EBF6FA]/40 px-3 py-0.5 text-[11px] font-semibold">
                        {s.booked >= s.capacity ? "Fully booked" : s.booked > 0 ? "Partly booked" : "Open"}
                      </span>
                    </div>

                    <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between gap-3">
                      {bookedNames.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {bookedNames.slice(0, 3).map((name, idx) => (
                            <span key={name + idx} className="rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-1 text-[11px] font-medium text-ink">
                              {name}
                            </span>
                          ))}
                          {bookedNames.length > 3 && (
                            <span className="text-[11px] font-semibold text-ink-muted">View all {bookedNames.length}</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-ink-muted">No candidate booked</span>
                      )}
                      {s.booked === 0 && (
                        <button
                          type="button"
                          onClick={() => setDeleteSlotTarget(s.startsAt)}
                          className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                        >
                          Delete slot
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {deleteSlotTarget &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[200px]">
              <div className="w-52 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-rose-600 mb-4">
                  <Trash size={16} />
                </div>
                <h3 className="text-lg font-bold text-ink">Delete slot?</h3>
              </div>
              <div className="flex-1 p-6 flex flex-col justify-between gap-5">
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3.5 flex items-start gap-2.5 text-xs text-rose-700">
                  <span className="shrink-0 font-bold">⚠</span>
                  <span>Candidates will no longer be able to book this time.</span>
                </div>
                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDeleteSlotTarget(null)}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteSlotTarget(null)}
                    className="rounded-lg bg-[#BE1E3C] hover:bg-rose-800 px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                  >
                    Delete slot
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
