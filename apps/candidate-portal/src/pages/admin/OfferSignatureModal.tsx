import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/feedback";

export interface EmployerSignatureDto {
  name: string;
  title: string;
  imageDataUrl?: string | null;
  updatedAt?: string;
}

function fileToWhiteBgJpegDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const maxW = 520;
        const maxH = 160;
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable."));
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.92));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function OfferSignatureModal({
  open,
  initial,
  saving,
  onClose,
  onSave,
}: {
  open: boolean;
  initial: EmployerSignatureDto | null;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: { name: string; title: string; imageDataUrl: string | null }) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [title, setTitle] = useState(initial?.title ?? "Authorized Signatory");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(initial?.imageDataUrl ?? null);
  const [mode, setMode] = useState<"draw" | "upload">("draw");
  const [error, setError] = useState<string | null>(null);
  const [hasStroke, setHasStroke] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? "");
    setTitle(initial?.title ?? "Authorized Signatory");
    setImageDataUrl(initial?.imageDataUrl ?? null);
    setError(null);
    setHasStroke(false);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
  }, [open, initial]);

  const pointOf = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pointOf(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0f1b3d";
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const p = pointOf(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    if (!hasStroke) setHasStroke(true);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (canvasRef.current && hasStroke) {
      setImageDataUrl(canvasRef.current.toDataURL("image/jpeg", 0.92));
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    setHasStroke(false);
    setImageDataUrl(null);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await fileToWhiteBgJpegDataUrl(file);
      setImageDataUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load signature image.");
    }
  };

  const handleSubmit = () => {
    let finalImage = imageDataUrl;
    if (mode === "draw" && hasStroke && canvasRef.current) {
      finalImage = canvasRef.current.toDataURL("image/jpeg", 0.92);
    }
    if (!name.trim() && !finalImage) {
      setError("Enter a signatory name or add a signature.");
      return;
    }
    setError(null);
    onSave({ name: name.trim(), title: title.trim() || "Authorized Signatory", imageDataUrl: finalImage });
  };

  return (
    <Modal open={open} onClose={onClose} title="Authorized e-signature" maxWidth="max-w-lg">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
            Signatory name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Praveen Kumar"
              className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
            Designation
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Head of HR"
              className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
            />
          </label>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-line bg-canvas p-0.5 w-fit">
          <button
            type="button"
            onClick={() => setMode("draw")}
            className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${mode === "draw" ? "bg-white text-brand shadow-xs" : "text-ink-muted"}`}
          >
            Draw signature
          </button>
          <button
            type="button"
            onClick={() => setMode("upload")}
            className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${mode === "upload" ? "bg-white text-brand shadow-xs" : "text-ink-muted"}`}
          >
            Upload image
          </button>
        </div>

        {mode === "draw" ? (
          <div className="space-y-2">
            <canvas
              ref={canvasRef}
              width={480}
              height={140}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full touch-none rounded-xl border border-line bg-white cursor-crosshair"
            />
            <div className="flex justify-end">
              <button type="button" onClick={clearCanvas} className="text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer">
                Clear
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void handleFile(e)} />
            <Button type="button" variant="ghost" size="sm" onClick={() => fileRef.current?.click()}>
              Choose signature image (PNG / JPG)
            </Button>
          </div>
        )}

        {imageDataUrl && (
          <div className="rounded-xl border border-line bg-canvas/50 p-3">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-ink-muted">Preview</p>
            <img src={imageDataUrl} alt="Saved e-signature" className="max-h-16 rounded border border-line bg-white px-2 py-1" />
          </div>
        )}

        {error && <p className="text-xs font-medium text-rose-700">{error}</p>}

        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" size="sm" loading={saving} onClick={handleSubmit}>
            Save e-signature
          </Button>
        </div>
      </div>
    </Modal>
  );
}
