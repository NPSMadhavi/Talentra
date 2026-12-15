import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

interface ResumeAnalysisPanelProps {
  tenantSlug: string;
  applicationId: string;
}

export function ResumeAnalysisPanel({ tenantSlug, applicationId }: ResumeAnalysisPanelProps) {
  const [loading, setLoading] = useState(true);
  const [reparsing, setReparsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  const loadAnalysis = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<any>(`/t/${tenantSlug}/admin/applications/${applicationId}/resume-analysis`);
      setData(res);
    } catch (err: any) {
      setError(err?.message || "Failed to load resume analysis.");
    } finally {
      setLoading(false);
    }
  }, [tenantSlug, applicationId]);

  useEffect(() => {
    void loadAnalysis();
  }, [loadAnalysis]);

  async function handleReparse() {
    setReparsing(true);
    setError(null);
    try {
      await api(`/t/${tenantSlug}/admin/applications/${applicationId}/reparse-resume`, {
        method: "POST",
        json: {},
      });
      await loadAnalysis();
    } catch (err: any) {
      setError(err?.message || "Re-parse failed.");
    } finally {
      setReparsing(false);
    }
  }

  if (loading) {
    return <div className="p-6 text-xs text-ink-muted">Loading structured resume & AI screening analysis...</div>;
  }

  const structured = data?.structuredResume;
  const meta = data?.extractionMeta;
  const analysis = data?.resumeAnalysis;
  const candidate = data?.candidate;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800">
            Status: {data?.resumeReadStatus || "NONE"}
          </span>
          {meta?.extractionMethod && (
            <span className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink-2">
              Method: {meta.extractionMethod} • {meta.pageCount || 1} page(s) • {Math.round((meta.extractionConfidence || 0) * 100)}% conf
            </span>
          )}
        </div>

        <Button
          variant="primary"
          onClick={() => void handleReparse()}
          disabled={reparsing}
          className="text-xs font-bold"
        >
          {reparsing ? "Re-parsing & Scoring..." : "Re-parse & Re-score"}
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">{error}</div>
      )}

      {/* AI Screening Breakdown */}
      {analysis && (
        <Card className="p-4 sm:p-5 border-line space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-ink">AI Resume Screening (Talentra Score)</h3>
              <p className="text-xs text-ink-muted">
                Cutoff: {analysis.resumeCutoffThreshold}/100 • Model: {analysis.evaluatedModel}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold border ${
                  analysis.passedResumeCutoff
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {analysis.resumeScore}/100 • {analysis.recommendation}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              { label: "Skills Match", val: analysis.skillMatchScore },
              { label: "Experience Fit", val: analysis.experienceFitScore },
              { label: "Impact & Domain", val: analysis.impactRelevanceScore },
              { label: "Education & Location", val: analysis.educationLocationScore },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-line-soft bg-canvas p-2.5">
                <div className="text-[11px] text-ink-muted">{item.label}</div>
                <div className="text-sm font-bold text-ink mt-0.5">{item.val ?? 0}%</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="font-bold text-emerald-700 mb-1.5">Matched Skills</div>
              <div className="flex flex-wrap gap-1.5">
                {(analysis.matchedSkills || []).length > 0 ? (
                  analysis.matchedSkills.map((s: string) => (
                    <span key={s} className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                      {s}
                    </span>
                  ))
                ) : (
                  <span className="text-ink-muted">None identified</span>
                )}
              </div>
            </div>

            <div>
              <div className="font-bold text-rose-700 mb-1.5">Missing Must-Have Skills</div>
              <div className="flex flex-wrap gap-1.5">
                {(analysis.missingMustHaveSkills || []).length > 0 ? (
                  analysis.missingMustHaveSkills.map((s: string) => (
                    <span key={s} className="rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-medium text-rose-800">
                      {s}
                    </span>
                  ))
                ) : (
                  <span className="text-ink-muted">No critical gaps detected</span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="font-bold text-ink mb-1">Key Strengths</div>
              <ul className="list-disc pl-4 space-y-1 text-ink-2">
                {(analysis.strengths || []).map((st: string, i: number) => (
                  <li key={i}>{st}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-bold text-ink mb-1">Concerns / Gaps</div>
              <ul className="list-disc pl-4 space-y-1 text-ink-2">
                {(analysis.concernsOrGaps || []).length > 0 ? (
                  analysis.concernsOrGaps.map((g: string, i: number) => <li key={i}>{g}</li>)
                ) : (
                  <li className="list-none text-ink-muted">No major concerns flagged.</li>
                )}
              </ul>
            </div>
          </div>
        </Card>
      )}

      {/* Structured Resume Details */}
      {structured ? (
        <div className="space-y-4">
          <Card className="p-4 border-line text-xs space-y-2">
            <h4 className="text-sm font-bold text-ink">Extracted Identity & Links</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-ink-2">
              <div><strong>Name:</strong> {structured.fullName || candidate?.displayName || "—"}</div>
              <div><strong>Email:</strong> {structured.email || candidate?.email || "—"}</div>
              <div><strong>Phone:</strong> {structured.phone || candidate?.phone || "—"}</div>
              <div><strong>Location:</strong> {structured.location || candidate?.city || "—"}</div>
              <div><strong>Current Role:</strong> {structured.currentTitle || "—"} {structured.currentCompany ? `@ ${structured.currentCompany}` : ""}</div>
              <div><strong>Total Experience:</strong> {structured.totalExperienceYears ?? 0} years</div>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              {structured.linkedinUrl && (
                <a href={structured.linkedinUrl} target="_blank" rel="noreferrer" className="text-[#008EC4] underline">
                  LinkedIn
                </a>
              )}
              {structured.githubUrl && (
                <a href={structured.githubUrl} target="_blank" rel="noreferrer" className="text-[#008EC4] underline">
                  GitHub
                </a>
              )}
              {structured.portfolioUrl && (
                <a href={structured.portfolioUrl} target="_blank" rel="noreferrer" className="text-[#008EC4] underline">
                  Portfolio
                </a>
              )}
            </div>
          </Card>

          {(structured.experiences || []).length > 0 && (
            <Card className="p-4 border-line text-xs space-y-3">
              <h4 className="text-sm font-bold text-ink">Work Experience ({structured.experiences.length})</h4>
              <div className="space-y-3">
                {structured.experiences.map((exp: any, i: number) => (
                  <div key={i} className="border-l-2 border-[#008EC4] pl-3 space-y-1">
                    <div className="font-bold text-ink">
                      {exp.title} — {exp.company}
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      {exp.startDate || "?"} – {exp.isCurrent ? "Present" : exp.endDate || "?"}
                      {exp.location ? ` • ${exp.location}` : ""}
                    </div>
                    {(exp.achievements || exp.responsibilities || []).slice(0, 3).map((b: string, idx: number) => (
                      <div key={idx} className="text-ink-2">• {b}</div>
                    ))}
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-4 border-line text-xs space-y-2">
            <h4 className="text-sm font-bold text-ink">Normalized Skills & Education</h4>
            <div className="flex flex-wrap gap-1.5">
              {(structured.skills || []).map((s: string) => (
                <span key={s} className="rounded-md border border-line bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink">
                  {s}
                </span>
              ))}
            </div>
            {(structured.education || []).length > 0 && (
              <div className="pt-2 space-y-1">
                {structured.education.map((ed: any, i: number) => (
                  <div key={i} className="text-ink-2">
                    <strong>{ed.degree}</strong> {ed.fieldOfStudy ? `in ${ed.fieldOfStudy}` : ""} — {ed.institution} {ed.endYear ? `(${ed.endYear})` : ""}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : (
        <Card className="p-4 border-line text-xs text-ink-muted">
          Structured resume details not yet extracted. Click <strong>Re-parse &amp; Re-score</strong> above to run full AI extraction.
        </Card>
      )}
    </div>
  );
}
