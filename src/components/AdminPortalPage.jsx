import React from "react";

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const WORK_CATEGORIES = [
  "Project",
  "UI / Design",
  "AI Experiment",
  "Achievement / Certificate",
  "Leadership Work"
];

const MOMENT_CATEGORIES = [
  "Event / Meetup",
  "Campus / Workshop",
  "Hackathon / Summit",
  "Visit / Out & About"
];

export default function AdminPortalPage({
  portfolio,
  status,
  onPortfolioUpdated,
  ownerToken,
  onOwnerTokenChange,
  onBackToSite,
  profileImage
}) {
  const [passcode, setPasscode] = React.useState("");
  const [authError, setAuthError] = React.useState("");
  const [authBusy, setAuthBusy] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState("upload");
  const [banner, setBanner] = React.useState(null);

  // Upload form state
  const [uploadKind, setUploadKind] = React.useState("work");
  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState("Project");
  const [date, setDate] = React.useState("");
  const [location, setLocation] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [tagsText, setTagsText] = React.useState("");
  const [liveUrl, setLiveUrl] = React.useState("");
  const [githubUrl, setGithubUrl] = React.useState("");
  const [imageUrl, setImageUrl] = React.useState("");
  const [uploadingFile, setUploadingFile] = React.useState(false);
  const [savingItem, setSavingItem] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState(null);

  // Profile & Requirements form state
  const [profileDraft, setProfileDraft] = React.useState(portfolio.profile);
  const [reqDraft, setReqDraft] = React.useState({
    ...portfolio.requirements,
    targetRolesText: (portfolio.requirements?.targetRoles || []).join(", ")
  });
  const [skillsText, setSkillsText] = React.useState((portfolio.skills || []).join(", "));
  const [customBotNotes, setCustomBotNotes] = React.useState(portfolio.customBotNotes || "");
  const [sheetWebhookDraft, setSheetWebhookDraft] = React.useState(
    portfolio.googleSheetWebhookUrl || ""
  );
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [uploadingResume, setUploadingResume] = React.useState(false);

  // Logs & Apps Script
  const [logsState, setLogsState] = React.useState({
    logs: [],
    appsScriptTemplate: "",
    hasEnvWebhook: false,
    loading: false
  });

  React.useEffect(() => {
    setProfileDraft(portfolio.profile);
    setReqDraft({
      ...portfolio.requirements,
      targetRolesText: (portfolio.requirements?.targetRoles || []).join(", ")
    });
    setSkillsText((portfolio.skills || []).join(", "));
    setCustomBotNotes(portfolio.customBotNotes || "");
    setSheetWebhookDraft(portfolio.googleSheetWebhookUrl || "");
  }, [portfolio]);

  React.useEffect(() => {
    if (!ownerToken) return;
    if (activeTab === "logs" || activeTab === "overview") {
      fetchLogs();
    }
  }, [ownerToken, activeTab]);

  async function fetchLogs() {
    setLogsState((prev) => ({ ...prev, loading: true }));
    try {
      const res = await fetch("/api/logs", {
        headers: { Authorization: `Bearer ${ownerToken}` }
      });
      if (res.status === 401) {
        onOwnerTokenChange("");
        return;
      }
      const data = await res.json();
      setLogsState({
        logs: data.logs || [],
        appsScriptTemplate: data.appsScriptTemplate || "",
        hasEnvWebhook: Boolean(data.hasEnvWebhook),
        loading: false
      });
    } catch {
      setLogsState((prev) => ({ ...prev, loading: false }));
    }
  }

  async function handleUnlock(e) {
    e.preventDefault();
    setAuthError("");
    setAuthBusy(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode })
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        setAuthError(data.error || "Invalid admin passcode");
      } else {
        onOwnerTokenChange(data.token);
        setPasscode("");
      }
    } catch {
      setAuthError("Could not verify passcode right now.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleImagePick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    setBanner(null);
    try {
      const dataBase64 = await fileToBase64(file);
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`
        },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64,
          kind: uploadKind
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setImageUrl(data.url);
      setBanner({ type: "success", text: `Uploaded "${file.name}"` });
    } catch (err) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleResumePick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingResume(true);
    setBanner(null);
    try {
      const dataBase64 = await fileToBase64(file);
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`
        },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type || "application/pdf",
          dataBase64,
          kind: "resume"
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Resume upload failed");
      setProfileDraft((prev) => ({ ...prev, resumeUrl: data.url }));
      onPortfolioUpdated();
      setBanner({ type: "success", text: "Resume PDF uploaded and linked!" });
    } catch (err) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setUploadingResume(false);
    }
  }

  function resetUploadForm() {
    setTitle("");
    setDate("");
    setLocation("");
    setDescription("");
    setTagsText("");
    setLiveUrl("");
    setGithubUrl("");
    setImageUrl("");
    setEditingItem(null);
  }

  async function handleSaveWorkOrMoment(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setSavingItem(true);
    setBanner(null);

    const payloadItem =
      uploadKind === "moment"
        ? {
            title: title.trim(),
            category,
            date: date.trim(),
            location: location.trim(),
            caption: description.trim(),
            imageUrl
          }
        : {
            title: title.trim(),
            category,
            date: date.trim(),
            location: location.trim(),
            description: description.trim(),
            tags: tagsText
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
            liveUrl: liveUrl.trim(),
            githubUrl: githubUrl.trim(),
            imageUrl
          };

    try {
      const res = await fetch("/api/works", {
        method: editingItem ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`
        },
        body: JSON.stringify(
          editingItem
            ? { kind: uploadKind, id: editingItem.id, item: payloadItem }
            : { kind: uploadKind, item: payloadItem }
        )
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save item");
      onPortfolioUpdated(data.portfolio);
      setBanner({
        type: "success",
        text: editingItem
          ? "Updated item successfully!"
          : `Published "${title.trim()}" to your live portfolio!`
      });
      resetUploadForm();
    } catch (err) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setSavingItem(false);
    }
  }

  function startEditing(kind, item) {
    setUploadKind(kind);
    setEditingItem({ kind, id: item.id });
    setTitle(item.title || "");
    setCategory(
      item.category || (kind === "moment" ? MOMENT_CATEGORIES[0] : WORK_CATEGORIES[0])
    );
    setDate(item.date || "");
    setLocation(item.location || "");
    setDescription(kind === "moment" ? item.caption || "" : item.description || "");
    setTagsText((item.tags || []).join(", "));
    setLiveUrl(item.liveUrl || "");
    setGithubUrl(item.githubUrl || "");
    setImageUrl(item.imageUrl || "");
    setActiveTab("upload");
  }

  async function handleDeleteItem(kind, id) {
    setBanner(null);
    try {
      const res = await fetch("/api/works", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`
        },
        body: JSON.stringify({ kind, id })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      onPortfolioUpdated(data.portfolio);
      setBanner({ type: "success", text: "Removed from portfolio." });
    } catch (err) {
      setBanner({ type: "error", text: err.message });
    }
  }

  async function handleSaveProfileAndBot(e) {
    e.preventDefault();
    setSavingProfile(true);
    setBanner(null);
    try {
      const res = await fetch("/api/portfolio", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerToken}`
        },
        body: JSON.stringify({
          profile: profileDraft,
          requirements: {
            primaryStatus: reqDraft.primaryStatus,
            secondaryStatus: reqDraft.secondaryStatus,
            workMode: reqDraft.workMode,
            availability: reqDraft.availability,
            summaryNote: reqDraft.summaryNote,
            targetRoles: reqDraft.targetRolesText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          },
          skills: skillsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          customBotNotes,
          googleSheetWebhookUrl: sheetWebhookDraft.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings");
      onPortfolioUpdated(data.portfolio);
      setBanner({
        type: "success",
        text: "Saved profile, career requirements & AI training data!"
      });
    } catch (err) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setSavingProfile(false);
    }
  }

  function handleCopyAppsScript() {
    if (!logsState.appsScriptTemplate) return;
    navigator.clipboard.writeText(logsState.appsScriptTemplate);
    setBanner({
      type: "success",
      text: "Copied Google Apps Script! Paste it in Extensions -> Apps Script inside your Google Sheet."
    });
  }

  if (!ownerToken) {
    return (
      <div className="admin-login-screen">
        <div className="ambient ambient-one" />
        <div className="ambient ambient-two" />
        <div className="admin-login-card">
          <div className="admin-login-avatar">
            <img src={profileImage} alt={portfolio.profile.name} />
          </div>
          <span className="lock-badge">Private Admin Portal</span>
          <h1>{portfolio.profile.shortName} Command Center</h1>
          <p>
            Sign in with your owner passcode to upload works, event photos, resume PDF, and
            manage your AI Concierge & Google Sheet logs.
          </p>

          <form className="admin-login-form" onSubmit={handleUnlock}>
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter admin passcode..."
              autoFocus
              required
            />
            {status?.isLocalDev && (
              <p className="dev-hint">
                Local default passcode: <code>roshan2026</code> (change{" "}
                <code>ADMIN_PASSCODE</code> in <code>.env</code>).
              </p>
            )}
            {authError && <p className="form-error">{authError}</p>}
            <button type="submit" className="button primary" disabled={authBusy}>
              {authBusy ? "Verifying..." : "Enter Admin Portal"}
            </button>
          </form>

          <button type="button" className="reset-link" onClick={onBackToSite}>
            ← Back to Public Portfolio
          </button>
        </div>
      </div>
    );
  }

  const callCount = logsState.logs.filter((l) => l.wannaMakeCall === "Yes").length;
  const meetingCount = logsState.logs.filter((l) => l.wannaMakeMeeting === "Yes").length;

  return (
    <div className="admin-portal-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <aside className="admin-sidebar">
        <div className="admin-brand-box">
          <img src={profileImage} alt={portfolio.profile.name} />
          <div>
            <span className="eyebrow">SR // ADMIN</span>
            <strong>{portfolio.profile.shortName}</strong>
          </div>
        </div>

        <nav className="admin-nav">
          <button
            type="button"
            className={activeTab === "upload" ? "active" : ""}
            onClick={() => setActiveTab("upload")}
          >
            <span>+</span> {editingItem ? "Edit Work / Photo" : "Upload Work & Photos"}
          </button>
          <button
            type="button"
            className={activeTab === "manage" ? "active" : ""}
            onClick={() => setActiveTab("manage")}
          >
            <span>◈</span> Media Library ({(portfolio.works?.length || 0) + (portfolio.moments?.length || 0)})
          </button>
          <button
            type="button"
            className={activeTab === "profile" ? "active" : ""}
            onClick={() => setActiveTab("profile")}
          >
            <span>⚡</span> Profile, Resume & AI
          </button>
          <button
            type="button"
            className={activeTab === "logs" ? "active" : ""}
            onClick={() => setActiveTab("logs")}
          >
            <span>▤</span> Google Sheet & Logs
          </button>
          <button
            type="button"
            className={activeTab === "overview" ? "active" : ""}
            onClick={() => setActiveTab("overview")}
          >
            <span>◉</span> Portal Overview
          </button>
        </nav>

        <div className="admin-sidebar-footer">
          <button type="button" className="button ghost small-btn" onClick={onBackToSite}>
            ↗ View Live Portfolio
          </button>
          <button
            type="button"
            className="button ghost small-btn danger"
            onClick={() => onOwnerTokenChange("")}
          >
            Lock Admin Portal
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <p className="eyebrow">Private Owner Workspace</p>
            <h1>
              {activeTab === "upload" && (editingItem ? "Edit Portfolio Entry" : "Upload Work & Moments")}
              {activeTab === "manage" && "Uploaded Works & Photo Library"}
              {activeTab === "profile" && "Profile, Requirements & AI Training"}
              {activeTab === "logs" && "Google Sheet Sync & Visitor Logs"}
              {activeTab === "overview" && "Command Center Overview"}
            </h1>
          </div>
          <div className="status-pills-row" style={{ marginBottom: 0 }}>
            <span className={`status-pill ${status?.hasGeminiKey ? "ok" : "warn"}`}>
              Gemini: {status?.hasGeminiKey ? "Live" : "Local Preview"}
            </span>
            <span
              className={`status-pill ${
                status?.hasSheetWebhook || sheetWebhookDraft ? "ok" : "warn"
              }`}
            >
              Sheet: {status?.hasSheetWebhook || sheetWebhookDraft ? "Connected" : "Local Only"}
            </span>
          </div>
        </header>

        {banner && (
          <div className={`studio-banner ${banner.type}`}>
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)}>
              ✕
            </button>
          </div>
        )}

        {activeTab === "overview" && (
          <div className="admin-overview-grid">
            <div className="admin-stat-card">
              <span>Uploaded Works</span>
              <strong>{portfolio.works?.length || 0}</strong>
              <p>Projects, UI designs & certificates</p>
            </div>
            <div className="admin-stat-card">
              <span>Out & About Moments</span>
              <strong>{portfolio.moments?.length || 0}</strong>
              <p>Events, visits & campus photos</p>
            </div>
            <div className="admin-stat-card">
              <span>Visitor Chats</span>
              <strong>{logsState.logs.length}</strong>
              <p>Conversations logged with AI</p>
            </div>
            <div className="admin-stat-card">
              <span>Call / Meeting Requests</span>
              <strong>{callCount + meetingCount}</strong>
              <p>{callCount} calls · {meetingCount} meetings</p>
            </div>
          </div>
        )}

        {activeTab === "upload" && (
          <section className="admin-panel-card">
            <form className="studio-form" onSubmit={handleSaveWorkOrMoment}>
              <div className="kind-switcher">
                <button
                  type="button"
                  className={uploadKind === "work" ? "active" : ""}
                  onClick={() => {
                    setUploadKind("work");
                    setCategory(WORK_CATEGORIES[0]);
                  }}
                >
                  Project / Work / Certificate
                </button>
                <button
                  type="button"
                  className={uploadKind === "moment" ? "active" : ""}
                  onClick={() => {
                    setUploadKind("moment");
                    setCategory(MOMENT_CATEGORIES[0]);
                  }}
                >
                  Event / Visit Photo ("Out & About")
                </button>
              </div>

              <div className="form-grid-two">
                <label>
                  <span>{uploadKind === "moment" ? "Event / Place Title *" : "Work Title *"}</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      uploadKind === "moment"
                        ? "e.g. Bengaluru Tech Summit 2026"
                        : "e.g. AI Resume Analyzer Web App"
                    }
                    required
                  />
                </label>

                <label>
                  <span>Category / Format</span>
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    {(uploadKind === "moment" ? MOMENT_CATEGORIES : WORK_CATEGORIES).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span>Date</span>
                  <input
                    type="text"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    placeholder="e.g. Dec 2026"
                  />
                </label>

                <label>
                  <span>{uploadKind === "moment" ? "Location / Venue" : "Role / Location"}</span>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder={
                      uploadKind === "moment"
                        ? "e.g. S-VYASA Campus, Bangalore"
                        : "e.g. Lead Builder"
                    }
                  />
                </label>
              </div>

              <label>
                <span>{uploadKind === "moment" ? "Photo Story / Caption" : "Detailed Description"}</span>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    uploadKind === "moment"
                      ? "Write about where you went, who you met, or what you learned..."
                      : "Explain what you built, the problem it solves, and the tools used..."
                  }
                />
              </label>

              {uploadKind === "work" && (
                <>
                  <label>
                    <span>Tech Stack / Tags (comma-separated)</span>
                    <input
                      type="text"
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                      placeholder="React, Gemini AI, UI Design, Netlify"
                    />
                  </label>
                  <div className="form-grid-two">
                    <label>
                      <span>Live Demo URL (optional)</span>
                      <input
                        type="url"
                        value={liveUrl}
                        onChange={(e) => setLiveUrl(e.target.value)}
                        placeholder="https://..."
                      />
                    </label>
                    <label>
                      <span>GitHub / Reference Link (optional)</span>
                      <input
                        type="url"
                        value={githubUrl}
                        onChange={(e) => setGithubUrl(e.target.value)}
                        placeholder="https://github.com/..."
                      />
                    </label>
                  </div>
                </>
              )}

              <div className="upload-dropzone">
                <div>
                  <strong>
                    {uploadKind === "moment"
                      ? "Upload Photo from Event / Visit"
                      : "Upload Project Screenshot / Cover Photo"}
                  </strong>
                  <p>PNG, JPG, WebP supported. Saved securely and shown on your public portfolio.</p>
                </div>
                <label className="button ghost small-btn upload-trigger">
                  {uploadingFile ? "Uploading..." : imageUrl ? "Change Photo" : "Choose Photo"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImagePick}
                    disabled={uploadingFile}
                    hidden
                  />
                </label>
              </div>

              {imageUrl && (
                <div className="upload-preview">
                  <img src={imageUrl} alt="Upload preview" />
                  <button
                    type="button"
                    className="button ghost small-btn"
                    onClick={() => setImageUrl("")}
                  >
                    Remove Photo
                  </button>
                </div>
              )}

              <div className="studio-form-actions">
                {editingItem && (
                  <button type="button" className="button ghost" onClick={resetUploadForm}>
                    Cancel Edit
                  </button>
                )}
                <button type="submit" className="button primary" disabled={savingItem}>
                  {savingItem
                    ? "Publishing..."
                    : editingItem
                    ? "Save Changes"
                    : uploadKind === "moment"
                    ? "Publish Moment Photo"
                    : "Publish Work to Portfolio"}
                </button>
              </div>
            </form>
          </section>
        )}

        {activeTab === "manage" && (
          <section className="admin-panel-card manage-library">
            <h4>Works & Projects ({portfolio.works?.length || 0})</h4>
            {(!portfolio.works || portfolio.works.length === 0) && (
              <p className="muted-copy">
                No works uploaded yet. Use Upload Work & Photos to add your first project.
              </p>
            )}
            <div className="manage-list">
              {(portfolio.works || []).map((item) => (
                <div className="manage-row" key={item.id}>
                  {item.imageUrl && <img src={item.imageUrl} alt={item.title} />}
                  <div className="manage-info">
                    <strong>{item.title}</strong>
                    <span>
                      {item.category} {item.date ? `· ${item.date}` : ""}
                    </span>
                  </div>
                  <div className="manage-actions">
                    <button
                      type="button"
                      className="button ghost small-btn"
                      onClick={() => startEditing("work", item)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="button ghost small-btn danger"
                      onClick={() => handleDeleteItem("work", item.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <h4 style={{ marginTop: "1.75rem" }}>
              Moments & Event Photos ({portfolio.moments?.length || 0})
            </h4>
            {(!portfolio.moments || portfolio.moments.length === 0) && (
              <p className="muted-copy">No event/visit photos uploaded yet.</p>
            )}
            <div className="manage-list">
              {(portfolio.moments || []).map((item) => (
                <div className="manage-row" key={item.id}>
                  {item.imageUrl && <img src={item.imageUrl} alt={item.title} />}
                  <div className="manage-info">
                    <strong>{item.title}</strong>
                    <span>
                      {item.location || item.category} {item.date ? `· ${item.date}` : ""}
                    </span>
                  </div>
                  <div className="manage-actions">
                    <button
                      type="button"
                      className="button ghost small-btn"
                      onClick={() => startEditing("moment", item)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="button ghost small-btn danger"
                      onClick={() => handleDeleteItem("moment", item.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeTab === "profile" && (
          <section className="admin-panel-card">
            <form className="studio-form" onSubmit={handleSaveProfileAndBot}>
              <div className="upload-dropzone">
                <div>
                  <strong>Resume PDF</strong>
                  <p>
                    {profileDraft.resumeUrl
                      ? "Resume PDF is uploaded and live on your portfolio."
                      : "Upload your latest resume PDF for recruiters & visitors."}
                  </p>
                </div>
                <label className="button ghost small-btn upload-trigger">
                  {uploadingResume ? "Uploading..." : "Upload Resume PDF"}
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={handleResumePick}
                    disabled={uploadingResume}
                    hidden
                  />
                </label>
              </div>

              <h4>Career Requirements (Used by AI Concierge)</h4>
              <div className="form-grid-two">
                <label>
                  <span>Primary Requirement Status</span>
                  <input
                    type="text"
                    value={reqDraft.primaryStatus || ""}
                    onChange={(e) =>
                      setReqDraft((p) => ({ ...p, primaryStatus: e.target.value }))
                    }
                  />
                </label>
                <label>
                  <span>Secondary Focus / Placement Plan</span>
                  <input
                    type="text"
                    value={reqDraft.secondaryStatus || ""}
                    onChange={(e) =>
                      setReqDraft((p) => ({ ...p, secondaryStatus: e.target.value }))
                    }
                  />
                </label>
                <label>
                  <span>Target Roles (comma-separated)</span>
                  <input
                    type="text"
                    value={reqDraft.targetRolesText || ""}
                    onChange={(e) =>
                      setReqDraft((p) => ({ ...p, targetRolesText: e.target.value }))
                    }
                  />
                </label>
                <label>
                  <span>Work Mode / Location Preference</span>
                  <input
                    type="text"
                    value={reqDraft.workMode || ""}
                    onChange={(e) => setReqDraft((p) => ({ ...p, workMode: e.target.value }))}
                  />
                </label>
              </div>

              <label>
                <span>Availability Summary</span>
                <input
                  type="text"
                  value={reqDraft.availability || ""}
                  onChange={(e) => setReqDraft((p) => ({ ...p, availability: e.target.value }))}
                />
              </label>

              <label>
                <span>Skills (comma-separated)</span>
                <input
                  type="text"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                />
              </label>

              <div className="form-grid-two">
                <label>
                  <span>Phone</span>
                  <input
                    type="text"
                    value={profileDraft.phone || ""}
                    onChange={(e) =>
                      setProfileDraft((p) => ({ ...p, phone: e.target.value }))
                    }
                  />
                </label>
                <label>
                  <span>Email</span>
                  <input
                    type="email"
                    value={profileDraft.email || ""}
                    onChange={(e) =>
                      setProfileDraft((p) => ({ ...p, email: e.target.value }))
                    }
                  />
                </label>
                <label>
                  <span>LinkedIn URL (optional)</span>
                  <input
                    type="url"
                    value={profileDraft.linkedin || ""}
                    onChange={(e) =>
                      setProfileDraft((p) => ({ ...p, linkedin: e.target.value }))
                    }
                    placeholder="https://linkedin.com/in/..."
                  />
                </label>
                <label>
                  <span>Booking / Calendly Link (optional)</span>
                  <input
                    type="url"
                    value={profileDraft.bookingUrl || ""}
                    onChange={(e) =>
                      setProfileDraft((p) => ({ ...p, bookingUrl: e.target.value }))
                    }
                    placeholder="https://cal.com/..."
                  />
                </label>
              </div>

              <label>
                <span>Extra Knowledge Notes for Your AI Concierge</span>
                <textarea
                  rows={3}
                  value={customBotNotes}
                  onChange={(e) => setCustomBotNotes(e.target.value)}
                  placeholder="Add extra facts you want your AI to tell recruiters..."
                />
              </label>

              <div className="studio-form-actions">
                <button type="submit" className="button primary" disabled={savingProfile}>
                  {savingProfile ? "Saving..." : "Save Profile & Bot Training"}
                </button>
              </div>
            </form>
          </section>
        )}

        {activeTab === "logs" && (
          <section className="admin-panel-card logs-panel">
            <form className="studio-form compact" onSubmit={handleSaveProfileAndBot}>
              <label>
                <span>Google Apps Script Web App URL</span>
                <div className="inline-input-row">
                  <input
                    type="url"
                    value={sheetWebhookDraft}
                    onChange={(e) => setSheetWebhookDraft(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                  />
                  <button
                    type="submit"
                    className="button primary small-btn"
                    disabled={savingProfile}
                  >
                    Save URL
                  </button>
                </div>
              </label>
            </form>

            <div className="apps-script-box">
              <div>
                <strong>1-Minute Google Sheet Setup</strong>
                <p>
                  Open your Google Sheet → <code>Extensions</code> → <code>Apps Script</code> →
                  paste this script → <code>Deploy → New deployment → Web app</code> (Who has
                  access: <em>Anyone</em>) → paste the URL above or in <code>.env</code>.
                </p>
              </div>
              <button
                type="button"
                className="button ghost small-btn"
                onClick={handleCopyAppsScript}
              >
                Copy Apps Script
              </button>
            </div>

            <div className="logs-header-row">
              <h4>Saved Visitor Conversations ({logsState.logs.length})</h4>
              <button type="button" className="button ghost small-btn" onClick={fetchLogs}>
                Refresh
              </button>
            </div>

            {logsState.loading ? (
              <p className="muted-copy">Loading logs...</p>
            ) : logsState.logs.length === 0 ? (
              <p className="muted-copy">
                No visitor conversations yet. Try chatting with your AI Concierge on the live
                portfolio!
              </p>
            ) : (
              <div className="logs-table-wrap">
                <table className="logs-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Conversation Summary</th>
                      <th>Wanna Make a Call</th>
                      <th>Wanna Make a Meeting</th>
                      <th>Contact / Slot</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logsState.logs.map((row) => (
                      <tr key={row.sessionId}>
                        <td>
                          <strong>{row.name}</strong>
                          {row.role ? <div className="tiny-muted">{row.role}</div> : null}
                        </td>
                        <td>{row.conversationSummary}</td>
                        <td>
                          <span
                            className={`mini-flag ${
                              row.wannaMakeCall === "Yes" ? "yes" : "no"
                            }`}
                          >
                            {row.wannaMakeCall || "No"}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`mini-flag ${
                              row.wannaMakeMeeting === "Yes" ? "yes" : "no"
                            }`}
                          >
                            {row.wannaMakeMeeting || "No"}
                          </span>
                        </td>
                        <td>
                          {row.contactInfo || "—"}
                          {row.preferredTime ? (
                            <div className="tiny-muted">{row.preferredTime}</div>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
