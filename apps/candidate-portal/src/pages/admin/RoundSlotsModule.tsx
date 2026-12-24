import { useCallback, useEffect, useMemo, useState } from "react";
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
import { RoundScheduleOverview } from "./RoundScheduleOverview";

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
  const [staffIds, setStaffIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const updateTimezone = useUpdateTimezone("admin");

  const tzList = useMemo(
    () => timezoneOptions([slotTimeZone, data?.myTimezone, data?.timezone]),
    [slotTimeZone, data?.myTimezone, data?.timezone],
  );
  const activeViewZone = useMemo(
    () => (viewMode === "company" ? resolveTimeZone(data?.timezone) : resolveTimeZone(slotTimeZone, data?.myTimezone, data?.timezone)),
    [viewMode, data?.timezone, data?.myTimezone, slotTimeZone],
  );

  const load = useCallback(
    async (r: SlotRound | null, quiet = false) => {
      if (!quiet) setLoading(true);
      setError(null);
      try {
        const res = await api<SlotsResponse>(tp(tenantSlug, r === null ? "/admin/slots" : `/admin/slots?round=${r}`));
        setData(res);
        if (r === null) setRound(res.round);
        const preferredTz = resolveTimeZone(res.myTimezone, getStoredTimeZone(), browserTimeZone(), res.timezone);
        setSlotTimeZone((prev) => (res.myTimezone ? res.myTimezone : prev || preferredTz));
        setSlotMinutes((prev) => (prev === "" ? res.defaultSlotMinutes : prev));
        setStaffIds((prev) => (prev.length ? prev : [res.me]));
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
    setSlotMinutes("");
    void load(round);
  }, [round, load]);

  const fmtDay = useCallback(
    (iso: string) =>
      new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", timeZone: activeViewZone }).format(new Date(iso)),
    [activeViewZone],
  );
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
    const out = new Map<string, SlotTimeGroup[]>();
    for (const t of data?.times ?? []) {
      const key = fmtDay(t.startsAt);
      out.set(key, [...(out.get(key) ?? []), t]);
    }
    return [...out.entries()];
  }, [data?.times, fmtDay]);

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
          ...(data?.canManageOthers ? { staffUserIds: staffIds } : {}),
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

  const toggleStaff = (id: string) =>
    setStaffIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-ink">Interview slots by round</h2>
          <p className="text-sm text-ink-muted">
            Slots are only needed for the live interview (Final Round). Recruiters offer their own times; each recruiter at a time is one
            seat, candidates book first come, first served, and a full time shows as unavailable. The First Round (AI assessment) and the
            Second Round (AI live task) need no slots: candidates take them on their own.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist">
        {(data?.rounds ?? []).map((o) => ({
          round: o.round,
          label: `${o.name} · Live interview`,
          hint: `Round ${o.round} · ${o.durationMinutes}-minute video interview`,
        })).map((t) => (
          <button
            key={t.round}
            type="button"
            role="tab"
            aria-selected={round === t.round}
            onClick={() => setRound(t.round)}
            className={`rounded-xl border px-4 py-2.5 text-left transition-colors cursor-pointer ${
              round === t.round ? "border-brand bg-brand/10 text-brand" : "border-line bg-white text-ink hover:border-brand/50"
            }`}
          >
            <span className="block text-sm font-bold">{t.label}</span>
            <span className="block text-[11px] text-ink-muted">{t.hint}</span>
          </button>
        ))}
      </div>

      {notice && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-2.5 text-sm ${
            notice.kind === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      {loading && !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : error ? (
        <InlineError error={error} />
      ) : data ? (
        <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
          <div className="space-y-5">
            <form onSubmit={addSlots} className="rounded-2xl border border-line bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <Plus size={16} className="text-brand" />
                <h3 className="text-sm font-bold text-ink">Add {data.roundName} slots</h3>
              </div>
              {data.canManageOthers ? (
                <Field label="Recruiters" hint="Each selected recruiter adds one seat at every time">
                  <div className="max-h-40 overflow-y-auto rounded-xl border border-line p-2 space-y-1">
                    {data.staff.map((s) => (
                      <label key={s.userId} className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-canvas cursor-pointer">
                        <input type="checkbox" checked={staffIds.includes(s.userId)} onChange={() => toggleStaff(s.userId)} />
                        <span className="font-medium text-ink">{s.name}</span>
                        {s.userId === data.me && <span className="text-[10px] text-ink-muted">(you)</span>}
                        <span className="ml-auto text-[10px] uppercase tracking-wide text-ink-muted">{s.role.toLowerCase()}</span>
                      </label>
                    ))}
                  </div>
                </Field>
              ) : (
                <p className="text-xs text-ink-muted">Slots are added under your name.</p>
              )}
              <Field label="Your timezone" hint="Saved to your account for creating and viewing slots">
                <Select value={slotTimeZone} onChange={(e) => handleChangeSlotTimeZone(e.target.value)}>
                  {tzList.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz} ({tzShortName(tz)})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={`Date (${tzShortName(slotTimeZone)})`}>
                <Input type="date" value={date} min={todayYmd(slotTimeZone)} onChange={(e) => setDate(e.target.value)} required />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="From">
                  <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
                </Field>
                <Field label="Until">
                  <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Slot length">
                  <Select value={slotMinutes === "" ? "" : String(slotMinutes)} onChange={(e) => setSlotMinutes(Number(e.target.value))}>
                    {[30, 45, 60, 90, 120].map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Break between">
                  <Select value={String(gapMinutes)} onChange={(e) => setGapMinutes(Number(e.target.value))}>
                    {[0, 5, 10, 15, 30].map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Button type="submit" block loading={saving} disabled={saving || (data.canManageOthers && staffIds.length === 0)}>
                Add slots
              </Button>
            </form>

            <div className="rounded-2xl border border-line bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-amber-600" />
                <h3 className="text-sm font-bold text-ink">Waiting to book ({data.waiting.length})</h3>
              </div>
              {data.waiting.length === 0 ? (
                <p className="text-xs text-ink-muted">No candidate is waiting to book the {data.roundName}.</p>
              ) : (
                <ul className="space-y-2">
                  {data.waiting.map((w) => (
                    <li key={w.roundId} className="rounded-xl border border-line-soft bg-canvas/40 px-3 py-2">
                      <p className="text-sm font-semibold text-ink">{w.candidateName}</p>
                      <p className="text-[11px] text-ink-muted">
                        {w.jobTitle} · {w.email}
                      </p>
                      {w.bookByAt && <p className="text-[11px] text-amber-700">Book by {fmtStamp(w.bookByAt)}</p>}
                    </li>
                  ))}
                </ul>
              )}
              {data.waiting.length > 0 && totals.capacity - totals.booked < data.waiting.length && (
                <p className="text-[11px] font-medium text-rose-700">
                  Fewer open seats ({totals.capacity - totals.booked}) than waiting candidates. Add more slots.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Calendar size={16} className="text-brand" />
                <h3 className="text-sm font-bold text-ink">{data.roundName} schedule</h3>
                <span className="rounded-full bg-canvas border border-line px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                  {tzShortName(activeViewZone)} · {activeViewZone}
                </span>
                {loading && <Spinner />}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <div className="inline-flex rounded-lg border border-line bg-canvas/50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode("mine")}
                    className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                      viewMode === "mine" ? "bg-white text-brand shadow-xs" : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    My timezone
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("company")}
                    className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                      viewMode === "company" ? "bg-white text-brand shadow-xs" : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    Company ({tzShortName(data.timezone)})
                  </button>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">{totals.capacity} seats</span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">{totals.booked} booked</span>
                <span className="rounded-full bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-700">{totals.fullTimes} full times</span>
              </div>
            </div>
            {data.canManageOthers && (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line-soft pt-3 text-[11px] text-ink-muted">
                <span>Company default timezone:</span>
                <select
                  aria-label="Company default timezone"
                  value={data.timezone}
                  disabled={savingCompanyTz}
                  onChange={(e) => void handleChangeCompanyTimeZone(e.target.value)}
                  className="rounded-lg border border-line bg-white px-2 py-1 text-[11px] font-semibold text-ink focus:border-brand focus:outline-none disabled:opacity-60"
                >
                  {tzList.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz} ({tzShortName(tz)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {byDay.length === 0 ? (
              <p className="py-10 text-center text-sm text-ink-muted">No slots yet for this round. Add some on the left.</p>
            ) : (
              byDay.map(([day, times]) => (
                <section key={day} className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-ink-muted">{day}</h4>
                  <div className="space-y-2">
                    {times.map((t) => {
                      const past = new Date(t.startsAt).getTime() <= Date.now();
                      const full = t.booked >= t.capacity;
                      const bookings = t.slots
                        .filter((s) => s.booked)
                        .sort((a, b) => (a.booked!.bookedAt ?? "").localeCompare(b.booked!.bookedAt ?? ""));
                      return (
                        <div key={t.startsAt} className={`rounded-xl border p-3 ${past ? "opacity-60" : ""} ${full ? "border-rose-200" : "border-line"}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Clock size={14} className="text-ink-muted" />
                              <span className="text-sm font-bold text-ink">
                                {fmtTime(t.startsAt)} – {fmtTime(t.slots[0]!.endsAt)}
                              </span>
                            </div>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                past
                                  ? "border-slate-200 bg-slate-50 text-slate-600"
                                  : full
                                    ? "border-rose-200 bg-rose-50 text-rose-700"
                                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {past ? "Past" : full ? "Full · unavailable to candidates" : `${t.capacity - t.booked} of ${t.capacity} open`}
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {t.slots.map((s) => (
                              <span
                                key={s.id}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${
                                  s.booked ? "border-brand/30 bg-brand/5 text-ink" : "border-line bg-canvas/40 text-ink-muted"
                                }`}
                              >
                                <span className="font-semibold">{s.staffName}</span>
                                {s.booked ? (
                                  <span>→ {s.booked.candidateName}</span>
                                ) : (
                                  !past &&
                                  (data.canManageOthers || s.staffUserId === data.me) && (
                                    <button
                                      type="button"
                                      aria-label={`Remove ${s.staffName}'s slot`}
                                      title="Remove this slot"
                                      disabled={deleting === s.id}
                                      onClick={() => void removeSlot(s.id)}
                                      className="text-rose-600 hover:text-rose-800 cursor-pointer disabled:opacity-50"
                                    >
                                      <Trash size={12} />
                                    </button>
                                  )
                                )}
                              </span>
                            ))}
                          </div>

                          {bookings.length > 0 && (
                            <ol className="mt-2 space-y-1 border-t border-line-soft pt-2">
                              {bookings.map((s, i) => (
                                <li key={s.id} className="flex flex-wrap items-center gap-x-2 text-[11px] text-ink-muted">
                                  <span className="font-bold text-ink">#{i + 1}</span>
                                  <span className="font-semibold text-ink">{s.booked!.candidateName}</span>
                                  <span>{s.booked!.jobTitle}</span>
                                  <span>with {s.staffName}</span>
                                  {s.booked!.bookedAt && <span>· booked {fmtStamp(s.booked!.bookedAt)}</span>}
                                  {s.booked!.roundStatus !== "SCHEDULED" && <span>· {s.booked!.roundStatus.toLowerCase().replace(/_/g, " ")}</span>}
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </div>
        </div>
      ) : null}

      <RoundScheduleOverview tenantSlug={tenantSlug} displayTimeZone={activeViewZone} />
    </div>
  );
}
