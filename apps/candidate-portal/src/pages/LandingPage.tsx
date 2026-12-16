import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { TalentraLogo } from "@/components/layout/BrandMark";
import "./LandingPage.css";

const IMG_TEAM =
  "https://images.unsplash.com/photo-1590650516494-0c8e4a4dd67e?auto=format&fit=crop&crop=faces&q=78&w=1300";
const IMG_OFFICE =
  "https://images.unsplash.com/photo-1758691737246-95bf8f09a997?auto=format&fit=crop&crop=faces&q=78&w=1300";
const IMG_COLLAB =
  "https://images.unsplash.com/photo-1542744095-fcf48d80b0fd?auto=format&fit=crop&crop=faces&q=78&w=1300";

const FEATURES = [
  {
    title: "Job Management",
    desc: "Create, publish, and manage job openings while keeping recruitment activities organized.",
    img: IMG_TEAM,
  },
  {
    title: "Candidate Management",
    desc: "Manage candidate profiles, resumes, applications, and hiring progress from one centralized platform.",
    img: IMG_OFFICE,
  },
  {
    title: "AI-Powered Screening",
    desc: "Simplify candidate screening and identify relevant talent through intelligent evaluation workflows.",
    img: IMG_COLLAB,
  },
  {
    title: "Online Assessments",
    desc: "Create and manage assessments to evaluate candidate skills, knowledge, and capabilities.",
    img: IMG_TEAM,
  },
  {
    title: "Interview Management",
    desc: "Schedule interviews, manage interview slots, and coordinate seamlessly with candidates and interviewers.",
    img: IMG_OFFICE,
  },
  {
    title: "Candidate Onboarding",
    desc: "Simplify onboarding with structured workflows and an organized candidate experience.",
    img: IMG_COLLAB,
  },
  {
    title: "Recruitment Analytics",
    desc: "Track hiring activities, monitor recruitment progress, and gain meaningful insights.",
    img: IMG_TEAM,
  },
];

const ROADMAP = [
  {
    step: 1,
    title: "Create an Account",
    desc: "Get started with Talentra AI and access your personalized recruitment workspace.",
    img: "https://images.unsplash.com/photo-1758691737246-95bf8f09a997?auto=format&fit=crop&crop=faces&q=78&w=500",
    icon: "M8 11a4 4 0 1 0 8 0a4 4 0 1 0-8 0M5 21c1-7 13-7 14 0",
  },
  {
    step: 2,
    title: "Post & Discover Jobs",
    desc: "Publish job opportunities and connect with candidates who match your requirements.",
    img: "https://images.unsplash.com/photo-1590650516494-0c8e4a4dd67e?auto=format&fit=crop&crop=faces&q=78&w=500",
    icon: "M3 8h18v12H3zM9 8V4h6v4",
  },
  {
    step: 3,
    title: "Screen & Assess",
    desc: "Evaluate candidate profiles, conduct screening tests, and assess relevant skills.",
    img: "https://images.unsplash.com/photo-1542744095-fcf48d80b0fd?auto=format&fit=crop&crop=faces&q=78&w=500",
    icon: "M5 3h14v18H5zM8 10l2 2 5-5M8 17h8",
  },
  {
    step: 4,
    title: "Interview & Evaluate",
    desc: "Schedule interviews, coordinate interview slots, and manage candidate evaluations.",
    img: "https://images.unsplash.com/photo-1758691737246-95bf8f09a997?auto=format&fit=crop&crop=faces&q=78&w=500",
    icon: "M4 5h16v15H4zM4 10h16M8 3v4M16 3v4",
  },
  {
    step: 5,
    title: "Select & Onboard",
    desc: "Identify the right candidates and streamline the onboarding process.",
    img: "https://images.unsplash.com/photo-1590650516494-0c8e4a4dd67e?auto=format&fit=crop&crop=faces&q=78&w=500",
    icon: "M5 21V4h13l-3 4 3 4H5",
  },
];

const WHY_ITEMS = [
  {
    title: "Intelligent Recruitment",
    desc: "Leverage AI-powered capabilities to support smarter hiring workflows.",
    delay: "0s",
    icon: "M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z",
  },
  {
    title: "Centralized Management",
    desc: "Manage recruitment activities from one unified platform.",
    delay: "0.12s",
    icon: "M3 8h18v12H3zM9 8V4h6v4",
  },
  {
    title: "Seamless Experience",
    desc: "Enjoy simple and intuitive workflows for recruiters and candidates.",
    delay: "0.24s",
    icon: "M8 11a4 4 0 1 0 8 0a4 4 0 1 0-8 0M5 21c1-7 13-7 14 0",
  },
  {
    title: "Efficient Evaluation",
    desc: "Streamline screening, assessments, and interview processes.",
    delay: "0s",
    icon: "M5 3h14v18H5zM8 10l2 2 5-5M8 17h8",
  },
  {
    title: "Better Visibility",
    desc: "Track candidate progress throughout the hiring journey.",
    delay: "0.12s",
    icon: "M4 20V11M10 20V4M16 20v-7M2 21h20",
  },
  {
    title: "Simplified Onboarding",
    desc: "Make the transition from selection to onboarding smoother.",
    delay: "0.24s",
    icon: "M5 21V4h13l-3 4 3 4H5",
  },
];

const FAQS = [
  {
    q: "What is Talentra AI?",
    a: "Talentra AI is an AI-powered recruitment platform designed to simplify hiring and candidate management.",
  },
  {
    q: "Who can use Talentra AI?",
    a: "The platform is designed for recruiters, hiring teams, and candidates.",
  },
  {
    q: "Can recruiters manage the entire hiring process?",
    a: "Yes. Recruiters can manage job postings, candidate applications, assessments, interviews, and onboarding through the platform.",
  },
  {
    q: "Can candidates track their applications?",
    a: "Candidates can access their application journey and stay informed about their recruitment progress.",
  },
  {
    q: "Does Talentra AI support online assessments?",
    a: "Yes. The platform provides assessment capabilities to evaluate candidates during the recruitment process.",
  },
];

export function LandingPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const roadRef = useRef<HTMLOListElement>(null);
  const ftRef = useRef<HTMLDivElement>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolledDown, setScrolledDown] = useState(false);

  const [activeFeature, setActiveFeature] = useState(0);
  const [displayedImg, setDisplayedImg] = useState(FEATURES[0]!.img);
  const [imgFading, setImgFading] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [ftVisible, setFtVisible] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [hitSteps, setHitSteps] = useState<boolean[]>([false, false, false, false, false]);
  const [roadProgress, setRoadProgress] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const swapTimerRef = useRef<number | null>(null);
  const autoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    document.title = "Talentra AI – Smarter Hiring";
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onMq = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onMq);
    return () => mq.removeEventListener("change", onMq);
  }, []);

  // Scroll progress bar, sticky header shadow, and roadmap progress
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
      }
      setScrolledDown(window.scrollY > 20);

      const roadEl = roadRef.current;
      if (roadEl) {
        const r = roadEl.getBoundingClientRect();
        const p = reducedMotion ? 1 : Math.max(0, Math.min(1, (window.innerHeight * 0.6 - r.top) / r.height));
        setRoadProgress(p * 100);
        const items = roadEl.querySelectorAll("li");
        const nextHits: boolean[] = [];
        items.forEach((li) => {
          nextHits.push(reducedMotion || li.getBoundingClientRect().top + li.offsetHeight / 2 < window.innerHeight * 0.65);
        });
        setHitSteps(nextHits);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [reducedMotion]);

  // Reveal animations via IntersectionObserver
  useEffect(() => {
    const root = rootRef.current;
    if (!root || reducedMotion || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("tl-see");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 },
    );
    root.querySelectorAll(".tl-rv").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [reducedMotion]);

  // Feature section visibility observer for auto-play
  useEffect(() => {
    const el = ftRef.current;
    if (!el || reducedMotion || !("IntersectionObserver" in window)) return;
    const o = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          o.disconnect();
          setFtVisible(true);
          setAutoPlay(true);
        }
      },
      { threshold: 0.3 },
    );
    o.observe(el);
    return () => o.disconnect();
  }, [reducedMotion]);

  // Auto-advance feature tabs every 5s when visible
  useEffect(() => {
    if (!ftVisible || !autoPlay || reducedMotion) return;
    autoTimerRef.current = window.setTimeout(() => {
      pickFeature((activeFeature + 1) % FEATURES.length, true);
    }, 5000);
    return () => {
      if (autoTimerRef.current) window.clearTimeout(autoTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFeature, ftVisible, autoPlay, reducedMotion]);

  useEffect(() => {
    return () => {
      if (swapTimerRef.current) window.clearTimeout(swapTimerRef.current);
      if (autoTimerRef.current) window.clearTimeout(autoTimerRef.current);
    };
  }, []);

  function pickFeature(idx: number, fromAuto = false) {
    if (!fromAuto) {
      setAutoPlay(false);
    }
    setActiveFeature(idx);
    const nextImg = FEATURES[idx]?.img ?? FEATURES[0]!.img;
    if (swapTimerRef.current) window.clearTimeout(swapTimerRef.current);
    setImgFading(true);
    swapTimerRef.current = window.setTimeout(() => {
      setDisplayedImg(nextImg);
      setImgFading(false);
    }, 280);
  }

  return (
    <div ref={rootRef} className={`talentra-landing${reducedMotion ? " tl-no-motion" : ""}`}>
      <div ref={barRef} className="tl-bar" />

      <header className={`${scrolledDown ? "tl-down " : ""}${menuOpen ? "tl-open" : ""}`}>
        <nav className="tl-w">
          <a href="#home" onClick={() => setMenuOpen(false)} aria-label="Talentra AI Home">
            <TalentraLogo height={28} />
          </a>
          <div className="tl-row tl-acts">
            <Link className="tl-btn" to="/admin">Sign In</Link>
            <Link className="tl-btn tl-pri" to="/admin">Get Started</Link>
          </div>
          <button type="button" className="tl-tog" onClick={() => setMenuOpen((o) => !o)}>
            {menuOpen ? "Close" : "Menu"}
          </button>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <div className="tl-hr" id="home">
          <div className="tl-w tl-hrg">
            <div className="tl-hl">
              <p className="tl-tag">AI-POWERED RECRUITMENT PLATFORM</p>
              <h1>Smarter Hiring. Stronger Teams. Better Futures.</h1>
              <p style={{ marginBottom: 28 }}>
                Transform your recruitment process with Talentra AI. Discover the right talent, simplify hiring
                workflows, and manage every stage of recruitment through one intelligent platform.
              </p>
              <div className="tl-row">
                <Link className="tl-btn tl-pri" to="/admin">Get Started</Link>
                <a className="tl-btn" href="#features">Explore Features</a>
              </div>
            </div>

            <div className="tl-wall" aria-hidden="true">
              <div>
                <div>
                  <img src="https://images.unsplash.com/photo-1758691737246-95bf8f09a997?auto=format&fit=crop&crop=faces&q=78&w=500&h=620" alt="" />
                  <div className="tl-job">
                    <i>
                      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="m9 12 2 2 4-4" /></svg>
                    </i>
                    <strong>QA Analyst</strong>
                  </div>
                  <img src="https://images.unsplash.com/photo-1590650516494-0c8e4a4dd67e?auto=format&fit=crop&crop=faces&q=78&w=500&h=620" alt="" />
                </div>
              </div>
              <div>
                <div>
                  <div className="tl-job">
                    <i>
                      <svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
                    </i>
                    <strong>HR Partner</strong>
                  </div>
                  <img src="https://images.unsplash.com/photo-1590650516494-0c8e4a4dd67e?auto=format&fit=crop&crop=faces&q=78&w=500&h=620" alt="" />
                  <div className="tl-job">
                    <i>
                      <svg viewBox="0 0 24 24"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
                    </i>
                    <strong>Product Designer</strong>
                  </div>
                  <img src="https://images.unsplash.com/photo-1542744095-fcf48d80b0fd?auto=format&fit=crop&crop=faces&q=78&w=500&h=620" alt="" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* About */}
        <section id="about">
          <div className="tl-w tl-mid tl-rv">
            <p className="tl-tag">REDEFINING RECRUITMENT</p>
            <h2>Bringing Talent and Opportunities Together</h2>
            <p>
              Talentra AI is designed to make recruitment simpler, faster, and more efficient. From candidate
              discovery to final selection, our platform streamlines the hiring journey with intelligent tools and
              seamless workflows.
            </p>
          </div>
          <div className="tl-w tl-show tl-rv" aria-hidden="true">
            <div className="tl-win">
              <strong>Screening</strong>
              <div className="tl-rw"><i /><span>Skills match</span><em>Strong</em></div>
              <div className="tl-rw"><i /><span>Experience</span><em>Relevant</em></div>
              <div className="tl-rw"><i /><span>Assessment</span><em>Completed</em></div>
            </div>
            <div className="tl-win">
              <strong>Hiring progress</strong>
              <div className="tl-rw"><i /><span>Applied</span><em>✓</em></div>
              <div className="tl-rw"><i /><span>Screened</span><em>✓</em></div>
              <div className="tl-rw"><i /><span>Interview</span><em>Next</em></div>
              <div className="tl-rw"><i /><span>Onboarding</span><em>Later</em></div>
            </div>
          </div>
        </section>

        {/* Interactive Features */}
        <section id="features" className="tl-soft">
          <div className="tl-w">
            <div ref={ftRef} className={`tl-ft${autoPlay ? " tl-auto" : ""}`}>
              <div>
                <p className="tl-tag">OUR FEATURES</p>
                <h2>Everything You Need for Smarter Recruitment</h2>
                {FEATURES.map((f, idx) => {
                  const isOn = idx === activeFeature;
                  return (
                    <div key={f.title} className={`tl-tab${isOn ? " tl-on" : ""}`}>
                      <button
                        type="button"
                        aria-expanded={isOn}
                        onClick={() => pickFeature(idx, false)}
                      >
                        {f.title}
                      </button>
                      <div className="tl-fold">
                        <p>{f.desc}</p>
                      </div>
                      <i />
                    </div>
                  );
                })}
              </div>
              <div className="tl-view">
                <img
                  src={displayedImg}
                  alt={FEATURES[activeFeature]?.title || "Hiring team at work"}
                  className={imgFading ? "tl-out" : ""}
                />
              </div>
            </div>
          </div>
        </section>

        {/* How It Works Roadmap */}
        <section id="how">
          <div className="tl-w">
            <div className="tl-mid">
              <p className="tl-tag">SIMPLE. SMART. SEAMLESS.</p>
              <h2>Your Entire Hiring Journey in One Place</h2>
            </div>
            <ol
              ref={roadRef}
              className="tl-road"
              style={{ ["--p" as string]: `${roadProgress}%` }}
            >
              <svg className="tl-base" viewBox="0 0 100 1000" preserveAspectRatio="none" aria-hidden="true">
                <path d="M50 0V100C8 170 8 230 50 300C92 370 92 430 50 500C8 570 8 630 50 700C92 770 92 830 50 900V1000" />
              </svg>
              <svg className="tl-lit" viewBox="0 0 100 1000" preserveAspectRatio="none" aria-hidden="true">
                <path d="M50 0V100C8 170 8 230 50 300C92 370 92 430 50 500C8 570 8 630 50 700C92 770 92 830 50 900V1000" />
              </svg>
              {ROADMAP.map((r, i) => (
                <li key={r.step} className={`tl-rv${hitSteps[i] ? " tl-hit" : ""}`}>
                  <div className="tl-txt">
                    <span className="tl-num">{r.step}</span>
                    <h3>{r.title}</h3>
                    <p>{r.desc}</p>
                  </div>
                  <span className="tl-pin" aria-hidden="true">
                    <svg className="tl-ico" viewBox="0 0 24 24">
                      <path d={r.icon} />
                    </svg>
                  </span>
                  <figure>
                    <img src={r.img} alt="" loading="lazy" />
                  </figure>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Why Talentra AI */}
        <section>
          <div className="tl-w">
            <div className="tl-mid">
              <p className="tl-tag">WHY TALENTRA AI</p>
              <h2>Making Recruitment More Intelligent and Efficient</h2>
            </div>
            <div className="tl-why">
              {WHY_ITEMS.map((item) => (
                <div key={item.title} className="tl-rv" style={{ transitionDelay: item.delay }}>
                  <span aria-hidden="true">
                    <svg className="tl-ico" viewBox="0 0 24 24">
                      <path d={item.icon} />
                    </svg>
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section id="contact" style={{ paddingTop: 0 }}>
          <div className="tl-w tl-cta tl-rv">
            <h2>Ready to Transform Your Hiring Experience?</h2>
            <p>
              Take the next step towards smarter recruitment with Talentra AI. Whether you&apos;re searching for
              exceptional talent or your next career opportunity, we&apos;re here to make the journey easier.
            </p>
            <Link className="tl-btn tl-pri" to="/admin">Get Started Today</Link>
          </div>
        </section>

        {/* FAQ */}
        <section className="tl-soft">
          <div className="tl-w tl-faq">
            <h2 className="tl-mid">Frequently Asked Questions</h2>
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className={`tl-q${isOpen ? " tl-on" : ""}`}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq((cur) => (cur === idx ? null : idx))}
                  >
                    {item.q}
                  </button>
                  <div className="tl-fold">
                    <p>{item.a}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer>
        <div className="tl-w">
          <div className="tl-cols">
            <div>
              <TalentraLogo height={28} />
              <p>
                Smarter recruitment begins with better connections. Bringing recruiters and talented professionals
                together through an intelligent hiring experience.
              </p>
            </div>
            <div>
              <h3>Quick Links</h3>
              <a href="#home">Home</a>
              <a href="#about">About Us</a>
              <a href="#features">Features</a>
              <a href="#how">How It Works</a>
              <a href="#contact">Contact Us</a>
            </div>
            <div>
              <h3>For Users</h3>
              <Link to="/admin">Recruiter Login</Link>
              <Link to="/signin">Candidate Login</Link>
              <Link to="/admin">Get Started</Link>
            </div>
            <div>
              <h3>Legal</h3>
              <a href="#contact">Privacy Policy</a>
              <a href="#contact">Terms &amp; Conditions</a>
            </div>
          </div>
          <p className="tl-copy">© 2026 Talentra AI. All Rights Reserved.</p>
        </div>
        <div className="tl-big" aria-hidden="true">Talentra AI</div>
      </footer>
    </div>
  );
}
