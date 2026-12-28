import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronLeft, ChevronRight, Download, File, X } from "@/components/ui/icons";
import { fileUrl } from "@/lib/api";

export interface ViewableDocument {
  id: string;
  title: string;
  fileId: string;
  fileName: string;
  required: boolean;
  status: "PENDING" | "SUBMITTED" | "VERIFIED" | "REJECTED";
  reviewerNote?: string | null;
}

function isPdfFile(name: string): boolean {
  return /\.pdf$/i.test(name || "");
}

function isImageFile(name: string): boolean {
  return /\.(png|jpe?g|webp|gif|bmp)$/i.test(name || "");
}

function DocCanvasPane({
  doc,
  zoom,
  rotation,
}: {
  doc: ViewableDocument;
  zoom: number;
  rotation: number;
}) {
  const baseUrl = fileUrl(doc.fileId);
  const url = `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}inline=1`;
  const pdf = isPdfFile(doc.fileName);
  const image = isImageFile(doc.fileName);

  if (image) {
    return (
      <div className="flex h-full w-full items-center justify-center overflow-auto p-6">
        <img
          src={url}
          alt={doc.fileName || doc.title}
          style={{
            transform: `scale(${zoom}) rotate(${rotation}deg)`,
            transformOrigin: "center center",
            transition: "transform 160ms ease",
          }}
          className="max-h-full max-w-full rounded bg-white shadow-2xl"
        />
      </div>
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-center overflow-auto p-4 sm:p-6">
      <div
        style={{
          width: `${Math.max(40, Math.round(92 * zoom))}%`,
          height: zoom > 1 ? `${Math.round(100 * zoom)}%` : "100%",
          transform: rotation ? `rotate(${rotation}deg)` : undefined,
          transformOrigin: "center center",
          transition: "transform 160ms ease, width 160ms ease",
        }}
        className="min-h-[420px] max-w-full overflow-hidden rounded bg-white shadow-2xl"
      >
        <iframe
          src={pdf ? `${url}#toolbar=0&navpanes=0` : url}
          title={doc.fileName || doc.title}
          className="h-full w-full border-0 bg-white"
        />
      </div>
    </div>
  );
}

export function DocumentViewerModal({
  open,
  candidateName,
  documents,
  busyTaskId,
  onClose,
  onApprove,
  onReject,
}: {
  open: boolean;
  candidateName: string;
  documents: ViewableDocument[];
  busyTaskId: string | null;
  onClose: () => void;
  onApprove: (taskId: string) => void;
  onReject: (taskId: string) => void;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [compare, setCompare] = useState(false);

  useEffect(() => {
    if (!open) return;
    setActiveIdx(0);
    setZoom(1);
    setRotation(0);
    setCompare(false);
  }, [open, candidateName]);

  useEffect(() => {
    if (activeIdx >= documents.length && documents.length > 0) {
      setActiveIdx(documents.length - 1);
    }
  }, [activeIdx, documents.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setActiveIdx((i) => Math.min(documents.length - 1, i + 1));
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))));
      } else if (e.key === "-") {
        e.preventDefault();
        setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))));
      } else if (e.key === "0") {
        e.preventDefault();
        setZoom(1);
        setRotation(0);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        setRotation((r) => (r + 90) % 360);
      } else if ((e.key === "c" || e.key === "C") && documents.length >= 2) {
        e.preventDefault();
        setCompare((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, documents.length, onClose]);

  if (!open) return null;

  const activeDoc = documents[activeIdx] ?? null;
  const compareDoc =
    compare && documents.length >= 2
      ? documents[(activeIdx + 1) % documents.length] ?? null
      : null;

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex flex-col bg-white text-ink">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close document viewer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-ink-muted hover:border-slate-200 hover:bg-slate-100 hover:text-ink cursor-pointer"
          >
            <X size={18} />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-ink">
              {activeDoc ? activeDoc.fileName || activeDoc.title : candidateName}
            </h2>
            <p className="text-[11px] text-ink-muted">
              {candidateName}
              {documents.length > 0 ? ` · Document ${activeIdx + 1} of ${documents.length}` : ""}
              {activeDoc ? ` · ${activeDoc.title}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeDoc && (
            <>
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  activeDoc.status === "VERIFIED"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : activeDoc.status === "REJECTED"
                      ? "bg-rose-50 text-rose-700 border border-rose-200"
                      : "bg-blue-50 text-blue-700 border border-blue-200"
                }`}
              >
                {activeDoc.status === "VERIFIED" ? "Approved" : activeDoc.status}
              </span>
              {activeDoc.status !== "VERIFIED" && (
                <button
                  type="button"
                  disabled={busyTaskId === activeDoc.id}
                  onClick={() => onApprove(activeDoc.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F4D] hover:bg-[#163475] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                >
                  <Check size={13} />
                  Approve
                </button>
              )}
              {activeDoc.status !== "VERIFIED" && activeDoc.status !== "REJECTED" && (
                <button
                  type="button"
                  disabled={busyTaskId === activeDoc.id}
                  onClick={() => onReject(activeDoc.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 cursor-pointer disabled:opacity-60"
                >
                  <X size={13} />
                  Reject
                </button>
              )}
            </>
          )}

          <div className="flex items-center gap-0.5 border-l border-slate-200 pl-2">
            <button
              type="button"
              disabled={activeIdx <= 0}
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
              aria-label="Previous document"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-slate-100 hover:text-ink disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              disabled={activeIdx >= documents.length - 1}
              onClick={() => setActiveIdx((i) => Math.min(documents.length - 1, i + 1))}
              aria-label="Next document"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-slate-100 hover:text-ink disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {documents.length >= 2 && (
            <button
              type="button"
              onClick={() => setCompare((v) => !v)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                compare
                  ? "border-brand bg-brand/10 text-brand"
                  : "border-slate-200 bg-white text-ink hover:bg-slate-50"
              }`}
            >
              Compare
            </button>
          )}

          {activeDoc && (
            <a
              href={fileUrl(activeDoc.fileId)}
              download={activeDoc.fileName || undefined}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-ink-muted hover:bg-slate-50 hover:text-ink"
              title="Download"
              aria-label="Download document"
            >
              <Download size={15} />
            </a>
          )}
        </div>
      </div>

      {documents.length > 0 && (
        <div className="flex shrink-0 items-center gap-2.5 overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 sm:px-5">
          {documents.map((doc, idx) => {
            const isActive = idx === activeIdx;
            const pdf = isPdfFile(doc.fileName);
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`group flex w-[108px] shrink-0 flex-col items-center gap-1 rounded-xl border p-2 transition cursor-pointer ${
                  isActive
                    ? "border-brand bg-white shadow-xs ring-2 ring-brand/15"
                    : "border-slate-200 bg-white/80 hover:border-brand/50"
                }`}
              >
                <div className="relative flex h-11 w-full items-center justify-center rounded-lg bg-slate-100">
                  {pdf ? (
                    <span className="text-[11px] font-extrabold tracking-wide text-rose-600">PDF</span>
                  ) : (
                    <File size={18} className="text-slate-500" />
                  )}
                  {doc.status === "VERIFIED" && (
                    <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <Check size={10} />
                    </span>
                  )}
                </div>
                <span className="w-full truncate text-center text-[10px] font-medium text-ink">
                  {doc.fileName || doc.title}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 sm:px-5">
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 font-bold text-ink hover:bg-slate-100 cursor-pointer"
            aria-label="Zoom out"
          >
            −
          </button>
          <span className="w-11 text-center font-semibold text-ink">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 font-bold text-ink hover:bg-slate-100 cursor-pointer"
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setRotation(0);
            }}
            className="rounded-md border border-brand/30 bg-brand/5 px-2.5 py-1 text-xs font-semibold text-brand hover:bg-brand/10 cursor-pointer"
          >
            Fit
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-ink hover:bg-slate-100 cursor-pointer"
            title="Rotate 90°"
          >
            ↻ {rotation}°
          </button>
        </div>

        <span className="text-xs font-semibold text-ink-muted">
          {documents.length > 0 ? `${activeIdx + 1} / ${documents.length}` : "0 / 0"}
        </span>
      </div>

      <div className="flex flex-1 min-h-0 bg-[#1B1F24]">
        {activeDoc ? (
          compareDoc ? (
            <div className="grid h-full w-full grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-700">
              <div className="min-h-0 h-full overflow-hidden">
                <DocCanvasPane doc={activeDoc} zoom={zoom} rotation={rotation} />
              </div>
              <div className="min-h-0 h-full overflow-hidden">
                <DocCanvasPane doc={compareDoc} zoom={zoom} rotation={rotation} />
              </div>
            </div>
          ) : (
            <DocCanvasPane doc={activeDoc} zoom={zoom} rotation={rotation} />
          )
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm text-slate-300">
            No submitted documents to preview.
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 bg-white px-4 py-2 text-[11px] text-ink-muted sm:px-5">
        <span><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-ink">← →</kbd> switch document</span>
        <span><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-ink">+ −</kbd> zoom</span>
        <span><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-ink">0</kbd> fit</span>
        <span><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-ink">R</kbd> rotate</span>
        {documents.length >= 2 && (
          <span><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-ink">C</kbd> compare</span>
        )}
        <span><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-ink">Esc</kbd> close</span>
      </div>
    </div>,
    document.body,
  );
}
