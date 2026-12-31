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
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [filterByDay, setFilterByDay] = useState(false);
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
        setSelectedStaffIds((prev) => {
          const validIds = res.staff.map((s) => s.userId);
          const kept = prev.filter((id) => validIds.includes(id));
          if (kept.length > 0) return kept;
          return res.canManageOthers && validIds.length > 0 ? validIds : [res.me];
        });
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
    if (round === null || !date) return;
    setSaving(true);
    setNotice(null);
    try {
      const staffIds =
        data?.canManageOthers && selectedStaffIds.length > 0
          ? selectedStaffIds
          : data?.canManageOthers && data.staff.length > 0
            ? data.staff.map((s) => s.userId)
            : undefined;
      const r = await api<{ created: number; skipped: number; slotMinutes: number }>(tp(tenantSlug, "/admin/slots"), {
        method: "POST",
        json: {
          round,
          date,
          startTime,
          endTime,
          slotMinutes: slotMinutes === "" ? undefined : Number(slotMinutes),
          gapMinutes,
          timeZone: slotTimeZone,
          ...(staffIds ? { staffUserIds: staffIds } : {}),
        },
      });
      setFilterByDay(false);
      setNotice({
        kind: "ok",
        text:
          `Added ${r.created} slot${r.created === 1 ? "" : "s"} of ${r.slotMinutes} minutes for ${date}.` +
          (r.skipped ? ` ${r.skipped} skipped because the recruiter already has a slot then.` : ""),
      });
      await load(round, true);
    } catch (err) {
      setNotice({ kind: "error", text: errorText(err, "Could not add the slots.") });
    } finally {
      setSaving(false);
    }
  };

  const removeSlotGroup = async (group: SlotTimeGroup) => {
    const removable = group.slots.filter((s) => !s.booked);
    if (removable.length === 0) return;
    setDeleting(group.startsAt);
    setNotice(null);
    try {
      let deleted = 0;
      for (const s of removable) {
        await api(tp(tenantSlug, `/admin/slots/${encodeURIComponent(s.id)}`), { method: "DELETE" });
        deleted += 1;
      }
      setNotice({ kind: "ok", text: `Deleted ${deleted} open slot${deleted === 1 ? "" : "s"}.` });
      await load(round, true);
    } catch (err) {
      setNotice({ kind: "error", text: errorText(err, "Could not remove the slot.") });
    } finally {
      setDeleting(null);
    }
  };

  const roundsList = data?.rounds ?? [];
  const activeRoundObj = roundsList.find((r) => r.round === round) ?? roundsList[0] ?? null;
  const visibleGroups = useMemo(() => {
    const list = [...(data?.times ?? [])].sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    );
    if (!filterByDay || !date) return list;
    return list.filter((t) => {
      const key = new Intl.DateTimeFormat("en-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: activeViewZone,
      }).format(new Date(t.startsAt));
      return key === date;
    });
  }, [data?.times, filterByDay, date, activeViewZone]);

  const deleteTargetGroup = deleteSlotTarget
    ? (data?.times ?? []).find((t) => t.startsAt === deleteSlotTarget) ?? null
    : null;

  const durationOptions = useMemo(() => {
    const base = new Set([15, 30, 45, 60, 90]);
    if (data?.defaultSlotMinutes) base.add(data.defaultSlotMinutes);
    if (typeof slotMinutes === "number" && slotMinutes >= 15) base.add(slotMinutes);
    return [...base].sort((a, b) => a - b);
  }, [data?.defaultSlotMinutes, slotMinutes]);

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
            value={slotTimeZone}
            onChange={(e) => handleChangeSlotTimeZone(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-ink focus:border-[#007EA7] focus:outline-none"
          >
            {tzList.map((z) => (
              <option key={z} value={z}>
                {z} ({tzShortName(z)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            notice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {notice.text}
        </div>
      )}

      {error ? <InlineError error={error} /> : null}

      {/* Round Tabs + Summary Pills */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-full bg-slate-200/70 p-1" role="tablist">
          {roundsList.length === 0 && loading ? (
            <span className="inline-flex items-center gap-2 px-3 py-1.5 text-xs text-ink-muted">
              <Spinner /> Loading rounds…
            </span>
          ) : (
            roundsList.map((o) => {
              const active = (activeRoundObj?.round ?? round) === o.round;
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
            })
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#EBF6FA] px-3 py-1 text-[11px] font-semibold text-[#007EA7]">
            {Math.max(0, totals.capacity - totals.booked)} open seats
          </span>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
            {totals.booked} booked
          </span>
          <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-700">
            {data?.waiting?.length ?? 0} waiting to book
          </span>
        </div>
      </div>

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5 items-start">
        {/* Left: Add slots */}
        <form onSubmit={(e) => void addSlots(e)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-ink">Add slots</h3>
            <span className="text-[11px] text-ink-muted truncate">
              {activeRoundObj ? `${activeRoundObj.name} · Round ${activeRoundObj.round}` : round ? `Round ${round}` : "—"}
            </span>
          </div>

          <div className="space-y-3 border-t border-slate-200 pt-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">DATE AND TIME</div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Date</label>
              <input
                type="date"
                required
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
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Until</label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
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
                  value={slotMinutes === "" ? data?.defaultSlotMinutes ?? 45 : slotMinutes}
                  onChange={(e) => setSlotMinutes(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                >
                  {durationOptions.map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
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

            {data?.canManageOthers && data.staff.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-ink">Recruiters (1 seat each)</label>
                  <span className="text-[10px] font-semibold text-[#007EA7]">
                    {selectedStaffIds.length} seat{selectedStaffIds.length === 1 ? "" : "s"}/slot
                  </span>
                </div>
                <div className="max-h-28 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/50 divide-y divide-slate-100">
                  {data.staff.map((m) => {
                    const checked = selectedStaffIds.includes(m.userId);
                    return (
                      <label
                        key={m.userId}
                        className="flex items-center gap-2 px-2.5 py-1.5 text-[11px] text-ink cursor-pointer hover:bg-white"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedStaffIds((prev) =>
                              checked ? prev.filter((id) => id !== m.userId) : [...prev, m.userId],
                            )
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#007EA7] focus:ring-[#007EA7]"
                        />
                        <span className="truncate font-medium">{m.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving || !date || round === null || (data?.canManageOthers && selectedStaffIds.length === 0)}
            className="w-full rounded-xl bg-[#007EA7] hover:bg-[#0B1B48] py-2.5 text-xs font-semibold text-white shadow-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? "Adding slots…" : "Add slots"}
          </button>
        </form>

        {/* Right: Schedule */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
              <button
                type="button"
                onClick={() => {
                  const base = date ? new Date(`${date}T12:00:00`) : new Date();
                  base.setDate(base.getDate() - 1);
                  setDate(base.toISOString().slice(0, 10));
                  setFilterByDay(true);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-ink hover:bg-slate-50 shadow-sm cursor-pointer"
              >
                ‹ Previous
              </button>
              <span className="px-1">
                {filterByDay && date
                  ? new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })
                  : "All upcoming days"}
              </span>
              <button
                type="button"
                onClick={() => {
                  const base = date ? new Date(`${date}T12:00:00`) : new Date();
                  base.setDate(base.getDate() + 1);
                  setDate(base.toISOString().slice(0, 10));
                  setFilterByDay(true);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-ink hover:bg-slate-50 shadow-sm cursor-pointer"
              >
                Next ›
              </button>
              {filterByDay && (
                <button
                  type="button"
                  onClick={() => setFilterByDay(false)}
                  className="rounded-lg border border-[#007EA7]/30 bg-[#EBF6FA] px-2.5 py-1.5 text-[11px] font-semibold text-[#007EA7] hover:bg-sky-100 cursor-pointer"
                >
                  Show all
                </button>
              )}
            </div>
            <div className="text-[11px] text-ink-muted">
              {visibleGroups.length} time slot{visibleGroups.length === 1 ? "" : "s"} · {tzShortName(activeViewZone)}
            </div>
          </div>

          {loading && !data ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-ink-muted flex items-center justify-center gap-2">
              <Spinner /> Loading slots…
            </div>
          ) : visibleGroups.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-ink-muted space-y-2">
              <p>
                {filterByDay
                  ? "No slots on this date."
                  : "No slots yet for this round. Add some on the left."}
              </p>
              {filterByDay && (data?.times?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setFilterByDay(false)}
                  className="text-[#007EA7] font-semibold hover:underline cursor-pointer"
                >
                  View all {data!.times.length} upcoming slots
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {visibleGroups.map((s) => {
                const bookedNames = s.slots.filter((sl) => sl.booked).map((sl) => sl.booked!.candidateName);
                const endsAt = s.slots[0]?.endsAt;
                const openCount = s.capacity - s.booked;
                return (
                  <div key={s.startsAt} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex flex-wrap items-baseline gap-5">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                            {fmtDay(s.startsAt)}
                          </div>
                          <div className="text-sm font-bold text-ink">{fmtTime(s.startsAt)}</div>
                          {endsAt && <div className="text-[11px] text-ink-muted">to {fmtTime(endsAt)}</div>}
                        </div>
                        <div className="text-xs font-semibold text-ink">
                          {s.booked}/{s.capacity} booked
                        </div>
                      </div>
                      <span
                        className={`rounded-full border px-3 py-0.5 text-[11px] font-semibold ${
                          s.booked >= s.capacity
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : s.booked > 0
                              ? "border-amber-200 bg-amber-50 text-amber-800"
                              : "border-[#007EA7]/40 text-[#007EA7] bg-[#EBF6FA]/40"
                        }`}
                      >
                        {s.booked >= s.capacity ? "Fully booked" : s.booked > 0 ? "Partly booked" : "Open"}
                      </span>
                    </div>

                    <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center justify-between gap-3">
                      {bookedNames.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {bookedNames.slice(0, 3).map((name, idx) => (
                            <span key={name + idx} className="rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-1 text-[11px] font-medium text-ink">
                              {name}
                            </span>
                          ))}
                          {bookedNames.length > 3 && (
                            <span className="text-[11px] font-semibold text-ink-muted">+{bookedNames.length - 3} more</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-ink-muted">
                          No candidate booked · {s.slots.map((sl) => sl.staffName).join(", ")}
                        </span>
                      )}
                      {openCount > 0 && (
                        <button
                          type="button"
                          disabled={deleting === s.startsAt}
                          onClick={() => setDeleteSlotTarget(s.startsAt)}
                          className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer disabled:opacity-50"
                        >
                          {deleting === s.startsAt ? "Deleting…" : s.booked > 0 ? "Delete open seats" : "Delete slot"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {data?.waiting && data.waiting.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-2">
              <div className="text-xs font-bold text-amber-900">
                Waiting to book ({data.waiting.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {data.waiting.map((w) => (
                  <span key={w.roundId} className="rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-[11px] font-medium text-ink">
                    {w.candidateName} · <span className="text-ink-muted">{w.jobTitle}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      {deleteTargetGroup &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[200px]">
              <div className="w-52 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-rose-600 mb-4">
                  <Trash size={16} />
                </div>
                <h3 className="text-lg font-bold text-ink">Delete slot?</h3>
                <p className="text-[11px] text-ink-muted mt-1">
                  {fmtDay(deleteTargetGroup.startsAt)} · {fmtTime(deleteTargetGroup.startsAt)}
                </p>
              </div>
              <div className="flex-1 p-6 flex flex-col justify-between gap-5">
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3.5 flex items-start gap-2.5 text-xs text-rose-700">
                  <span className="shrink-0 font-bold">⚠</span>
                  <span>
                    {deleteTargetGroup.capacity - deleteTargetGroup.booked} open seat
                    {deleteTargetGroup.capacity - deleteTargetGroup.booked === 1 ? "" : "s"} will be removed. Candidates will no longer be able to book this time.
                  </span>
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
                    onClick={() => {
                      const target = deleteTargetGroup;
                      setDeleteSlotTarget(null);
                      void removeSlotGroup(target);
                    }}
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
