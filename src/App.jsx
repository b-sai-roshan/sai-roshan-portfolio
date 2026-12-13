import React from "react";
import { DEFAULT_PORTFOLIO_DATA } from "../lib/portfolio-core.mjs";
import AdminPortalPage from "./components/AdminPortalPage";
import ConciergePanel from "./components/ConciergePanel";

const BASE_URL = import.meta.env.BASE_URL;
const PROFILE_IMAGE = `${BASE_URL}my-photo.jpg`;
const FALLBACK_RESUME_LINK = `${BASE_URL}resume.pdf`;
const OWNER_TOKEN_STORAGE_KEY = "sai_owner_studio_token";

function checkIsAdminRoute() {
  if (typeof window === "undefined") return false;
  const path = window.location.pathname.replace(/\/+$/, "");
  const hash = window.location.hash.toLowerCase();
  return path === "/admin" || hash === "#admin" || hash === "#owner";
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = React.useState(checkIsAdminRoute);
  const [entered, setEntered] = React.useState(() => checkIsAdminRoute());

  const [portfolio, setPortfolio] = React.useState(DEFAULT_PORTFOLIO_DATA);
  const [status, setStatus] = React.useState({
    hasGeminiKey: false,
    hasSheetWebhook: false,
    hasResume: false,
    isLocalDev: true
  });

  const [workFilter, setWorkFilter] = React.useState("All");
  const [lightboxItem, setLightboxItem] = React.useState(null);

  const [ownerToken, setOwnerToken] = React.useState(() => {
    if (typeof window !== "undefined") {
      return window.localStorage.getItem(OWNER_TOKEN_STORAGE_KEY) || "";
    }
    return "";
  });

  const loadPortfolio = React.useCallback(async () => {
    try {
      const res = await fetch("/api/portfolio");
      if (!res.ok) return;
      const data = await res.json();
      if (data.portfolio) setPortfolio(data.portfolio);
      if (data.status) setStatus(data.status);
    } catch {
      // Fallback gracefully to DEFAULT_PORTFOLIO_DATA
    }
  }, []);

  React.useEffect(() => {
    loadPortfolio();
  }, [loadPortfolio]);

  React.useEffect(() => {
    function onPopState() {
      const admin = checkIsAdminRoute();
      setIsAdminRoute(admin);
      if (admin) setEntered(true);
    }
    window.addEventListener("popstate", onPopState);
    window.addEventListener("hashchange", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("hashchange", onPopState);
    };
  }, []);

  // Verify stored token silently on mount
  React.useEffect(() => {
    if (!ownerToken) return;
    fetch("/api/auth", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerToken}`
      },
      body: JSON.stringify({ action: "verify" })
    })
      .then((r) => r.json())
      .then((d) => {
        if (!d.authenticated) {
          handleOwnerTokenChange("");
        }
      })
      .catch(() => {});
  }, []);

  const openAdminPortal = React.useCallback((e) => {
    if (e) e.preventDefault();
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/admin");
    }
    setIsAdminRoute(true);
    setEntered(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const backToPublicSite = React.useCallback(() => {
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/");
    }
    setIsAdminRoute(false);
    setEntered(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  // Keyboard shortcut Ctrl+Shift+O to jump to /admin
  React.useEffect(() => {
    function onKeyDown(e) {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        openAdminPortal();
      }
      if (e.key === "Escape") {
        setLightboxItem(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openAdminPortal]);

  function handleOwnerTokenChange(nextToken) {
    setOwnerToken(nextToken);
    if (typeof window !== "undefined") {
      if (nextToken) {
        window.localStorage.setItem(OWNER_TOKEN_STORAGE_KEY, nextToken);
      } else {
        window.localStorage.removeItem(OWNER_TOKEN_STORAGE_KEY);
      }
    }
  }

  function handlePortfolioUpdated(nextPortfolio) {
    if (nextPortfolio) {
      setPortfolio(nextPortfolio);
    } else {
      loadPortfolio();
    }
  }

  if (isAdminRoute) {
    return (
      <AdminPortalPage
        portfolio={portfolio}
        status={status}
        onPortfolioUpdated={handlePortfolioUpdated}
        ownerToken={ownerToken}
        onOwnerTokenChange={handleOwnerTokenChange}
        onBackToSite={backToPublicSite}
        profileImage={PROFILE_IMAGE}
      />
    );
  }

  const { profile, requirements, skills, learningAreas, strengths, works, moments } = portfolio;
  const resumeHref = profile.resumeUrl || FALLBACK_RESUME_LINK;

  const workCategories = [
    "All",
    ...Array.from(new Set((works || []).map((w) => w.category).filter(Boolean)))
  ];
  const visibleWorks =
    workFilter === "All"
      ? works || []
      : (works || []).filter((w) => w.category === workFilter);

  const jumpToConcierge = () => {
    setEntered(true);
    setTimeout(() => {
      document.getElementById("concierge")?.scrollIntoView({ behavior: "smooth" });
    }, 60);
  };

  return (
    <div className="app-shell">
      {!entered && (
        <section className="welcome-screen">
          <div className="welcome-orb orb-one" />
          <div className="welcome-orb orb-two" />
          <div className="welcome-card">
            <div className="welcome-photo-ring">
              <img src={PROFILE_IMAGE} alt={`${profile.name} profile`} />
            </div>
            <p className="welcome-tag">{requirements.primaryStatus}</p>
            <h1>{profile.name}</h1>
            <p className="welcome-copy">
              AI-focused student, web development learner, and confident future team player.
            </p>
            <div className="welcome-actions">
              <button
                className="button primary"
                type="button"
                onClick={() => setEntered(true)}
              >
                Enter Website
              </button>
              <button
                className="button ghost"
                type="button"
                onClick={jumpToConcierge}
              >
                Ask My AI Concierge
              </button>
              <a
                className="button ghost"
                href={profile.github}
                target="_blank"
                rel="noreferrer"
              >
                GitHub
              </a>
            </div>
          </div>
        </section>
      )}

      <div className={`page-shell ${entered ? "is-visible" : "is-hidden"}`}>
        <div className="ambient ambient-one" />
        <div className="ambient ambient-two" />

        <header className="hero">
          <nav className="topbar">
            <span className="brand">{profile.name}</span>
            <div className="nav-links">
              <a href="#works">Works</a>
              <a href="#moments">Moments</a>
              <a href="#concierge">AI Concierge</a>
              <a href="#about">About</a>
              <a href="#contact">Contact</a>
            </div>
          </nav>

          <div className="hero-grid">
            <section className="hero-copy">
              <p className="eyebrow">Student Portfolio | {profile.location}</p>
              <h1>
                <span>AI-focused student.</span>
                <span>Creative builder.</span>
                <span>Future-ready teammate.</span>
              </h1>
              <p className="hero-text">{profile.bio}</p>
              <div className="hero-highlights">
                <span className="highlight-active">{requirements.primaryStatus}</span>
                <span>AIML Student · S-VYASA</span>
                <span>AI + Web Development</span>
              </div>
              <div className="hero-actions">
                <a className="button primary" href="#concierge">
                  Talk to My Trained AI
                </a>
                <a className="button ghost" href="#works">
                  Explore Works
                </a>
                <a
                  className="button ghost"
                  href={profile.github}
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub
                </a>
                {status.hasResume && (
                  <a
                    className="button ghost"
                    href={resumeHref}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View Resume
                  </a>
                )}
              </div>
            </section>

            <aside className="hero-panel">
              <div className="profile-card">
                <div className="profile-visual">
                  <img src={PROFILE_IMAGE} alt={`${profile.name} portrait`} />
                </div>
                <p className="focus-label">{requirements.primaryStatus}</p>
                <h3>{profile.name}</h3>
                <p className="profile-copy">
                  {profile.degree} student exploring AI, web development, UI ideas, and better
                  digital experiences.
                </p>
              </div>
              <div className="stats-grid">
                <article>
                  <strong>{String((works?.length || 0) + (moments?.length || 0)).padStart(2, "0")}</strong>
                  <span>Works & Moments</span>
                </article>
                <article>
                  <strong>{String(skills?.length || 0).padStart(2, "0")}</strong>
                  <span>Core skills</span>
                </article>
                <article>
                  <strong>24/7</strong>
                  <span>AI Concierge ready</span>
                </article>
              </div>
              <div className="focus-card">
                <p className="focus-label">Current Requirement</p>
                <h3>{requirements.summaryNote}</h3>
              </div>
            </aside>
          </div>
        </header>

        <main>
          <section className="section" id="works">
            <div className="section-heading-row">
              <div className="section-heading">
                <p className="eyebrow">Portfolio Showcase</p>
                <h2>Selected Works & Projects</h2>
              </div>
              {workCategories.length > 1 && (
                <div className="filter-row">
                  {workCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={workFilter === cat ? "active" : ""}
                      onClick={() => setWorkFilter(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {visibleWorks.length === 0 ? (
              <div className="empty-showcase-card">
                <div>
                  <p className="project-type">Curating Projects</p>
                  <h3>New projects, UI builds & certificates are on the way</h3>
                  <p>
                    Explore my current learning focus below or ask my AI Concierge about what I
                    am actively building right now.
                  </p>
                </div>
              </div>
            ) : (
              <div className="works-grid">
                {visibleWorks.map((work) => (
                  <article
                    className="work-card"
                    key={work.id}
                    onClick={() => setLightboxItem({ kind: "work", item: work })}
                  >
                    {work.imageUrl && (
                      <div className="work-media">
                        <img src={work.imageUrl} alt={work.title} />
                      </div>
                    )}
                    <div className="work-body">
                      <div className="work-meta-line">
                        <span className="project-type">{work.category}</span>
                        {work.date && <span className="work-date">{work.date}</span>}
                      </div>
                      <h3>{work.title}</h3>
                      <p>{work.description}</p>
                      {work.tags?.length > 0 && (
                        <div className="tag-row">
                          {work.tags.map((tag) => (
                            <span key={tag}>{tag}</span>
                          ))}
                        </div>
                      )}
                      {(work.liveUrl || work.githubUrl) && (
                        <div
                          className="work-links"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {work.liveUrl && (
                            <a href={work.liveUrl} target="_blank" rel="noreferrer">
                              Live Demo ↗
                            </a>
                          )}
                          {work.githubUrl && (
                            <a href={work.githubUrl} target="_blank" rel="noreferrer">
                              GitHub ↗
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="section" id="moments">
            <div className="section-heading">
              <p className="eyebrow">Out & About</p>
              <h2>Moments, Visits & Events</h2>
            </div>

            {!moments || moments.length === 0 ? (
              <div className="empty-showcase-card">
                <div>
                  <p className="project-type">Photo Journal</p>
                  <h3>Campus visits, tech meetups & real-world experiences</h3>
                  <p>
                    Snapshots and stories from hackathons, tech events, and campus visits will
                    appear in this gallery.
                  </p>
                </div>
              </div>
            ) : (
              <div className="moments-grid">
                {moments.map((moment) => (
                  <article
                    className="moment-card"
                    key={moment.id}
                    onClick={() => setLightboxItem({ kind: "moment", item: moment })}
                  >
                    {moment.imageUrl && (
                      <div className="moment-media">
                        <img src={moment.imageUrl} alt={moment.title} />
                      </div>
                    )}
                    <div className="moment-body">
                      <div className="work-meta-line">
                        <span className="project-type">{moment.category || "Moment"}</span>
                        {moment.date && <span className="work-date">{moment.date}</span>}
                      </div>
                      <h3>{moment.title}</h3>
                      {moment.location && (
                        <p className="moment-location">📍 {moment.location}</p>
                      )}
                      {moment.caption && <p>{moment.caption}</p>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="section" id="concierge">
            <div className="section-heading">
              <p className="eyebrow">Interactive Intelligence</p>
              <h2>Ask {profile.shortName}'s Trained AI Concierge</h2>
            </div>
            <ConciergePanel
              portfolio={portfolio}
              status={status}
              profileImage={PROFILE_IMAGE}
            />
          </section>

          <section className="section" id="projects">
            <div className="section-heading">
              <p className="eyebrow">Current Journey</p>
              <h2>What I am learning and building toward</h2>
            </div>

            <div className="projects-grid">
              {learningAreas.map((project) => (
                <article className="project-card" key={project.title}>
                  <p className="project-type">{project.type}</p>
                  <h3>{project.title}</h3>
                  <p>{project.description}</p>
                  <div className="tag-row">
                    {project.stack.map((item) => (
                      <span key={item}>{item}</span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="section" id="strengths">
            <div className="section-heading">
              <p className="eyebrow">Why Me</p>
              <h2>Strengths that shape how I work</h2>
            </div>

            <div className="strengths-grid">
              {strengths.map((item) => (
                <article className="strength-card" key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="section about-section" id="about">
            <div className="section-heading">
              <p className="eyebrow">About Me</p>
              <h2>Student mindset, builder energy</h2>
            </div>

            <div className="about-grid">
              <div className="about-copy">
                <p>{profile.aboutParagraph1}</p>
                <p>{profile.aboutParagraph2}</p>
              </div>

              <div className="skills-card">
                <p className="skills-title">Strengths & Skills</p>
                <div className="tag-row">
                  {skills.map((skill) => (
                    <span key={skill}>{skill}</span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="section contact-section" id="contact">
            <div className="section-heading">
              <p className="eyebrow">Get In Touch</p>
              <h2>Ready to collaborate</h2>
            </div>

            <div className="contact-card">
              <p>{requirements.availability}</p>
              <div className="contact-links">
                <a href={`mailto:${profile.email}`}>{profile.email}</a>
                <a href={`tel:${profile.phone.replace(/\s+/g, "")}`}>{profile.phone}</a>
                <a href={profile.github} target="_blank" rel="noreferrer">
                  GitHub
                </a>
                {profile.linkedin && (
                  <a href={profile.linkedin} target="_blank" rel="noreferrer">
                    LinkedIn
                  </a>
                )}
                {status.hasResume && (
                  <a href={resumeHref} target="_blank" rel="noreferrer">
                    Resume
                  </a>
                )}
              </div>
            </div>
          </section>
        </main>

        <footer className="site-footer">
          <span>
            © {new Date().getFullYear()} {profile.name} · {profile.location}
          </span>
          <a
            href="/admin"
            className="owner-entry-btn"
            onClick={openAdminPortal}
            title="Private Admin Portal"
          >
            🔒 Admin Portal
          </a>
        </footer>
      </div>

      {entered && (
        <button
          type="button"
          className="floating-concierge-pill"
          onClick={jumpToConcierge}
        >
          <span className="live-dot-inline" />
          Ask Sai's AI
        </button>
      )}

      {lightboxItem && (
        <div
          className="modal-backdrop"
          onClick={() => setLightboxItem(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="lightbox-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="icon-close lightbox-close"
              onClick={() => setLightboxItem(null)}
              aria-label="Close preview"
            >
              ✕
            </button>
            {lightboxItem.item.imageUrl && (
              <img
                className="lightbox-img"
                src={lightboxItem.item.imageUrl}
                alt={lightboxItem.item.title}
              />
            )}
            <div className="lightbox-content">
              <p className="project-type">{lightboxItem.item.category}</p>
              <h3>{lightboxItem.item.title}</h3>
              {lightboxItem.item.location && (
                <p className="moment-location">
                  📍 {lightboxItem.item.location}
                  {lightboxItem.item.date ? ` · ${lightboxItem.item.date}` : ""}
                </p>
              )}
              <p>
                {lightboxItem.kind === "moment"
                  ? lightboxItem.item.caption
                  : lightboxItem.item.description}
              </p>
              {lightboxItem.item.tags?.length > 0 && (
                <div className="tag-row">
                  {lightboxItem.item.tags.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </div>
              )}
              {(lightboxItem.item.liveUrl || lightboxItem.item.githubUrl) && (
                <div className="work-links" style={{ marginTop: "1rem" }}>
                  {lightboxItem.item.liveUrl && (
                    <a href={lightboxItem.item.liveUrl} target="_blank" rel="noreferrer">
                      Live Demo ↗
                    </a>
                  )}
                  {lightboxItem.item.githubUrl && (
                    <a href={lightboxItem.item.githubUrl} target="_blank" rel="noreferrer">
                      GitHub ↗
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
