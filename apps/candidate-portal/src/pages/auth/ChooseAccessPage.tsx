import { Link } from "react-router-dom";
import "./ChooseAccessPage.css";

export function ChooseAccessPage() {
  return (
    <div className="choose-access-page">
      <header className="choose-access-header">
        <img
          className="choose-access-logo"
          src="/talentra-logo-transparent.png"
          alt="Talentra AI"
        />
        <h1 className="choose-access-title">Choose your access</h1>
      </header>

      <main className="choose-access-main">
        <Link
          className="ca-door admin"
          to="/admin"
          aria-label="Get started as admin"
        >
          <span className="ca-badge" aria-hidden="true">
            <svg
              viewBox="0 0 64 64"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="25" cy="20" r="10" />
              <path d="M7 53c0-10 8-17 18-17 3 0 5.8.6 8 1.8" />
              <path
                fill="var(--tint)"
                d="M47 31l12 4.5v8.5c0 8-5 13-12 15.5-7-2.5-12-7.5-12-15.5v-8.5z"
              />
              <path d="M41.5 44.5l4 4 7.5-8" />
            </svg>
          </span>
          <div>
            <h2>Admin</h2>
            <p className="ca-desc">
              Screen applicants, run interviews and send offers.
            </p>
          </div>
          <span className="ca-go">
            Get started
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 12h16m-6-6 6 6-6 6" />
            </svg>
          </span>
        </Link>

        <Link
          className="ca-door candidate"
          to="/signin"
          aria-label="Get started as candidate"
        >
          <span className="ca-badge" aria-hidden="true">
            <svg
              viewBox="0 0 64 64"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="24" cy="20" r="10" />
              <path d="M7 53c0-10 7.6-17 17-17 3.4 0 6.5.9 9 2.6" />
              <rect
                x="36"
                y="31"
                width="22"
                height="27"
                rx="4"
                fill="var(--tint)"
              />
              <path d="M42 40h10M42 46h10M42 52h5" />
            </svg>
          </span>
          <div>
            <h2>Candidate</h2>
            <p className="ca-desc">
              Follow your application, take assessments and book interviews.
            </p>
          </div>
          <span className="ca-go">
            Get started
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 12h16m-6-6 6 6-6 6" />
            </svg>
          </span>
        </Link>
      </main>
    </div>
  );
}
