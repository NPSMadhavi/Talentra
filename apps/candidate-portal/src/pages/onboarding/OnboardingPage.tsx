import { ACCEPTED_DOCUMENT_MIME, type OnboardingDto } from "@verity/shared";
import { clsx } from "clsx";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateApplication, useOnboarding, useUploadOnboardingFile } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button } from "@/components/ui/Button";
import { Pill, type Tone } from "@/components/ui/Card";
import { InlineError, PageLoader } from "@/components/ui/feedback";
import { Bag, Check, Clock, Eye, Hourglass, Pin, Upload, User } from "@/components/ui/icons";
import { api, fileUrl, tp } from "@/lib/api";
import { useFormat } from "@/lib/format";

const MAX_MB = 10;
const toneFor: Record<OnboardingDto["tasks"][number]["status"], Tone> = { PENDING: "amber", SUBMITTED: "blue", VERIFIED: "teal", REJECTED: "red" };

function TaskRow({ task, appId }: { task: OnboardingDto["tasks"][number]; appId: string }) {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const upload = useUploadOnboardingFile(tenant.slug, appId);
  const input = useRef<HTMLInputElement>(null);
  const open = task.status === "PENDING" || task.status === "REJECTED";
  return (
    <li className="flex flex-col gap-2 border-t border-line-soft py-4 first:border-t-0">
      <div className="flex flex-wrap items-center gap-4">
        <span
          className={clsx(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
            task.status === "VERIFIED" && "bg-ok text-white",
            task.status === "SUBMITTED" && "bg-info-soft text-info-ink",
            open && "border-2 border-dashed border-[#C9D3E0] text-ink-muted",
          )}
        >
          {task.status === "VERIFIED" ? <Check size={16} /> : task.status === "SUBMITTED" ? <Hourglass size={16} /> : null}
        </span>
        <div className="flex min-w-[220px] flex-1 flex-col gap-0.5">
          <p className="text-[15px] font-semibold">{task.title}{!task.required && <span className="font-normal text-ink-muted"> · {t("common.optional")}</span>}</p>
          {task.description && <p className="text-[13px] text-ink-muted">{task.description}</p>}
          {task.file && <p className="text-[13px] text-ink-muted">{task.file.name}</p>}
        </div>
        <Pill tone={toneFor[task.status]}>{t(`onboarding.status.${task.status}`)}</Pill>
        {task.file && (
          <a
            href={`${fileUrl(task.file.id)}?inline=1`}
            target="_blank"
            rel="noopener noreferrer"
            title="View document"
            aria-label={`View ${task.title}`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink hover:border-brand hover:text-brand"
          >
            <Eye size={16} />
          </a>
        )}
        {open && (
          <>
            <Button variant="ghost" icon={<Upload size={16} />} loading={upload.isPending} onClick={() => input.current?.click()}>{t("common.upload")}</Button>
            <input
              ref={input} type="file" className="sr-only" tabIndex={-1} accept={[...ACCEPTED_DOCUMENT_MIME, ".pdf", ".jpg", ".jpeg", ".png"].join(",")}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  upload.mutate({ taskId: task.id, file });
                }
                e.target.value = "";
              }}
            />
          </>
        )}
      </div>
      {task.status === "REJECTED" && task.reviewerNote && <p className="ml-12 text-[13px] text-danger">{t("onboarding.reviewerNote", { note: task.reviewerNote })}</p>}
      <div className="ml-12"><InlineError error={upload.error} /></div>
    </li>
  );
}

const calendarDate = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });

const NEGOTIATION_LABEL: Record<NonNullable<OnboardingDto["negotiation"]>["status"], { text: string; tone: Tone }> = {
  PROPOSED: { text: "Waiting for your answer", tone: "amber" },
  HR_COUNTERED: { text: "HR proposed a new date", tone: "amber" },
  CANDIDATE_REQUESTED: { text: "Your request is with HR", tone: "blue" },
  CONFIRMED: { text: "Confirmed", tone: "teal" },
  ONBOARDED: { text: "Joined", tone: "teal" },
};

function JoiningDateCard({ appId, data, onChanged }: { appId: string; data: OnboardingDto; onChanged: () => void }) {
  const tenant = useTenantCtx();
  const qc = useQueryClient();
  const n = data.negotiation;
  const [mode, setMode] = useState<"idle" | "change">("idle");
  const [requestedDate, setRequestedDate] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (!n) {
    return <p className="text-sm text-ink-muted">HR will propose your joining date after reviewing your documents. You will get an email and a notification here.</p>;
  }
  const label = NEGOTIATION_LABEL[n.status];
  const awaitingMe = n.status === "PROPOSED" || n.status === "HR_COUNTERED";
  const today = new Date().toISOString().slice(0, 10);

  const act = async (action: "ACCEPT" | "COUNTER") => {
    setBusy(true);
    setError(null);
    try {
      await api(tp(tenant.slug, `/lifecycle/onboarding/${appId}/candidate-date-action`), {
        json: action === "ACCEPT" ? { action } : { action, requestedDate, reason },
      });
      setMode("idle");
      setRequestedDate("");
      setReason("");
      invalidateApplication(qc, tenant.slug, appId);
      onChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">Joining date</span>
        <Pill tone={label.tone}>{label.text}</Pill>
      </div>
      {n.status === "CONFIRMED" || n.status === "ONBOARDED" ? (
        <p className="font-display text-xl font-bold">{n.confirmedDate ? calendarDate(n.confirmedDate) : ""}</p>
      ) : n.status === "CANDIDATE_REQUESTED" ? (
        <p className="text-sm">
          You asked for <strong>{n.requestedDate ? calendarDate(n.requestedDate) : ""}</strong>. HR will approve it or suggest another date.
        </p>
      ) : (
        <p className="text-sm">
          HR proposed <strong>{n.proposedDate ? calendarDate(n.proposedDate) : ""}</strong>.
        </p>
      )}

      {awaitingMe && mode === "idle" && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" loading={busy} onClick={() => void act("ACCEPT")}>Accept this date</Button>
          <Button size="sm" variant="ghost" onClick={() => setMode("change")}>Ask for another date</Button>
        </div>
      )}
      {awaitingMe && mode === "change" && (
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-canvas p-3">
          <label className="text-xs font-semibold text-ink-muted" htmlFor="req-date">Date you would like to join</label>
          <input id="req-date" type="date" min={today} value={requestedDate} onChange={(e) => setRequestedDate(e.target.value)} className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm" />
          <label className="text-xs font-semibold text-ink-muted" htmlFor="req-reason">Reason</label>
          <input id="req-reason" type="text" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. notice period at my current employer" className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={busy} disabled={!requestedDate || reason.trim().length < 3} onClick={() => void act("COUNTER")}>Send request</Button>
            <Button size="sm" variant="ghost" onClick={() => setMode("idle")}>Cancel</Button>
          </div>
        </div>
      )}
      <InlineError error={error} />

      {n.history.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-line-soft pt-2">
          <span className="text-[10px] font-bold uppercase text-ink-muted">History</span>
          {n.history.map((h, idx) => (
            <div key={`${h.at}-${idx}`} className="text-[12px] text-ink-2">
              <strong>{h.actor === "HR" ? "HR" : "You"}</strong>{" "}
              {h.action === "PROPOSE" ? "proposed" : h.action === "COUNTER" ? (h.actor === "HR" ? "proposed instead" : "asked for") : h.action === "ACCEPT" ? "accepted" : h.action === "JOINED" ? "confirmed joining on" : h.action.toLowerCase()}{" "}
              {calendarDate(h.date)}
              {h.reason && h.action === "COUNTER" ? ` — ${h.reason}` : ""}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function OnboardingPage() {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const f = useFormat();
  const { appId = "" } = useParams();
  const q = useOnboarding(tenant.slug, appId);

  if (q.isPending) return <PageLoader />;
  if (q.error || !q.data) {
    return (
      <div className="card mx-auto max-w-xl p-6">
        <InlineError error={q.error} />
      </div>
    );
  }
  const data = q.data;
  const tasks = data.tasks;
  const joining = data.joining;
  const confirmed = data.negotiation?.confirmedDate ?? null;

  const kv = (icon: React.ReactNode, label: string, value: string | null) =>
    value ? (
      <div className="flex items-start gap-3.5">
        <span className="mt-0.5 text-ink-muted">{icon}</span>
        <div><p className="text-[13px] text-ink-muted">{label}</p><p className="whitespace-pre-line text-sm font-semibold">{value}</p></div>
      </div>
    ) : null;

  return (
    <>
      <section className="card flex flex-wrap items-center justify-between gap-7 md:p-8">
        <div className="flex min-w-[300px] flex-1 flex-col gap-2.5">
          <h1 className="text-[30px] leading-tight">
            {data.hired ? "Welcome to the team!" : confirmed ? `You join on ${calendarDate(confirmed)}` : t("onboarding.titleNoDate")}
          </h1>
          <p className="text-[15px] leading-relaxed text-ink-muted">
            {data.hired
              ? "HR has confirmed you as an employee."
              : confirmed
                ? `${t("onboarding.daysToGo", { count: Math.max(0, f.daysUntil(`${confirmed}T12:00:00Z`)) })} On your first day HR confirms you as an employee.`
                : "Keep your documents up to date and agree your joining date with HR here."}
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-start gap-6">
        <section className="card flex min-w-0 flex-[999_1_560px] flex-col gap-2 md:p-8" aria-labelledby="docs-h">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 id="docs-h" className="text-[22px]">{t("onboarding.docs")}</h2>
            <span className="text-[13px] text-ink-muted">{t("onboarding.formats", { mb: MAX_MB })}</span>
          </div>
          {tasks.length === 0 ? <p className="text-sm text-ink-muted">{t("onboarding.empty")}</p> : <ul>{tasks.map((task) => <TaskRow key={task.id} task={task} appId={appId} />)}</ul>}
          <p className="border-t border-line-soft pt-3.5 text-[13px] text-ink-muted">{t("onboarding.secure")}</p>
        </section>
        <aside className="card flex min-w-0 flex-[1_1_340px] flex-col gap-4 md:p-8">
          <h2 className="text-[17px]">{t("onboarding.firstDay")}</h2>
          <JoiningDateCard appId={appId} data={data} onChanged={() => void q.refetch()} />
          {joining && (
            <div className="flex flex-col gap-3 border-t border-line-soft pt-4">
              {kv(
                <Clock size={20} />,
                t("onboarding.arrive"),
                (() => {
                  const raw = String(joining.arrivalTime || "").trim();
                  const m = /^(\d{1,2}):(\d{2})$/.exec(raw);
                  if (!m) return raw || null;
                  const h24 = Number(m[1]);
                  if (h24 < 0 || h24 > 23) return raw;
                  return `${h24 % 12 || 12}:${m[2]} ${h24 >= 12 ? "PM" : "AM"}`;
                })(),
              )}
              {kv(<Pin size={20} />, t("onboarding.where"), joining.location)}
              {kv(<User size={20} />, t("onboarding.contact"), [joining.contactName, joining.contactTitle].filter(Boolean).join(" · ") || null)}
              {kv(<Bag size={20} />, t("onboarding.bring"), joining.whatToBring)}
              {joining.notes && <p className="whitespace-pre-line rounded-2xl bg-[#F7F9FC] p-4 text-[13px] leading-relaxed text-ink-2">{joining.notes}</p>}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
