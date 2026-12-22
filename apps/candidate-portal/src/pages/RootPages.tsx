import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";

export function NotFoundPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div
      className="relative isolate flex min-h-screen flex-col items-center justify-center px-6 py-12 text-center text-[#0C1B46]"
      style={{
        fontFamily: "'Outfit', 'Segoe UI', system-ui, sans-serif",
        background: "radial-gradient(70% 55% at 50% 0, rgba(92, 200, 236, 0.14), transparent 70%), #fff",
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            "linear-gradient(to right, rgba(12, 27, 70, 0.07) 1px, transparent 1px) 50% 0 / 48px 48px, linear-gradient(to bottom, rgba(12, 27, 70, 0.07) 1px, transparent 1px) 50% 0 / 48px 48px",
          WebkitMaskImage: "radial-gradient(90% 85% at 50% 0, #000 25%, transparent 80%)",
          maskImage: "radial-gradient(90% 85% at 50% 0, #000 25%, transparent 80%)",
        }}
      />

      <Link to="/" className="mb-10 inline-block">
        <img
          src="/talentra-logo-transparent.png"
          alt="Talentra AI"
          className="h-auto w-[190px]"
        />
      </Link>

      <div className="w-full max-w-[480px] rounded-[28px] border border-[#DDE6F0] bg-white/90 px-8 py-12 shadow-[0_20px_50px_-20px_rgba(12,27,70,0.18)] backdrop-blur-sm">
        <span className="inline-flex items-center rounded-full bg-[#E6F6FC] px-5 py-2 text-[18px] font-semibold tracking-wide text-[#008FC4]">
          404 · ERROR
        </span>

        <h1 className="mt-5 text-[34px] font-semibold leading-tight tracking-[-0.02em] text-[#0C1B46]">
          {t("notFound.title", "Page not found")}
        </h1>

        <p className="mt-3 text-[16px] leading-relaxed text-[#566078]">
          {t("notFound.body", "The page you’re looking for doesn’t exist or may have been moved.")}
        </p>

        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex h-[48px] items-center justify-center rounded-xl border border-[#D5DFEC] bg-white px-6 text-[15px] font-semibold text-[#0C1B46] transition hover:border-[#008FC4] hover:text-[#008FC4]"
          >
            Go back
          </button>
        </div>
      </div>
    </div>
  );
}
