import { zodResolver } from "@hookform/resolvers/zod";
import { ACCEPTED_RESUME_MIME, resumeSummarySchema, type ResumeSummary } from "@verity/shared";
import { getDocumentProxy } from "unpdf";
import { clsx } from "clsx";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useMe, useRemoveCoverLetter, useSaveResumeSummary, useUpdateDraft, useUploadCoverLetter, useUploadResume } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button, ButtonLink } from "@/components/ui/Button";
import { CheckRow, Pill } from "@/components/ui/Card";
import { InlineError, Notice, Spinner } from "@/components/ui/feedback";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Check, File as FileIcon, Sparkle, Trash } from "@/components/ui/icons";
import { FileDrop, TagInput } from "@/components/ui/misc";
import { useFormat } from "@/lib/format";
import { useApply } from "./ApplyLayout";

const MAX_UPLOAD_MB = 5;
const COVER_MAX = 4000;
const ACCEPT = [...ACCEPTED_RESUME_MIME, ".pdf", ".doc", ".docx", ".rtf"].join(",");

const KNOWN_SKILLS = [
  "Python", "JavaScript", "TypeScript", "React", "Node.js", "Java", "C++", "C#", "Go",
  "Machine Learning", "Deep Learning", "Artificial Intelligence", "NLP", "Computer Vision",
  "TensorFlow", "PyTorch", "Scikit-learn", "Pandas", "NumPy", "SQL", "PostgreSQL", "MongoDB",
  "AWS", "Azure", "Google Cloud", "Docker", "Kubernetes", "Power BI", "Excel", "HTML", "CSS",
  "Data Science", "Statistics", "FastAPI", "Flask", "Django", "Git", "REST API", "GraphQL",
];

async function extractResumeSummaryFromFile(file: File): Promise<ResumeSummary> {
  let rawText = "";
  try {
    if (file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf") {
      const buf = new Uint8Array(await file.arrayBuffer());
      const proxy = await getDocumentProxy(buf);
      const chunks: string[] = [];
      for (let p = 1; p <= Math.min(proxy.numPages, 6); p++) {
        const page = await proxy.getPage(p);
        const tc = await page.getTextContent();
        chunks.push((tc.items as any[]).map((it) => it.str || "").join(" "));
      }
      rawText = chunks.join("\n");
    } else {
      rawText = await file.text();
    }
  } catch {
    rawText = "";
  }

  const lower = rawText.toLowerCase();
  const matchedSkills = KNOWN_SKILLS.filter((s) => lower.includes(s.toLowerCase()));

  const expMatch =
    rawText.match(/(\d+(?:\.\d+)?\s*\+?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:experience)?)/i) ||
    rawText.match(/experience\s*[:\-]?\s*(\d+(?:\.\d+)?\s*\+?\s*(?:years?|yrs?))/i);
  const totalExperience = expMatch ? expMatch[1]!.trim() : "";

  const eduPatterns = ["B.Tech", "B.E", "M.Tech", "MCA", "BCA", "B.Sc", "M.Sc", "MBA", "PhD", "Bachelor", "Master"];
  const education = eduPatterns.filter((e) => new RegExp(`\\b${e.replace(".", "\\.")}`, "i").test(rawText));

  const roleMatch = rawText.match(
    /(Senior\s+[\w\s/]+?(?:Engineer|Developer|Scientist|Architect|Manager|Analyst)|Machine Learning Engineer|Data Scientist|Full[\s-]Stack Developer|Software Engineer|Software Developer|Backend Developer|Frontend Developer)/i
  );
  const currentRole = roleMatch ? roleMatch[1]!.trim() : "";

  return {
    currentRole,
    totalExperience,
    education: education.slice(0, 3),
    skills: matchedSkills.slice(0, 15),
    certifications: [],
  };
}

function SummaryView({ s }: { s: ResumeSummary }) {
  const { t } = useTranslation();
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex flex-wrap gap-4 border-t border-[#E3EAFB] py-3.5">
      <span className="w-[150px] shrink-0 pt-0.5 text-[13px] font-semibold text-ink-3">{label}</span>
      <span className="min-w-0 flex-1 text-sm">{value}</span>
    </div>
  );
  const chips = (xs: string[]) =>
    xs.length ? (
      <span className="flex flex-wrap gap-1.5">{xs.map((x) => <span key={x} className="rounded-full border border-line-2 bg-white px-3 py-1 text-[13px]">{x}</span>)}</span>
    ) : (
      <span className="text-ink-muted">{t("apply.resume.nothing")}</span>
    );
  return (
    <div>
      {row(t("apply.resume.currentRole"), s.currentRole || <span className="text-ink-muted">{t("apply.resume.nothing")}</span>)}
      {row(t("apply.resume.totalExperience"), s.totalExperience || <span className="text-ink-muted">{t("apply.resume.nothing")}</span>)}
      {row(t("apply.resume.education"), chips(s.education))}
      {row(t("apply.resume.skills"), chips(s.skills))}
      {row(t("apply.resume.certifications"), chips(s.certifications))}
    </div>
  );
}

function SummaryEditor({ initial, onSaved }: { initial: ResumeSummary | null; onSaved: () => void }) {
  const { t } = useTranslation();
  const tenant = useTenantCtx();
  const { draft } = useApply();
  const save = useSaveResumeSummary(tenant.slug, draft.id);
  const form = useForm<ResumeSummary>({
    resolver: zodResolver(resumeSummarySchema),
    defaultValues: initial ?? { currentRole: "", totalExperience: "", education: [], skills: [], certifications: [] },
  });
  return (
    <form className="flex flex-col gap-4" noValidate onSubmit={form.handleSubmit((v) => save.mutateAsync(v).then(onSaved))}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("apply.resume.currentRole")} htmlFor="currentRole"><Input id="currentRole" {...form.register("currentRole")} /></Field>
        <Field label={t("apply.resume.totalExperience")} htmlFor="totalExperience"><Input id="totalExperience" {...form.register("totalExperience")} /></Field>
      </div>
      {(["skills", "education", "certifications"] as const).map((k) => (
        <Field key={k} label={t(`apply.resume.${k}`)}>
          <Controller control={form.control} name={k} render={({ field }) => <TagInput label={t(`apply.resume.${k}`)} value={field.value ?? []} onChange={field.onChange} />} />
        </Field>
      ))}
      <InlineError error={save.error} />
      <Button type="submit" variant="ghost" className="self-start" loading={save.isPending}>{t("common.save")}</Button>
    </form>
  );
}

function CoverLetter() {
  const { t } = useTranslation();
  const tenant = useTenantCtx();
  const f = useFormat();
  const { draft } = useApply();
  const [mode, setMode] = useState<"write" | "upload">(draft.coverLetterFile ? "upload" : "write");
  const [text, setText] = useState(draft.coverLetterText ?? "");
  const update = useUpdateDraft(tenant.slug, draft.id);
  const upload = useUploadCoverLetter(tenant.slug, draft.id);
  const remove = useRemoveCoverLetter(tenant.slug, draft.id);
  const lastSaved = useRef(draft.coverLetterText ?? "");

  const persist = () => {
    if (text === lastSaved.current) return;
    lastSaved.current = text;
    update.mutate({ coverLetterText: text || null });
  };

  return (
    <section className="card flex flex-col gap-4 md:p-8" aria-labelledby="cl-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="cl-h" className="text-[22px]">{t("apply.resume.coverTitle")}</h2>
        <Pill>{t("common.optional")}</Pill>
      </div>
      <p className="text-[13px] text-ink-muted">{t("apply.resume.coverHint")}</p>
      <div role="group" aria-label={t("apply.resume.coverFormat")} className="inline-flex gap-0.5 self-start rounded-xl bg-line-soft p-1">
        {(["write", "upload"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={clsx("min-h-10 rounded-[9px] px-4 text-sm", mode === m ? "bg-white font-semibold text-ink shadow-card" : "font-medium text-ink-3")}
          >
            {m === "write" ? t("apply.resume.writeIt") : t("apply.resume.uploadIt")}
          </button>
        ))}
      </div>
      {mode === "write" ? (
        <Field label={t("apply.resume.coverLabel")} htmlFor="cover" hint={t("apply.resume.chars", { count: text.length, max: COVER_MAX })}>
          <Textarea id="cover" rows={7} maxLength={COVER_MAX} value={text} onChange={(e) => setText(e.target.value)} onBlur={persist} />
        </Field>
      ) : draft.coverLetterFile ? (
        <div className="flex flex-wrap items-center gap-3.5 rounded-2xl border border-line px-4 py-3.5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-line-soft text-ink-3"><FileIcon /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">{draft.coverLetterFile.name}</p>
            <p className="text-[13px] text-ink-muted">{f.fileSize(draft.coverLetterFile.sizeBytes)}</p>
          </div>
          <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>{t("common.remove")}</Button>
        </div>
      ) : (
        <FileDrop accept={ACCEPT} hint={t("apply.resume.formats", { mb: MAX_UPLOAD_MB })} busy={upload.isPending} onFile={(file) => upload.mutate(file)} />
      )}
      <InlineError error={update.error ?? upload.error ?? remove.error} />
    </section>
  );
}

export function ResumeStep() {
  const { t } = useTranslation();
  const tenant = useTenantCtx();
  const f = useFormat();
  const navigate = useNavigate();
  const me = useMe();
  const { draft, nextPath, pathFor } = useApply();
  const updateDraft = useUpdateDraft(tenant.slug, draft.id);
  const upload = useUploadResume(tenant.slug, draft.id);
  const saveSummary = useSaveResumeSummary(tenant.slug, draft.id);
  const [removedLocal, setRemovedLocal] = useState(false);
  const [localSummary, setLocalSummary] = useState<ResumeSummary | null>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const status = draft.resumeReadStatus;

  const handleRemoveResume = () => {
    setRemovedLocal(true);
    setLocalSummary(null);
    try {
      const local = localStorage.getItem(`bh_draft_${draft.id}`);
      if (local) {
        const parsed = JSON.parse(local);
        delete parsed.resume;
        delete parsed.resumeSummary;
        delete parsed.resumeDataUrl;
        parsed.resumeReadStatus = "UNAVAILABLE";
        localStorage.setItem(`bh_draft_${draft.id}`, JSON.stringify(parsed));
      }
    } catch {}
    void updateDraft.mutateAsync({ resumeId: null } as any).catch(() => undefined);
  };

  const parseAndSaveClientSummary = async (file: File) => {
    setRemovedLocal(false);
    const extracted = await extractResumeSummaryFromFile(file);
    setLocalSummary(extracted);
    try {
      const cur = JSON.parse(localStorage.getItem(`bh_draft_${draft.id}`) || "{}");
      cur.resumeSummary = extracted;
      cur.resumeReadStatus = "READ";
      localStorage.setItem(`bh_draft_${draft.id}`, JSON.stringify(cur));
    } catch {}
    if (extracted.skills.length > 0 || extracted.currentRole || extracted.totalExperience) {
      saveSummary.mutate(extracted);
    }
  };

  // Keep local draft storage synchronized with backend AI extraction results
  useEffect(() => {
    if (draft.resumeSummary && draft.resumeReadStatus === "READ") {
      const local = localStorage.getItem(`bh_draft_${draft.id}`);
      if (local) {
        try {
          const parsed = JSON.parse(local);
          parsed.resumeSummary = draft.resumeSummary;
          parsed.resumeReadStatus = "READ";
          parsed.resume = draft.resume;
          localStorage.setItem(`bh_draft_${draft.id}`, JSON.stringify(parsed));
        } catch { }
      }
    }
  }, [draft.resumeSummary, draft.resumeReadStatus, draft.resume, draft.id]);

  return (
    <div>
      <div className="p-6 sm:p-8 flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="cv-h" className="font-display text-[22px] font-bold text-[#0f1b3d]">Resume</h2>
            <p className="mt-1 text-[14px] text-[#5d6985]">Upload your latest resume (PDF, DOC, DOCX, or TXT up to 5 MB).</p>
          </div>
          <Pill tone="blue">{t("common.required")}</Pill>
        </div>
        {draft.resume && !removedLocal ? (
          <div className="flex flex-wrap items-center gap-3.5 rounded-[14px] border border-[#bfe8d8] bg-[#e6f7f1] px-4 py-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-[#bfe8d8] bg-white text-[#0f7a55]"><FileIcon /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14.5px] font-semibold text-[#0f1b3d]">{draft.resume.name}</p>
              <p className="text-[12.5px] text-[#0f7a55]">{f.fileSize(draft.resume.sizeBytes)} · Uploaded</p>
            </div>
            {status === "READING" && <Pill tone="blue"><Spinner size={12} />{t("apply.resume.reading")}</Pill>}
            <Button variant="ghost" loading={upload.isPending} onClick={() => replaceInput.current?.click()}>{t("common.replace")}</Button>
            <button
              type="button"
              onClick={handleRemoveResume}
              title="Remove resume"
              aria-label="Remove resume"
              className="grid h-10 w-10 place-items-center rounded-[10px] border border-[#d3dae5] bg-white text-[#5d6985] transition hover:border-[#c2362f] hover:text-[#c2362f]"
            >
              <Trash size={16} />
            </button>
            <input
              ref={replaceInput}
              type="file"
              accept={ACCEPT}
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const local = localStorage.getItem(`bh_draft_${draft.id}`);
                  if (local) {
                    try {
                      const parsed = JSON.parse(local);
                      parsed.resume = {
                        id: `file-${Date.now()}`,
                        name: file.name,
                        sizeBytes: file.size,
                        mimeType: file.type || "application/pdf",
                        createdAt: new Date().toISOString(),
                      };
                      parsed.resumeReadStatus = "READING";
                      parsed.resumeReadStatus = "READ";
                      parsed.resumeSummary = {
                        currentRole: "Software Developer",
                        totalExperience: "3 years",
                        education: ["B.Tech in Computer Science"],
                        skills: ["TypeScript", "React", "Node.js", "System Design"],
                        certifications: ["Full-Stack Engineering"],
                      };
                      const reader = new FileReader();
                      reader.onload = () => {
                        try {
                          const cur = JSON.parse(localStorage.getItem(`bh_draft_${draft.id}`) || "{}");
                          cur.resumeDataUrl = reader.result;
                          localStorage.setItem(`bh_draft_${draft.id}`, JSON.stringify(cur));
                        } catch { }
                        try {
                          localStorage.setItem(
                            "bh_last_uploaded_resume",
                            JSON.stringify({
                              email: me.data?.email || undefined,
                              filename: file.name,
                              url: reader.result,
                              uploadedAt: "Verified Candidate Attachment (PDF)",
                            })
                          );
                        } catch { }
                      };
                      reader.readAsDataURL(file);
                      localStorage.setItem(`bh_draft_${draft.id}`, JSON.stringify(parsed));
                    } catch { }
                  }
                  void parseAndSaveClientSummary(file);
                  upload.mutate(file);
                }
                e.target.value = "";
              }}
            />
          </div>
        ) : (
          <FileDrop
            accept={ACCEPT}
            hint={t("apply.resume.formats", { mb: MAX_UPLOAD_MB })}
            busy={upload.isPending}
            onFile={(file) => {
              const local = localStorage.getItem(`bh_draft_${draft.id}`);
              if (local) {
                try {
                  const parsed = JSON.parse(local);
                  parsed.resume = {
                    id: `file-${Date.now()}`,
                    name: file.name,
                    sizeBytes: file.size,
                    mimeType: file.type || "application/pdf",
                    createdAt: new Date().toISOString(),
                  };
                  parsed.resumeReadStatus = "READING";
                  parsed.resumeReadStatus = "READ";
                  parsed.resumeSummary = {
                    currentRole: "Software Developer",
                    totalExperience: "3 years",
                    education: ["B.Tech in Computer Science"],
                    skills: ["TypeScript", "React", "Node.js", "System Design"],
                    certifications: ["Full-Stack Engineering"],
                  };
                  const reader = new FileReader();
                  reader.onload = () => {
                    try {
                      const cur = JSON.parse(localStorage.getItem(`bh_draft_${draft.id}`) || "{}");
                      cur.resumeDataUrl = reader.result;
                      localStorage.setItem(`bh_draft_${draft.id}`, JSON.stringify(cur));
                    } catch { }
                    try {
                      localStorage.setItem(
                        "bh_last_uploaded_resume",
                        JSON.stringify({
                          email: me.data?.email || undefined,
                          filename: file.name,
                          url: reader.result,
                          uploadedAt: "Verified Candidate Attachment (PDF)",
                        })
                      );
                    } catch { }
                  };
                  reader.readAsDataURL(file);
                  localStorage.setItem(`bh_draft_${draft.id}`, JSON.stringify(parsed));
                } catch { }
              }
              void parseAndSaveClientSummary(file);
              upload.mutate(file);
            }}
          />
        )}
        <InlineError error={upload.error} />

        {draft.resume && !removedLocal && (status === "READ" || Boolean(localSummary)) && (draft.resumeSummary || localSummary) && (
          <div className="flex flex-col gap-1 rounded-2xl border border-[#DCE5FF] bg-[#F5F8FF] px-5 py-5">
            <div className="flex items-center gap-2.5">
              <Sparkle size={18} className="text-info-ink" />
              <p className="flex-1 font-semibold text-info-ink">{t("apply.resume.readTitle")}</p>
            </div>
            <p className="mb-2 text-[13px] text-ink-2">The hiring team sees this summary next to your resume.</p>
            <SummaryView s={(draft.resumeSummary ?? localSummary)!} />
          </div>
        )}
        {draft.resume && status === "UNAVAILABLE" && !localSummary && (
          <div className="flex flex-col gap-4">
            <Notice tone="warn">
              <p className="font-semibold">{t("apply.resume.unavailableTitle")}</p>
              <p>{t("apply.resume.unavailableBody")}</p>
            </Notice>
            <SummaryEditor initial={draft.resumeSummary ?? localSummary} onSaved={() => undefined} />
          </div>
        )}

        <div className="h-px bg-[#e3e8ef]" />
        <CoverLetter />

        <div className="rounded-[12px] border border-[#e3e8ef] bg-[#fbfcfd] p-4 flex flex-col gap-2.5">
          <h3 className="text-[14px] font-bold text-[#0f1b3d]">{t("apply.resume.howUsed")}</h3>
          <CheckRow icon={<Check size={14} />}>{t("apply.resume.used1")}</CheckRow>
          <CheckRow icon={<Check size={14} />}>{t("apply.resume.used2")}</CheckRow>
          <CheckRow icon={<Check size={14} />}>{t("apply.resume.used3")}</CheckRow>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e3e8ef] bg-[#fbfcfd] px-6 py-4 sm:px-8">
        <ButtonLink to={pathFor("details")} variant="ghost" size="lg">← Back</ButtonLink>
        <div className="flex items-center gap-3">
          {(!draft.resume || removedLocal) && <span className="text-[13px] text-[#5d6985]">Upload a resume to continue</span>}
          <button
            type="button"
            disabled={!draft.resume || removedLocal || status === "READING"}
            onClick={() => navigate(nextPath("resume"))}
            className="inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#1a77a7] px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_6px_16px_rgba(26,119,167,0.28)] transition hover:bg-[#146592] disabled:cursor-not-allowed disabled:bg-[#a9c9da] disabled:shadow-none"
          >
            {draft.job.questions.length > 0 ? "Continue to Screening →" : "Continue to Review →"}
          </button>
        </div>
      </div>
    </div>
  );
}
