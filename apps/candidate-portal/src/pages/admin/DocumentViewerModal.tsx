import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Check, ChevronLeft, ChevronRight, Download, File, X } from "@/components/ui/icons";
import { fileUrl } from "@/lib/api";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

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

function inlineFileUrl(fileId: string): string {
  const base = fileUrl(fileId);
  return `${base}${base.includes("?") ? "&" : "?"}inline=1`;
}

function PdfThumbnail({
  pdfDoc,
  pageNumber,
  active,
  onSelect,
}: {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  onSelect: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;
    pdfDoc
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled || !canvasRef.current) return;
        const viewport = page.getViewport({ scale: 0.22 });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        renderTask = page.render({ canvasContext: ctx, canvas, viewport });
        return renderTask.promise;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group flex w-full flex-col items-center gap-1.5 rounded-lg border-2 p-1.5 transition cursor-pointer ${
        active
          ? "border-[#e06c3a] bg-[#242b36]"
          : "border-transparent bg-[#1a2029] hover:border-slate-600"
      }`}
    >
      <div className="w-full overflow-hidden rounded bg-white shadow-sm">
        <canvas ref={canvasRef} className="block h-auto w-full" />
      </div>
      <span className={`text-[11px] font-semibold ${active ? "text-[#f29b74]" : "text-slate-400"}`}>
        {pageNumber}
      </span>
    </button>
  );
}

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  zoom,
  rotation,
}: {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  rotation: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;
    pdfDoc
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled || !canvasRef.current) return;
        const baseScale = 1.25;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: baseScale * zoom, rotation });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderTask = page.render({ canvasContext: ctx, canvas, viewport });
        return renderTask.promise;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, zoom, rotation]);

  return (
    <div className="flex min-h-full w-full items-start justify-center p-6">
      <div className="rounded bg-white shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
        <canvas ref={canvasRef} className="block rounded" />
      </div>
    </div>
  );
}

function DocCanvasPane({
  doc,
  zoom,
  rotation,
  pageNumber,
  showSidebar,
  onPageChange,
  onNumPages,
}: {
  doc: ViewableDocument;
  zoom: number;
  rotation: number;
  pageNumber: number;
  showSidebar: boolean;
  onPageChange?: (p: number) => void;
  onNumPages?: (n: number) => void;
}) {
  const url = inlineFileUrl(doc.fileId);
  const pdf = isPdfFile(doc.fileName);
  const image = isImageFile(doc.fileName);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState(false);

  useEffect(() => {
    if (!pdf) {
      setPdfDoc(null);
      setPdfError(false);
      onNumPages?.(1);
      return;
    }
    let cancelled = false;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    setPdfLoading(true);
    setPdfError(false);
    setPdfDoc(null);

    fetch(url, { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((data) => pdfjsLib.getDocument({ data }).promise)
      .then((loaded) => {
        if (cancelled) {
          void (loaded as unknown as { destroy?: () => Promise<void> }).destroy?.();
          return;
        }
        loadedDoc = loaded;
        setPdfDoc(loaded);
        onNumPages?.(loaded.numPages);
      })
      .catch(() => {
        if (!cancelled) {
          setPdfError(true);
          onNumPages?.(1);
        }
      })
      .finally(() => {
        if (!cancelled) setPdfLoading(false);
      });

    return () => {
      cancelled = true;
      if (loadedDoc) void (loadedDoc as unknown as { destroy?: () => Promise<void> }).destroy?.();
    };
  }, [url, pdf]); // eslint-disable-line react-hooks/exhaustive-deps

  if (image) {
    return (
      <div className="flex h-full w-full items-center justify-center overflow-auto bg-[#1b212a] p-6">
        <img
          src={url}
          alt={doc.fileName || doc.title}
          style={{
            transform: `scale(${zoom}) rotate(${rotation}deg)`,
            transformOrigin: "center center",
            transition: "transform 160ms ease",
          }}
          className="max-h-full max-w-full rounded bg-white shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
        />
      </div>
    );
  }

  if (pdf) {
    if (pdfLoading) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#1b212a] text-sm text-slate-300">
          Loading PDF…
        </div>
      );
    }
    if (pdfError || !pdfDoc) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#1b212a] p-6">
          <iframe
            src={`${url}#toolbar=0&navpanes=0`}
            title={doc.fileName || doc.title}
            className="h-full w-full max-w-4xl rounded border-0 bg-white shadow-2xl"
          />
        </div>
      );
    }
    const safePage = Math.max(1, Math.min(pageNumber, pdfDoc.numPages));
    return (
      <div className="flex h-full min-h-0 w-full bg-[#1b212a]">
        {showSidebar && (
          <aside className="flex w-[112px] shrink-0 flex-col gap-2.5 overflow-y-auto border-r border-slate-800 bg-[#11161d] p-2.5">
            {Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1).map((p) => (
              <PdfThumbnail
                key={p}
                pdfDoc={pdfDoc}
                pageNumber={p}
                active={p === safePage}
                onSelect={() => onPageChange?.(p)}
              />
            ))}
          </aside>
        )}
        <div className="min-w-0 flex-1 overflow-auto bg-[#1b212a]">
          <PdfPageCanvas pdfDoc={pdfDoc} pageNumber={safePage} zoom={zoom} rotation={rotation} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-center overflow-auto bg-[#1b212a] p-6">
      <div className="h-full w-full max-w-4xl overflow-hidden rounded bg-white shadow-2xl">
        <iframe src={url} title={doc.fileName || doc.title} className="h-full w-full border-0 bg-white" />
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
  const [showSidebar, setShowSidebar] = useState(true);
  const [pageNumber, setPageNumber] = useState(1);
  const [numPages, setNumPages] = useState(1);

  useEffect(() => {
    if (!open) return;
    setActiveIdx(0);
    setZoom(1);
    setRotation(0);
    setCompare(false);
    setShowSidebar(true);
    setPageNumber(1);
    setNumPages(1);
  }, [open, candidateName]);

  useEffect(() => {
    setPageNumber(1);
  }, [activeIdx]);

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
      {/* Header Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close viewer"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X size={18} />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-900">
              {activeDoc?.fileName || activeDoc?.title || candidateName}
            </h2>
            <p className="text-[11px] text-slate-500">
              Document {activeIdx + 1} of {documents.length}
              {candidateName ? ` · ${candidateName}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeDoc && (
            <>
              {activeDoc.status === "VERIFIED" ? (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                  Approved
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busyTaskId === activeDoc.id}
                  onClick={() => onApprove(activeDoc.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  <Check size={13} /> Approve
                </button>
              )}
              {activeDoc.status !== "REJECTED" && activeDoc.status !== "VERIFIED" && (
                <button
                  type="button"
                  disabled={busyTaskId === activeDoc.id}
                  onClick={() => onReject(activeDoc.id)}
                  className="inline-flex items-center rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60 cursor-pointer"
                >
                  Reject
                </button>
              )}
            </>
          )}

          <div className="mx-1 h-5 w-px bg-slate-200" />

          <button
            type="button"
            disabled={activeIdx <= 0}
            onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
            aria-label="Previous document"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            disabled={activeIdx >= documents.length - 1}
            onClick={() => setActiveIdx((i) => Math.min(documents.length - 1, i + 1))}
            aria-label="Next document"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight size={16} />
          </button>

          {documents.length >= 2 && (
            <button
              type="button"
              onClick={() => setCompare((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${
                compare
                  ? "border-[#e06c3a] bg-[#fdf4ef] text-[#b94d20]"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Compare
            </button>
          )}

          {activeDoc && (
            <a
              href={fileUrl(activeDoc.fileId)}
              download={activeDoc.fileName}
              aria-label="Download document"
              title="Download"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <Download size={15} />
            </a>
          )}
        </div>
      </div>

      {/* Document Switcher Strip */}
      <div className="flex shrink-0 items-center gap-2.5 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2.5 sm:px-5">
        {documents.map((doc, idx) => {
          const isActive = idx === activeIdx;
          const pdf = isPdfFile(doc.fileName);
          return (
            <button
              key={doc.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`relative flex w-[108px] shrink-0 flex-col items-center gap-1.5 rounded-xl border p-2.5 transition cursor-pointer ${
                isActive
                  ? "border-[#e06c3a] bg-[#fdf4ef] shadow-xs"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <span
                className={`flex h-9 w-full items-center justify-center rounded-lg text-[11px] font-bold ${
                  pdf ? "bg-white text-rose-600" : "bg-slate-100 text-slate-500"
                }`}
              >
                {pdf ? "PDF" : <File size={16} />}
              </span>
              <span className="w-full truncate text-center text-[10px] font-medium text-slate-700">
                {doc.fileName || doc.title}
              </span>
              {doc.status === "VERIFIED" && (
                <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <Check size={10} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Viewer Controls Toolbar */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-1.5 sm:px-5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSidebar((v) => !v)}
            title="Toggle thumbnails"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border text-xs transition cursor-pointer ${
              showSidebar
                ? "border-[#f3c6b2] bg-[#fdf4ef] text-[#e06c3a]"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <path d="M9 3v18" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            −
          </button>
          <span className="min-w-[44px] text-center text-xs font-semibold text-slate-700">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setRotation(0);
            }}
            className={`inline-flex h-7 items-center rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
              zoom === 1 && rotation === 0
                ? "bg-[#fdf4ef] text-[#e06c3a]"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Fit
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            title="Rotate 90°"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-sm text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            ↻
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <button
            type="button"
            disabled={pageNumber <= 1}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
          >
            ^
          </button>
          <span className="min-w-[38px] text-center">
            {pageNumber} / {numPages}
          </span>
          <button
            type="button"
            disabled={pageNumber >= numPages}
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            aria-label="Next page"
            className="inline-flex h-6 w-6 items-center justify-center rounded rotate-180 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
          >
            ^
          </button>
        </div>
      </div>

      {/* Main Dark Canvas */}
      <div className="min-h-0 flex-1 overflow-hidden bg-[#1b212a]">
        {activeDoc ? (
          compare && compareDoc ? (
            <div className="grid h-full w-full grid-cols-2 divide-x divide-slate-800">
              <div className="flex min-h-0 flex-col">
                <div className="border-b border-slate-800 bg-[#11161d] px-3 py-1.5 text-[11px] font-semibold text-slate-300 truncate">
                  {activeDoc.fileName || activeDoc.title}
                </div>
                <div className="min-h-0 flex-1">
                  <DocCanvasPane
                    doc={activeDoc}
                    zoom={zoom}
                    rotation={rotation}
                    pageNumber={pageNumber}
                    showSidebar={false}
                    onPageChange={setPageNumber}
                    onNumPages={setNumPages}
                  />
                </div>
              </div>
              <div className="flex min-h-0 flex-col">
                <div className="border-b border-slate-800 bg-[#11161d] px-3 py-1.5 text-[11px] font-semibold text-slate-300 truncate">
                  {compareDoc.fileName || compareDoc.title}
                </div>
                <div className="min-h-0 flex-1">
                  <DocCanvasPane
                    doc={compareDoc}
                    zoom={zoom}
                    rotation={rotation}
                    pageNumber={1}
                    showSidebar={false}
                  />
                </div>
              </div>
            </div>
          ) : (
            <DocCanvasPane
              doc={activeDoc}
              zoom={zoom}
              rotation={rotation}
              pageNumber={pageNumber}
              showSidebar={showSidebar}
              onPageChange={setPageNumber}
              onNumPages={setNumPages}
            />
          )
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            No documents available.
          </div>
        )}
      </div>

      {/* Bottom Keyboard Shortcuts Hint Bar */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 bg-white px-4 py-1.5 text-[11px] text-slate-500 sm:px-5">
        <span><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">←</kbd> <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">→</kbd> switch document</span>
        <span><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">+</kbd> <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">−</kbd> zoom</span>
        <span><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">0</kbd> fit</span>
        <span><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">R</kbd> rotate</span>
        <span><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">C</kbd> compare</span>
        <span><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">Esc</kbd> close</span>
      </div>
    </div>,
    document.body,
  );
}
