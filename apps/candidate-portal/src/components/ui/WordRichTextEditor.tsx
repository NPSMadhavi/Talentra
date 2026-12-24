import { useEffect, useRef } from "react";

interface WordRichTextEditorProps {
  docKey: string;
  title?: string;
  value: string;
  onChange: (html: string) => void;
}

export function openHtmlInWord(title: string, htmlContent: string) {
  const safeTitle = (title || "Job_Description").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const wordHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${title || "Job Description"}</title>
  <style>
    body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; line-height: 1.5; color: #111827; margin: 1in; }
    h1, h2 { color: #0f172a; margin-top: 14pt; margin-bottom: 6pt; }
    h3 { color: #1e293b; margin-top: 10pt; margin-bottom: 4pt; }
    p { margin: 0 0 8pt; }
    ul, ol { margin: 4pt 0 8pt 18pt; }
  </style>
</head>
<body>
  ${title ? `<h1>${title}</h1>` : ""}
  ${htmlContent || ""}
</body>
</html>`;

  const blob = new Blob(["\ufeff", wordHtml], { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${safeTitle}_JD.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function WordRichTextEditor({ docKey, title, value, onChange }: WordRichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value || "";
    }
    // Re-sync only when opening a different job document
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey]);

  const exec = (cmd: string, arg?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, arg);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  return (
    <div className="rounded-xl border border-line bg-white overflow-hidden focus-within:border-brand focus-within:ring-1 focus-within:ring-brand p-3">
      <div className="flex flex-wrap items-center gap-1.5 pb-3">
        <button
          type="button"
          onClick={() => exec("bold")}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-[#0B1B48] hover:bg-slate-50 cursor-pointer"
          title="Bold"
        >
          B
        </button>
        <button
          type="button"
          onClick={() => exec("italic")}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs italic font-semibold text-[#0B1B48] hover:bg-slate-50 cursor-pointer"
          title="Italic"
        >
          I
        </button>
        <button
          type="button"
          onClick={() => exec("underline")}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs underline font-semibold text-[#0B1B48] hover:bg-slate-50 cursor-pointer"
          title="Underline"
        >
          U
        </button>
        <button
          type="button"
          onClick={() => exec("formatBlock", "H2")}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1B48] hover:bg-slate-50 cursor-pointer"
          title="Heading 2"
        >
          H2
        </button>
        <button
          type="button"
          onClick={() => exec("formatBlock", "H3")}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1B48] hover:bg-slate-50 cursor-pointer"
          title="Heading 3"
        >
          H3
        </button>
        <button
          type="button"
          onClick={() => exec("formatBlock", "P")}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1B48] hover:bg-slate-50 cursor-pointer"
          title="Paragraph"
        >
          P
        </button>
        <button
          type="button"
          onClick={() => exec("insertUnorderedList")}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1B48] hover:bg-slate-50 cursor-pointer"
          title="Bullet List"
        >
          • List
        </button>
        <button
          type="button"
          onClick={() => exec("insertOrderedList")}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1B48] hover:bg-slate-50 cursor-pointer"
          title="Numbered List"
        >
          1. List
        </button>
        <button
          type="button"
          onClick={() => openHtmlInWord(title || "Job Description", editorRef.current?.innerHTML || value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-[#0B1B48] hover:bg-slate-50 cursor-pointer"
          title="Open in Word"
        >
          Open in Word (.doc)
        </button>
      </div>

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={(e) => onChange(e.currentTarget.innerHTML)}
        className="min-h-[180px] max-h-[300px] overflow-y-auto px-3.5 py-2.5 text-sm text-ink leading-relaxed focus:outline-none [&_h2]:text-base [&_h2]:font-bold [&_h2]:mt-2 [&_h2]:mb-1 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:mt-2 [&_h3]:mb-1 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-2"
      />
    </div>
  );
}
