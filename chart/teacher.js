import { INITIAL_TEACHER_DATA } from "./teacher-data.js?v=1";

const STORAGE_KEY = "alphatrade_teacher_temp_v1";
const byId = (id) => document.getElementById(id);
const view = byId("view");
const modal = byId("modal");
const modalTitle = byId("modal-title");
const modalBody = byId("modal-body");
const toastEl = byId("toast");

let state = loadState();
let workspaceData = { user: null, rules: [], strategies: [] };
let currentSection = "dashboard";
let toastTimer;
const ui = {
  courseSearch: "", courseStatus: "All", courseOwner: "All",
  lessonCourse: "All",
  studentSearch: "", studentCourse: "All", studentStatus: "All", studentBatch: "All",
  classDay: "", assignSearch: "", assignCourse: "All", assignType: "All",
  reportCourse: "All", reportStatus: "All",
};

function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return clone(INITIAL_TEACHER_DATA);
}

function save(message) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  updateChrome();
  render();
  if (message) notify(message);
}

function notify(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3200);
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function badgeClass(status) {
  const s = String(status).toLowerCase();
  if (["published", "active", "live", "graded", "replied", "high", "created"].includes(s)) return "good";
  if (["pending", "pending review", "draft", "upcoming", "awaiting grading", "medium", "assigned"].includes(s)) return "warn";
  if (["inactive", "archived", "missing", "blocked", "completed"].includes(s)) return "bad";
  return "info";
}

function openModal(title, html, onMount) {
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modal.showModal();
  if (onMount) onMount(modalBody);
}

byId("modal-close").addEventListener("click", () => modal.close());

function updateChrome() {
  const unread = state.notifications.filter((n) => !n.read).length;
  byId("notif-badge").textContent = `${unread} Unread Alert${unread === 1 ? "" : "s"}`;
  const name = workspaceData.user?.username || state.trainer.name;
  const initials = name.split(/\s+/).map((p) => p[0] || "").join("").slice(0, 2).toUpperCase() || "TR";
  byId("trainer-initials").textContent = initials;
  byId("trainer-badge").textContent = `${name} · ${state.trainer.id}`;
}

async function hydrateWorkspace() {
  try {
    const res = await fetch("/api/workspace", { cache: "no-store" });
    if (res.ok) {
      workspaceData = await res.json();
      updateChrome();
      if (currentSection === "strategies") render();
    }
  } catch {}
}

function downloadCsv(filename, rows) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  notify(`Exported ${filename}`);
}

const META = {
  dashboard: ["Trainer Dashboard", "Teaching totals, live schedule, course performance, goals, and student Q&A"],
  home: ["Academy Home", "Overview, categories, books, resources, announcements, and student reviews"],
  courses: ["My Courses & Management", "Created vs assigned courses, module/lesson setup, preview, and publishing"],
  lessons: ["Content & Lessons", "Lesson editor, video/PDF/quiz attachments, download & comment controls"],
  strategies: ["Strategy Overview & Builders", "Connected Rule/Strategy Builders plus condition library, packs, and backtest"],
  students: ["Student Management", "Directory, batches, bulk actions, progress analytics, messaging, and exports"],
  classes: ["Class Schedule & Live Sessions", "Timetable, live session controls, availability, attendees, and recordings"],
  assignments: ["Assignments & Evaluation", "Create tasks, grade submissions, auto-grade quizzes, and export scores"],
  reports: ["Reports & Analytics", "Enrolment trend, learning progress, engagement, and exportable reports"],
  profile: ["Trainer Profile & Settings", "Bio, expertise, qualifications, experience, 2FA security, and portfolio"],
};

function render() {
  const [title, subtitle] = META[currentSection] || ["Trainer Portal", ""];
  byId("page-title").textContent = title;
  byId("page-subtitle").textContent = subtitle;
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.setAttribute("aria-current", b.dataset.section === currentSection ? "page" : "false");
  });
  const map = {
    dashboard: renderDashboard, home: renderHome, courses: renderCourses, lessons: renderLessons,
    strategies: renderStrategies, students: renderStudents, classes: renderClasses,
    assignments: renderAssignments, reports: renderReports, profile: renderProfile,
  };
  (map[currentSection] || renderDashboard)();
}

function renderDashboard() {
  const totalMaterials = state.lessons.reduce((s, l) => s + l.attachments.length, 0);
  const completedStudents = state.students.filter((s) => s.progress === 100).length;
  const inProgress = state.students.filter((s) => s.progress > 0 && s.progress < 100).length;
  const notStarted = state.students.filter((s) => s.progress === 0).length;
  const maxTrend = Math.max(...state.enrolmentTrend.map((t) => t.enrolled), 1);

  view.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">Students</span><span class="kpi-value">${state.students.length}</span><span class="kpi-sub">${completedStudents} completed · ${inProgress} active · ${notStarted} new</span></div>
      <div class="kpi"><span class="kpi-label">Courses &amp; Lessons</span><span class="kpi-value">${state.courses.length} / ${state.lessons.length}</span><span class="kpi-sub">${totalMaterials} attached materials</span></div>
      <div class="kpi"><span class="kpi-label">Classes</span><span class="kpi-value">${state.classes.length}</span><span class="kpi-sub">${state.classes.filter((c) => c.status === "Live").length} live right now</span></div>
      <div class="kpi"><span class="kpi-label">Assignments</span><span class="kpi-value">${state.assignments.length}</span><span class="kpi-sub">${state.submissions.filter((s) => s.status === "Awaiting Grading").length} awaiting grading</span></div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Quick Actions</h2>
        <div class="toolbar">
          <button class="sm" id="help-btn">Help &amp; Support</button>
          <button class="sm" id="mark-notif-read">Mark Alerts Read</button>
        </div>
      </div>
      <div class="toolbar">
        <button class="primary" data-jump="courses">+ New Course</button>
        <button data-jump="lessons">+ Add Lesson</button>
        <button data-jump="classes">+ Schedule Class</button>
        <button data-jump="assignments">+ Create Assignment</button>
        <button data-jump="students">Students</button>
        <button data-jump="reports">Reports</button>
        <a class="btn-link" href="/rule-builder">Rule Builder ↗</a>
        <a class="btn-link" href="/strategy-builder">Strategy Builder ↗</a>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Today's Schedule</h2><button class="sm" data-jump="classes">Full Calendar</button></div>
        <div class="list-stack">
          ${state.classes.filter((c) => c.status !== "Completed").map((c) => `
            <div class="list-item">
              <div><strong>${esc(c.title)}</strong><div class="muted">${esc(c.date)} ${esc(c.start)}–${esc(c.end)} · ${esc(c.course)}</div></div>
              <div class="list-item-actions">
                <span class="badge ${badgeClass(c.status)}">${esc(c.status)}</span>
                <button class="sm primary" data-join-cls="${esc(c.id)}">${c.status === "Live" ? "Join Live" : "Open"}</button>
              </div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Course Performance &amp; Monthly Goals</h2></div>
        <div class="bar-chart">
          ${state.courses.filter((c) => c.enrolled > 0).map((c) => `
            <div class="bar-row"><strong>${esc(c.title)}</strong><div class="bar-track"><div class="bar-fill" style="width:${c.completion}%"></div></div><span>${c.completion}%</span></div>
          `).join("")}
        </div>
        <div class="muted">Goals: Published ${state.goals.coursesPublished.current}/${state.goals.coursesPublished.target} · Classes ${state.goals.classesHeld.current}/${state.goals.classesHeld.target} · Graded ${state.goals.workGraded.current}/${state.goals.workGraded.target}</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Enrolment Trend (6 Months)</h2></div>
        <div class="bar-chart">
          ${state.enrolmentTrend.map((t) => `
            <div class="bar-row"><strong>${esc(t.month)}</strong><div class="bar-track"><div class="bar-fill" style="width:${Math.round((t.enrolled / maxTrend) * 100)}%"></div></div><span>${t.enrolled} / ${t.completed} done</span></div>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Pending Student Questions &amp; Alerts</h2></div>
        <div class="list-stack">
          ${state.studentQuestions.map((q) => `
            <div class="list-item">
              <div><strong>${esc(q.student)}</strong> <span class="badge ${badgeClass(q.status)}">${esc(q.status)}</span><div class="muted">${esc(q.question)}${q.reply ? ` · Reply: "${esc(q.reply)}"` : ""}</div></div>
              <div class="list-item-actions"><button class="sm" data-reply-q="${esc(q.id)}">Reply</button></div>
            </div>
          `).join("")}
          ${state.notifications.map((n) => `<div class="list-item"><div>${esc(n.text)}</div><div class="list-item-actions"><span class="badge ${n.read ? "info" : "warn"}">${n.read ? "Read" : "New"}</span></div></div>`).join("")}
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Recent Activity</h2></div>
      <div class="list-stack">
        ${state.recentActivity.map((a) => `<div class="list-item"><div>${esc(a)}</div><div class="list-item-actions"><span class="badge info">Logged</span></div></div>`).join("")}
      </div>
    </div>
  `;

  view.querySelectorAll("[data-jump]").forEach((b) => b.addEventListener("click", () => { currentSection = b.dataset.jump; render(); }));
  byId("help-btn").addEventListener("click", () => openModal("Trainer Help & Support", `<p>Need assistance with live classes, uploads, or student enrolments?</p><p class="muted">Support Desk: support@alphatrade.academy</p>`));
  byId("mark-notif-read").addEventListener("click", () => { state.notifications.forEach((n) => { n.read = true; }); save("All alerts marked as read."); });
  view.querySelectorAll("[data-join-cls]").forEach((b) => b.addEventListener("click", () => {
    currentSection = "classes";
    render();
    notify("Opened live class controls.");
  }));
  view.querySelectorAll("[data-reply-q]").forEach((b) => b.addEventListener("click", () => {
    const q = state.studentQuestions.find((x) => x.id === b.dataset.replyQ);
    if (!q) return;
    openModal(`Reply to ${q.student}`, `
      <p>${esc(q.question)}</p>
      <form id="q-reply-form" class="form-grid">
        <label class="field" style="grid-column:1/-1;">Your Reply <input name="reply" value="${esc(q.reply)}" required></label>
        <div class="form-actions"><button class="primary" type="submit">Send Reply</button></div>
      </form>
    `, (root) => {
      root.querySelector("#q-reply-form").addEventListener("submit", (e) => {
        e.preventDefault();
        q.reply = new FormData(e.target).get("reply");
        q.status = "Replied";
        modal.close();
        save(`Replied to ${q.student}`);
      });
    });
  }));
}

function renderHome() {
  view.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Academy Overview &amp; Bookshelf</h2></div>
        <p>${esc(state.home.overview)}</p>
        <div class="list-stack">
          ${state.home.categories.map((c) => `<div class="list-item"><div><strong>${esc(c.name)}</strong></div><div class="list-item-actions"><span class="badge good">${c.modules} modules · ${c.lessons} lessons</span></div></div>`).join("")}
        </div>
        <div class="toolbar"><strong>Bookshelf:</strong> ${state.home.books.map((b) => `<span class="badge">${esc(b)}</span>`).join("")}</div>
        <div class="toolbar">
          <a class="btn-link sm" href="/rule-builder">Rule Builder ↗</a>
          <a class="btn-link sm" href="/strategy-builder">Strategy Builder ↗</a>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Announcements &amp; Student Reviews</h2></div>
        <div class="list-stack">
          ${state.home.announcements.map((a) => `<div class="list-item"><div><strong>${esc(a.title)}</strong><div class="muted">${esc(a.date)} — ${esc(a.detail)}</div></div><div class="list-item-actions"><span class="badge info">Notice</span></div></div>`).join("")}
          ${state.home.reviews.map((r) => `<div class="list-item"><div><strong>${esc(r.student)}</strong> (${r.rating}/5 ★)<div class="muted">${esc(r.text)}</div></div><div class="list-item-actions"><span class="badge good">Review</span></div></div>`).join("")}
        </div>
      </div>
    </div>
  `;
}

function renderCourses() {
  const q = ui.courseSearch.toLowerCase();
  const list = state.courses.filter((c) =>
    (ui.courseStatus === "All" || c.status === ui.courseStatus) &&
    (ui.courseOwner === "All" || c.ownership === ui.courseOwner) &&
    (!q || c.title.toLowerCase().includes(q) || c.category.toLowerCase().includes(q))
  );
  const totalEnrolled = state.courses.reduce((s, c) => s + c.enrolled, 0);
  const activeWithEnrol = state.courses.filter((c) => c.enrolled > 0);
  const avgComp = activeWithEnrol.length ? Math.round(activeWithEnrol.reduce((s, c) => s + c.completion, 0) / activeWithEnrol.length) : 0;

  view.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">All Courses</span><span class="kpi-value">${state.courses.length}</span><span class="kpi-sub">${state.courses.filter((c) => c.status === "Published").length} published · ${state.courses.filter((c) => c.status === "Draft").length} draft</span></div>
      <div class="kpi"><span class="kpi-label">Pending Review</span><span class="kpi-value">${state.courses.filter((c) => c.status === "Pending").length}</span></div>
      <div class="kpi"><span class="kpi-label">Total Enrolments</span><span class="kpi-value">${totalEnrolled}</span></div>
      <div class="kpi"><span class="kpi-label">Avg Completion</span><span class="kpi-value">${avgComp}%</span></div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Create Course</h2></div>
      <form id="create-course-form" class="form-grid">
        <label class="field">Title <input name="title" required></label>
        <label class="field">Category <select name="category"><option>Price Action</option><option>Intraday Momentum</option><option>Options &amp; Hedging</option></select></label>
        <label class="field">Level <select name="level"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
        <label class="field">Tags <input name="tags" placeholder="nifty, breakout"></label>
        <label class="field" style="grid-column:1/-1;">Short Description <input name="description" required></label>
        <div class="form-actions"><button class="primary" type="submit">Create Course</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>My Courses (${list.length})</h2>
        <div class="toolbar">
          <input id="tc-search" placeholder="Search course title..." value="${esc(ui.courseSearch)}">
          <select id="tc-owner"><option>All</option><option>Created</option><option>Assigned</option></select>
          <select id="tc-status"><option>All</option><option>Published</option><option>Pending</option><option>Draft</option><option>Archived</option></select>
        </div>
      </div>
      <div class="list-stack">
        ${list.map((c) => `
          <div class="list-item">
            <div>
              <strong>${esc(c.title)}</strong> <span class="badge ${badgeClass(c.ownership)}">${esc(c.ownership)}</span> <span class="badge ${badgeClass(c.status)}">${esc(c.status)}</span>
              <div class="muted">${esc(c.category)} · ${esc(c.level)} · ${c.modules} modules, ${c.lessons} lessons · ${c.enrolled} enrolled (${c.completion}% avg)</div>
            </div>
            <div class="list-item-actions">
              <button class="sm" data-tc-prev="${esc(c.id)}">Preview</button>
              <button class="sm" data-tc-edit="${esc(c.id)}">Manage</button>
              <button class="sm" data-tc-pub="${esc(c.id)}">${c.status === "Published" ? "Archive" : "Publish"}</button>
              <button class="sm danger" data-tc-del="${esc(c.id)}">Delete</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  byId("tc-owner").value = ui.courseOwner;
  byId("tc-status").value = ui.courseStatus;
  byId("tc-search").addEventListener("input", (e) => { ui.courseSearch = e.target.value; renderCourses(); });
  byId("tc-owner").addEventListener("change", (e) => { ui.courseOwner = e.target.value; renderCourses(); });
  byId("tc-status").addEventListener("change", (e) => { ui.courseStatus = e.target.value; renderCourses(); });

  byId("create-course-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.courses.unshift({
      id: "CRS-" + Date.now().toString().slice(-2),
      title: d.get("title"), category: d.get("category"), level: d.get("level"),
      ownership: "Created", status: "Draft", modules: 1, lessons: 0, enrolled: 0, completion: 0,
      tags: String(d.get("tags")).split(",").map((x) => x.trim()).filter(Boolean),
      description: d.get("description"),
    });
    save(`Created course "${d.get("title")}"`);
  });

  view.querySelectorAll("[data-tc-prev]").forEach((b) => b.addEventListener("click", () => {
    const c = state.courses.find((x) => x.id === b.dataset.tcPrev);
    if (c) openModal(`Course Preview — ${c.title}`, `<p><strong>Level:</strong> ${esc(c.level)} · <strong>Category:</strong> ${esc(c.category)}</p><p>${esc(c.description)}</p><p class="muted">${c.modules} modules · ${c.lessons} lessons · Tags: ${esc(c.tags.join(", "))}</p>`);
  }));
  view.querySelectorAll("[data-tc-edit]").forEach((b) => b.addEventListener("click", () => {
    const c = state.courses.find((x) => x.id === b.dataset.tcEdit);
    if (!c) return;
    openModal(`Manage Course — ${c.title}`, `
      <form id="tc-edit-form" class="form-grid">
        <label class="field">Title <input name="title" value="${esc(c.title)}" required></label>
        <label class="field">Level <select name="level"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
        <label class="field">Modules <input type="number" name="modules" value="${c.modules}" min="1"></label>
        <label class="field">Tags <input name="tags" value="${esc(c.tags.join(", "))}"></label>
        <label class="field" style="grid-column:1/-1;">Description <input name="description" value="${esc(c.description)}"></label>
        <div class="form-actions"><button class="primary" type="submit">Save Course</button></div>
      </form>
    `, (root) => {
      root.querySelector('[name="level"]').value = c.level;
      root.querySelector("#tc-edit-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const d = new FormData(e.target);
        c.title = d.get("title");
        c.level = d.get("level");
        c.modules = Number(d.get("modules"));
        c.tags = String(d.get("tags")).split(",").map((x) => x.trim()).filter(Boolean);
        c.description = d.get("description");
        modal.close();
        save(`Updated "${c.title}"`);
      });
    });
  }));
  view.querySelectorAll("[data-tc-pub]").forEach((b) => b.addEventListener("click", () => {
    const c = state.courses.find((x) => x.id === b.dataset.tcPub);
    if (c) { c.status = c.status === "Published" ? "Archived" : "Published"; save(`${c.title} -> ${c.status}`); }
  }));
  view.querySelectorAll("[data-tc-del]").forEach((b) => b.addEventListener("click", () => {
    state.courses = state.courses.filter((x) => x.id !== b.dataset.tcDel);
    save("Course deleted.");
  }));
}

function renderLessons() {
  const list = state.lessons.filter((l) => ui.lessonCourse === "All" || l.course === ui.lessonCourse);
  view.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>Lesson Editor &amp; Attachments</h2></div>
      <form id="add-les-form" class="form-grid">
        <label class="field">Course <select name="course">${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select></label>
        <label class="field">Module <input name="module" value="Module 1: Fundamentals" required></label>
        <label class="field">Lesson Title <input name="title" required></label>
        <label class="field">Type <select name="type"><option>Video</option><option>Article</option><option>PDF</option><option>Quiz</option></select></label>
        <label class="field">Duration <input name="duration" value="20 min" required></label>
        <label class="field">Difficulty <select name="difficulty"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
        <label class="field">Attachment File <input name="attachment" placeholder="e.g. Worksheet.pdf"></label>
        <label class="field">Save Action <select name="status"><option>Draft</option><option>Pending Review</option><option>Published</option></select></label>
        <label class="check-row"><input type="checkbox" name="mandatory" checked> Mandatory Lesson</label>
        <label class="check-row"><input type="checkbox" name="freePreview"> Free Preview</label>
        <label class="check-row"><input type="checkbox" name="downloads" checked> Allow Downloads</label>
        <label class="check-row"><input type="checkbox" name="comments" checked> Allow Comments</label>
        <div class="form-actions"><button class="primary" type="submit">Save Lesson</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Lessons (${list.length})</h2>
        <select id="les-course-filter"><option>All</option>${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select>
      </div>
      <div class="list-stack">
        ${list.map((l, idx) => `
          <div class="list-item">
            <div>
              <strong>${esc(l.title)}</strong> <span class="badge ${badgeClass(l.status)}">${esc(l.status)}</span>
              <div class="muted">${esc(l.course)} · ${esc(l.module)} · ${esc(l.type)} (${esc(l.duration)}) · ${l.views} views, ${l.completions} completions</div>
              <div class="muted">Files: ${esc(l.attachments.join(", ") || "None")} · ${l.mandatory ? "Mandatory" : "Optional"} · ${l.downloads ? "Downloads On" : "No Download"}</div>
            </div>
            <div class="list-item-actions">
              <button class="sm" data-tl-up="${idx}" ${idx === 0 ? "disabled" : ""}>↑</button>
              <button class="sm" data-tl-dn="${idx}" ${idx === list.length - 1 ? "disabled" : ""}>↓</button>
              <button class="sm" data-tl-prev="${esc(l.id)}">Preview</button>
              <button class="sm" data-tl-pub="${esc(l.id)}">${l.status === "Published" ? "Draft" : "Publish"}</button>
              <button class="sm danger" data-tl-del="${esc(l.id)}">Delete</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  byId("les-course-filter").value = ui.lessonCourse;
  byId("les-course-filter").addEventListener("change", (e) => { ui.lessonCourse = e.target.value; renderLessons(); });
  byId("add-les-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const att = String(d.get("attachment") || "").trim();
    state.lessons.unshift({
      id: "LES-" + Date.now().toString().slice(-3),
      course: d.get("course"), module: d.get("module"), title: d.get("title"),
      type: d.get("type"), duration: d.get("duration"), difficulty: d.get("difficulty"),
      status: d.get("status"), mandatory: d.get("mandatory") === "on",
      freePreview: d.get("freePreview") === "on", downloads: d.get("downloads") === "on",
      comments: d.get("comments") === "on", views: 0, completions: 0,
      attachments: att ? [`${att} (1.1 MB)`] : [],
    });
    save(`Saved lesson "${d.get("title")}"`);
  });
  view.querySelectorAll("[data-tl-up]").forEach((b) => b.addEventListener("click", () => {
    const i = Number(b.dataset.tlUp);
    [state.lessons[i - 1], state.lessons[i]] = [state.lessons[i], state.lessons[i - 1]];
    save("Lesson order updated.");
  }));
  view.querySelectorAll("[data-tl-dn]").forEach((b) => b.addEventListener("click", () => {
    const i = Number(b.dataset.tlDn);
    [state.lessons[i + 1], state.lessons[i]] = [state.lessons[i], state.lessons[i + 1]];
    save("Lesson order updated.");
  }));
  view.querySelectorAll("[data-tl-prev]").forEach((b) => b.addEventListener("click", () => {
    const l = state.lessons.find((x) => x.id === b.dataset.tlPrev);
    if (l) openModal(`Lesson Preview — ${l.title}`, `<p><strong>Type:</strong> ${esc(l.type)} · <strong>Duration:</strong> ${esc(l.duration)} · <strong>Difficulty:</strong> ${esc(l.difficulty)}</p><p class="muted">Free preview: ${l.freePreview ? "Yes" : "No"} · Comments: ${l.comments ? "On" : "Off"}</p><p>Attachments: ${esc(l.attachments.join(", ") || "None")}</p>`);
  }));
  view.querySelectorAll("[data-tl-pub]").forEach((b) => b.addEventListener("click", () => {
    const l = state.lessons.find((x) => x.id === b.dataset.tlPub);
    if (l) { l.status = l.status === "Published" ? "Draft" : "Published"; save(`Lesson "${l.title}" -> ${l.status}`); }
  }));
  view.querySelectorAll("[data-tl-del]").forEach((b) => b.addEventListener("click", () => {
    state.lessons = state.lessons.filter((x) => x.id !== b.dataset.tlDel);
    save("Lesson deleted.");
  }));
}

function renderStrategies() {
  const liveRules = workspaceData.rules.filter((r) => !r.archived);
  const liveStrategies = workspaceData.strategies || [];

  view.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">Conditions</span><span class="kpi-value">${state.conditions.length}</span></div>
      <div class="kpi"><span class="kpi-label">Workspace Rules</span><span class="kpi-value">${liveRules.length}</span></div>
      <div class="kpi"><span class="kpi-label">Saved Strategies</span><span class="kpi-value">${liveStrategies.length}</span></div>
      <div class="kpi"><span class="kpi-label">Strategy Packs</span><span class="kpi-value">${state.strategyPacks.length}</span></div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Connected Rule Builder &amp; Strategy Studio</h2>
        <div class="toolbar">
          <a class="btn-link primary" href="/rule-builder">Open Rule Builder ↗</a>
          <a class="btn-link primary" href="/strategy-builder">Open Strategy Builder ↗</a>
        </div>
      </div>
      <div class="grid-2">
        <div class="list-stack">
          <strong>Published &amp; Draft Rules (${liveRules.length})</strong>
          ${liveRules.slice(0, 4).map((r) => `
            <div class="list-item">
              <div><strong>${esc(r.title)}</strong> <span class="badge ${badgeClass(r.state)}">${esc(r.state)}</span><div class="muted">Rev ${r.revision} · Join: ${esc(r.join)}</div></div>
              <div class="list-item-actions"><a class="btn-link sm" href="/rule-builder">Open</a></div>
            </div>
          `).join("") || '<p class="muted">Create rules in Rule Builder.</p>'}
        </div>
        <div class="list-stack">
          <strong>Your Saved Strategies (${liveStrategies.length})</strong>
          ${liveStrategies.slice(0, 4).map((s) => `
            <div class="list-item">
              <div><strong>${esc(s.config?.title || "Untitled")}</strong> <span class="badge good">${esc(s.config?.direction || "")}</span><div class="muted">${esc(s.config?.timeframe || "")} · Stop ${esc(s.config?.stop)}% / Target ${esc(s.config?.target)}%</div></div>
              <div class="list-item-actions"><a class="btn-link sm" href="/strategy-builder">Open</a></div>
            </div>
          `).join("") || '<p class="muted">No saved strategies yet — launch Strategy Builder to create one.</p>'}
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Condition Library (Temp Demo)</h2></div>
      <form id="cnd-form" class="form-grid">
        <label class="field">Condition Name <input name="name" required></label>
        <label class="field">Category <select name="category"><option>Price Gap</option><option>Order Block</option><option>Candle Pattern</option><option>Liquidity</option><option>Volume</option></select></label>
        <label class="field">Timeframe <select name="timeframe"><option>1 min</option><option>5 min</option><option>15 min</option></select></label>
        <label class="field">Lookback Bars <input type="number" name="lookback" value="20"></label>
        <div class="form-actions"><button class="primary" type="submit">Add Condition</button></div>
      </form>
      <div class="list-stack">
        ${state.conditions.map((c) => `
          <div class="list-item">
            <div><strong>${esc(c.name)}</strong> <span class="badge info">${esc(c.category)}</span><div class="muted">${esc(c.timeframe)} · Lookback ${c.lookback} · Tolerance ${esc(c.tolerance)} · Quality: ${esc(c.quality)}</div></div>
            <div class="list-item-actions">
              <button class="sm" data-cnd-test="${esc(c.id)}">Test Condition</button>
              <button class="sm danger" data-cnd-del="${esc(c.id)}">Delete</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  byId("cnd-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.conditions.unshift({ id: "CND-" + Date.now().toString().slice(-3), name: d.get("name"), category: d.get("category"), timeframe: d.get("timeframe"), lookback: Number(d.get("lookback")), tolerance: "0.1%", minTouches: 1, quality: "High" });
    save("Condition saved.");
  });
  view.querySelectorAll("[data-cnd-test]").forEach((b) => b.addEventListener("click", () => notify("Condition triggered on 4/6 sample bars (temp test).")));
  view.querySelectorAll("[data-cnd-del]").forEach((b) => b.addEventListener("click", () => {
    state.conditions = state.conditions.filter((x) => x.id !== b.dataset.cndDel);
    save("Condition removed.");
  }));
}

function renderStudents() {
  const q = ui.studentSearch.toLowerCase();
  const list = state.students.filter((s) =>
    (ui.studentCourse === "All" || s.course === ui.studentCourse) &&
    (ui.studentStatus === "All" || s.status === ui.studentStatus) &&
    (ui.studentBatch === "All" || s.batch === ui.studentBatch) &&
    (!q || s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q) || s.phone.includes(q))
  );

  view.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">All Students</span><span class="kpi-value">${state.students.length}</span></div>
      <div class="kpi"><span class="kpi-label">Active</span><span class="kpi-value">${state.students.filter((s) => s.status === "Active").length}</span></div>
      <div class="kpi"><span class="kpi-label">Inactive / Blocked</span><span class="kpi-value">${state.students.filter((s) => s.status !== "Active").length}</span></div>
      <div class="kpi"><span class="kpi-label">Batches</span><span class="kpi-value">${state.batches.length}</span></div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Add Student / Batch Management</h2></div>
      <form id="add-ts-form" class="form-grid">
        <label class="field">Name <input name="name" required></label>
        <label class="field">Email <input name="email" type="email" required></label>
        <label class="field">Phone <input name="phone" value="+91 98000 00000"></label>
        <label class="field">Course <select name="course">${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select></label>
        <label class="field">Batch <select name="batch">${state.batches.map((b) => `<option>${esc(b.name)}</option>`).join("")}</select></label>
        <div class="form-actions">
          <button id="bulk-add-stu" type="button" class="sm">Bulk Add (Temp)</button>
          <button class="primary" type="submit">Add Student</button>
        </div>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Student Directory (${list.length})</h2>
        <div class="toolbar">
          <input id="ts-search" placeholder="Search name, email, phone..." value="${esc(ui.studentSearch)}">
          <select id="ts-course"><option>All</option>${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select>
          <select id="ts-batch"><option>All</option>${state.batches.map((b) => `<option>${esc(b.name)}</option>`).join("")}</select>
          <select id="ts-status"><option>All</option><option>Active</option><option>Inactive</option><option>Blocked</option></select>
          <button id="ts-msg" type="button" class="sm">Message Filtered</button>
          <button id="ts-export" type="button" class="sm">Export CSV</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>Student</th><th>Course / Batch</th><th>Progress</th><th>Score / Att.</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${list.map((s) => `
              <tr>
                <td><strong>${esc(s.id)}</strong></td>
                <td>${esc(s.name)}<div class="muted">${esc(s.email)}</div></td>
                <td>${esc(s.course)}<div class="muted">${esc(s.batch)}</div></td>
                <td>${s.progress}%</td>
                <td>${s.avgScore}% · ${s.attendance}% att.</td>
                <td><span class="badge ${badgeClass(s.status)}">${esc(s.status)}</span></td>
                <td class="actions-cell">
                  <div class="toolbar">
                    <button class="sm" data-ts-prof="${esc(s.id)}">Profile</button>
                    <button class="sm" data-ts-blk="${esc(s.id)}">${s.status === "Blocked" ? "Restore" : "Block"}</button>
                  </div>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  byId("ts-course").value = ui.studentCourse;
  byId("ts-batch").value = ui.studentBatch;
  byId("ts-status").value = ui.studentStatus;
  byId("ts-search").addEventListener("input", (e) => { ui.studentSearch = e.target.value; renderStudents(); });
  byId("ts-course").addEventListener("change", (e) => { ui.studentCourse = e.target.value; renderStudents(); });
  byId("ts-batch").addEventListener("change", (e) => { ui.studentBatch = e.target.value; renderStudents(); });
  byId("ts-status").addEventListener("change", (e) => { ui.studentStatus = e.target.value; renderStudents(); });
  byId("ts-export").addEventListener("click", () => downloadCsv("students_progress.csv", [["ID", "Name", "Email", "Course", "Batch", "Progress%", "Attendance%", "AvgScore%", "Status"], ...list.map((s) => [s.id, s.name, s.email, s.course, s.batch, s.progress, s.attendance, s.avgScore, s.status])]));
  byId("ts-msg").addEventListener("click", () => notify(`Emailed ${list.length} student(s) (temp).`));
  byId("bulk-add-stu").addEventListener("click", () => {
    state.students.unshift({ id: "STU-" + Date.now().toString().slice(-3), name: "Batch Learner " + (state.students.length + 1), email: `batch${state.students.length + 1}@example.com`, phone: "+91 98100 00000", course: state.courses[0].title, batch: "Batch A", progress: 0, status: "Active", joined: "2026-12-30", lastLogin: "—", attendance: 100, avgScore: 0, watched: 0, comments: 0, certificates: 0 });
    save("Bulk add created 1 temp student.");
  });
  byId("add-ts-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.students.unshift({ id: "STU-" + Date.now().toString().slice(-3), name: d.get("name"), email: d.get("email"), phone: d.get("phone"), course: d.get("course"), batch: d.get("batch"), progress: 0, status: "Active", joined: "2026-12-30", lastLogin: "2026-12-30", attendance: 100, avgScore: 0, watched: 0, comments: 0, certificates: 0 });
    save(`Added ${d.get("name")}`);
  });
  view.querySelectorAll("[data-ts-prof]").forEach((b) => b.addEventListener("click", () => {
    const s = state.students.find((x) => x.id === b.dataset.tsProf);
    if (s) openModal(`Student Profile — ${s.name}`, `<p><strong>ID:</strong> ${esc(s.id)} · <strong>Joined:</strong> ${esc(s.joined)} · <strong>Last Login:</strong> ${esc(s.lastLogin)}</p><p><strong>Course:</strong> ${esc(s.course)} (${esc(s.batch)})</p><p><strong>Engagement:</strong> ${s.watched} lessons watched · ${s.comments} comments · ${s.certificates} certificate(s)</p>`);
  }));
  view.querySelectorAll("[data-ts-blk]").forEach((b) => b.addEventListener("click", () => {
    const s = state.students.find((x) => x.id === b.dataset.tsBlk);
    if (s) { s.status = s.status === "Blocked" ? "Active" : "Blocked"; save(`${s.name} -> ${s.status}`); }
  }));
}

function renderClasses() {
  view.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">Total Classes</span><span class="kpi-value">${state.classes.length}</span></div>
      <div class="kpi"><span class="kpi-label">Live Now</span><span class="kpi-value">${state.classes.filter((c) => c.status === "Live").length}</span></div>
      <div class="kpi"><span class="kpi-label">Upcoming</span><span class="kpi-value">${state.classes.filter((c) => c.status === "Upcoming").length}</span></div>
      <div class="kpi"><span class="kpi-label">Availability</span><span class="kpi-value" style="font-size:1rem;">${esc(state.trainer.availability)}</span></div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Create / Schedule Class</h2></div>
      <form id="tc-cls-form" class="form-grid">
        <label class="field">Class Title <input name="title" required></label>
        <label class="field">Course <select name="course">${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select></label>
        <label class="field">Format <select name="format"><option>Online</option><option>In-person</option><option>Hybrid</option></select></label>
        <label class="field">Date <input type="date" name="date" value="2027-01-02" required></label>
        <label class="field">Start <input name="start" value="19:00" required></label>
        <label class="field">End <input name="end" value="20:00" required></label>
        <label class="field" style="grid-column:1/-1;">Meeting Link <input name="link" value="https://meet.google.com/new-class-room" required></label>
        <div class="form-actions"><button class="primary" type="submit">Schedule Class</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header"><h2>Class Schedule, Live Controls &amp; Recordings</h2></div>
      <div class="list-stack">
        ${state.classes.map((c) => `
          <div class="list-item">
            <div>
              <strong>${esc(c.title)}</strong> <span class="badge ${badgeClass(c.status)}">${esc(c.status)}</span> <span class="badge info">${esc(c.format)}</span>
              <div class="muted">${esc(c.date)} ${esc(c.start)}–${esc(c.end)} · ${esc(c.course)} · Attendees: ${c.attendees.length}</div>
            </div>
            <div class="list-item-actions">
              <button class="sm primary" data-cl-live="${esc(c.id)}">${c.status === "Live" ? "Live Controls" : c.status === "Upcoming" ? "Start Live Now" : "Recording"}</button>
              <button class="sm" data-cl-inv="${esc(c.id)}">Invite Students</button>
              <button class="sm danger" data-cl-del="${esc(c.id)}">Delete</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  byId("tc-cls-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.classes.unshift({ id: "CLS-" + Date.now().toString().slice(-3), title: d.get("title"), course: d.get("course"), module: "Module 1", batch: "Batch A", format: d.get("format"), date: d.get("date"), start: d.get("start"), end: d.get("end"), link: d.get("link"), status: "Upcoming", attendees: [], recording: true, cam: true, mic: true, screen: false, chat: true, hands: 0 });
    save("Class scheduled.");
  });
  view.querySelectorAll("[data-cl-inv]").forEach((b) => b.addEventListener("click", () => notify("Class joining link sent to enrolled students.")));
  view.querySelectorAll("[data-cl-del]").forEach((b) => b.addEventListener("click", () => {
    state.classes = state.classes.filter((x) => x.id !== b.dataset.clDel);
    save("Class removed.");
  }));
  view.querySelectorAll("[data-cl-live]").forEach((b) => b.addEventListener("click", () => {
    const c = state.classes.find((x) => x.id === b.dataset.clLive);
    if (!c) return;
    if (c.status === "Upcoming") { c.status = "Live"; save(`Started live class "${c.title}"`); return; }
    if (c.status === "Completed") { openModal(`Recording & Report — ${c.title}`, `<p>Participants: ${esc(c.attendees.join(", ") || "None")}</p><p class="muted">Recording saved and ready for student playback.</p>`); return; }
    openModal(`Live Controls — ${c.title}`, `
      <p><strong>Meeting Link:</strong> ${esc(c.link)}</p>
      <p>Camera: ${c.cam ? "On" : "Off"} · Mic: ${c.mic ? "On" : "Off"} · Screen: ${c.screen ? "Sharing" : "Off"} · Raised Hands: ${c.hands}</p>
      <p><strong>Attendees (${c.attendees.length}):</strong> ${esc(c.attendees.join(", "))}</p>
      <div class="toolbar">
        <button class="sm" id="lc-rec">${c.recording ? "Stop Recording" : "Record Session"}</button>
        <button class="sm danger" id="lc-end">End Live Session</button>
      </div>
    `, (root) => {
      root.querySelector("#lc-rec").addEventListener("click", () => { c.recording = !c.recording; modal.close(); save(`Recording ${c.recording ? "started" : "stopped"}.`); });
      root.querySelector("#lc-end").addEventListener("click", () => { c.status = "Completed"; modal.close(); save(`Ended live session "${c.title}"`); });
    });
  }));
}

function renderAssignments() {
  const list = state.assignments.filter((a) =>
    (ui.assignCourse === "All" || a.course === ui.assignCourse) &&
    (ui.assignType === "All" || a.type === ui.assignType) &&
    (!ui.assignSearch || a.title.toLowerCase().includes(ui.assignSearch.toLowerCase()))
  );

  view.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>Create Assignment</h2><span class="badge info">Accepts Excel (.xlsx/.xls) &amp; CSV (.csv)</span></div>
      <form id="ta-form" class="form-grid">
        <label class="field">Title <input name="title" required></label>
        <label class="field">Course <select name="course">${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select></label>
        <label class="field">Type <select name="type"><option>Practice</option><option>Quiz</option><option>Case Study</option><option>Project</option><option>Workbook</option></select></label>
        <label class="field">Max Marks <input type="number" name="marks" value="50" required></label>
        <label class="field">Due Date <input type="date" name="due" value="2027-01-12" required></label>
        <label class="field">Upload CSV / Excel File <input type="file" name="dataFile" accept=".csv,.xlsx,.xls"></label>
        <label class="check-row"><input type="checkbox" name="resubmission" checked> Allow Resubmission</label>
        <label class="check-row"><input type="checkbox" name="autoGrade"> Auto-Grade Quiz</label>
        <div class="form-actions"><button class="primary" type="submit">Save Assignment</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Assignments &amp; Grading (${list.length})</h2>
        <div class="toolbar">
          <input id="ta-search" placeholder="Search assignment..." value="${esc(ui.assignSearch)}">
          <select id="ta-course"><option>All</option>${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select>
          <select id="ta-type"><option>All</option><option>Practice</option><option>Quiz</option><option>Case Study</option><option>Project</option><option>Workbook</option></select>
          <button id="ta-export" class="sm">Export Scores</button>
        </div>
      </div>
      <div class="list-stack">
        ${list.map((a) => `
          <div class="list-item">
            <div><strong>${esc(a.title)}</strong> <span class="badge info">${esc(a.type)}</span> <span class="badge ${badgeClass(a.status)}">${esc(a.status)}</span><div class="muted">${esc(a.course)} · Max ${a.marks} marks · Due ${esc(a.due)} · ${a.submitted} submitted / ${a.pending} pending${a.file ? ` · File: ${esc(a.file)}` : ""}</div></div>
            <div class="list-item-actions">
              <button class="sm primary" data-ta-eval="${esc(a.id)}">Evaluate Submissions</button>
              <button class="sm danger" data-ta-del="${esc(a.id)}">Delete</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  byId("ta-course").value = ui.assignCourse;
  byId("ta-type").value = ui.assignType;
  byId("ta-search").addEventListener("input", (e) => { ui.assignSearch = e.target.value; renderAssignments(); });
  byId("ta-course").addEventListener("change", (e) => { ui.assignCourse = e.target.value; renderAssignments(); });
  byId("ta-type").addEventListener("change", (e) => { ui.assignType = e.target.value; renderAssignments(); });
  byId("ta-export").addEventListener("click", () => downloadCsv("assignment_scores.csv", [["Student", "File", "Marks", "Grade", "Status"], ...state.submissions.map((s) => [s.student, s.file, s.marks ?? "", s.grade, s.status])]));
  byId("ta-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const file = d.get("dataFile");
    const fileName = file && file.name ? file.name : "";
    state.assignments.unshift({ id: "ASG-" + Date.now().toString().slice(-3), title: d.get("title"), course: d.get("course"), module: "Module 1", type: d.get("type"), marks: Number(d.get("marks")), due: d.get("due"), status: "Published", resubmission: d.get("resubmission") === "on", releaseAnswers: true, autoGrade: d.get("autoGrade") === "on", submitted: 0, pending: 20, missing: 0, file: fileName });
    save(fileName ? `Assignment created with ${fileName}.` : "Assignment created.");
  });
  view.querySelectorAll("[data-ta-del]").forEach((b) => b.addEventListener("click", () => {
    state.assignments = state.assignments.filter((x) => x.id !== b.dataset.taDel);
    save("Assignment removed.");
  }));
  view.querySelectorAll("[data-ta-eval]").forEach((b) => b.addEventListener("click", () => {
    const subs = state.submissions.filter((s) => s.assignmentId === b.dataset.taEval);
    openModal("Evaluate Student Submissions", subs.map((s) => `
      <div class="list-item">
        <div><strong>${esc(s.student)}</strong> <span class="badge ${badgeClass(s.status)}">${esc(s.status)}</span><div class="muted">File: ${esc(s.file)} · ${s.marks !== null ? `${s.marks} marks (${s.grade})` : "Not graded"}</div></div>
        <div class="list-item-actions"><button class="sm primary" data-grade-sub="${esc(s.id)}">Grade 45/50 (A)</button></div>
      </div>
    `).join("") || '<p class="muted">No submissions yet.</p>', (root) => {
      root.querySelectorAll("[data-grade-sub]").forEach((gb) => gb.addEventListener("click", () => {
        const sub = state.submissions.find((x) => x.id === gb.dataset.gradeSub);
        if (sub) { sub.marks = 45; sub.grade = "A"; sub.status = "Graded"; sub.feedback = "Well done."; modal.close(); save(`Graded ${sub.student}`); }
      }));
    });
  }));
}

function renderReports() {
  const rows = state.courses.filter((c) => ui.reportCourse === "All" || c.title === ui.reportCourse);
  view.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h2>Course Performance &amp; Analytics</h2>
        <div class="toolbar">
          <select id="tr-course"><option>All</option>${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select>
          <button id="tr-csv" class="primary sm">Export Excel / CSV</button>
          <button id="tr-pdf" class="sm">Export PDF</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Course</th><th>Ownership</th><th>Enrolled</th><th>Completion %</th><th>Status</th></tr></thead>
          <tbody>
            ${rows.map((c) => `<tr><td><strong>${esc(c.title)}</strong></td><td>${esc(c.ownership)}</td><td>${c.enrolled}</td><td>${c.completion}%</td><td><span class="badge ${badgeClass(c.status)}">${esc(c.status)}</span></td></tr>`).join("")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Learning Progress Distribution</h2></div>
        <div class="bar-chart">
          ${state.students.map((s) => `<div class="bar-row"><strong>${esc(s.name)}</strong><div class="bar-track"><div class="bar-fill" style="width:${s.progress}%"></div></div><span>${s.progress}%</span></div>`).join("")}
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h2>Actionable Insights</h2></div>
        <div class="list-stack">
          <div class="list-item"><div><strong>Low Completion Alert</strong><div class="muted">Rohan Das is at 42% completion and 64% attendance.</div></div><div class="list-item-actions"><span class="badge warn">Follow Up</span></div></div>
          <div class="list-item"><div><strong>Pending Grading</strong><div class="muted">1 submission awaiting marks in Spot 5 Breakout Candles.</div></div><div class="list-item-actions"><span class="badge info">Review</span></div></div>
        </div>
      </div>
    </div>
  `;
  byId("tr-course").value = ui.reportCourse;
  byId("tr-course").addEventListener("change", (e) => { ui.reportCourse = e.target.value; renderReports(); });
  byId("tr-csv").addEventListener("click", () => downloadCsv("trainer_report.csv", [["Course", "Ownership", "Enrolled", "Completion%", "Status"], ...rows.map((c) => [c.title, c.ownership, c.enrolled, c.completion, c.status])]));
  byId("tr-pdf").addEventListener("click", () => window.print());
}

function renderProfile() {
  const t = state.trainer;
  view.innerHTML = `
    <div class="grid-2">
      <form id="tp-form" class="card">
        <div class="card-header"><h2>Trainer Profile (${esc(t.id)})</h2></div>
        <label class="field">Full Name <input name="name" value="${esc(t.name)}" required></label>
        <label class="field">Display Name <input name="displayName" value="${esc(t.displayName)}" required></label>
        <label class="field">Location <input name="location" value="${esc(t.location)}"></label>
        <label class="field">Languages <input name="languages" value="${esc(t.languages)}"></label>
        <label class="field">Availability <input name="availability" value="${esc(t.availability)}"></label>
        <label class="field">Portfolio Link <input name="portfolio" value="${esc(t.portfolio)}"></label>
        <label class="field" style="grid-column:1/-1;">About Me <input name="about" value="${esc(t.about)}"></label>
        <label class="field" style="grid-column:1/-1;">Professional Summary <input name="summary" value="${esc(t.summary)}"></label>
        <label class="check-row"><input type="checkbox" name="twoFactor" ${t.twoFactor ? "checked" : ""}> Enable Two-Factor Sign-In (2FA)</label>
        <div class="form-actions"><button class="primary" type="submit">Save Profile</button></div>
      </form>

      <div class="card">
        <div class="card-header"><h2>Credentials, Security &amp; Sharing</h2></div>
        <div class="list-stack">
          <div class="list-item"><div><strong>Expertise</strong><div class="muted">${esc(t.expertise.join(", "))}</div></div></div>
          <div class="list-item"><div><strong>Qualifications</strong><div class="muted">${esc(t.qualifications.join(" · "))}</div></div></div>
          <div class="list-item"><div><strong>Experience</strong><div class="muted">${esc(t.experience.join(" | "))}</div></div></div>
          <div class="list-item">
            <div><strong>Account Security &amp; Portfolio</strong><div class="muted">Joined: ${esc(t.joined)} · Status: ${esc(t.status)}</div></div>
            <div class="list-item-actions">
              <button id="tp-pw" class="sm">Change Password</button>
              <button id="tp-share" class="sm">Share Profile</button>
              <button id="tp-pdf" class="sm primary">Download PDF</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  byId("tp-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    Object.assign(state.trainer, {
      name: d.get("name"), displayName: d.get("displayName"), location: d.get("location"),
      languages: d.get("languages"), availability: d.get("availability"), portfolio: d.get("portfolio"),
      about: d.get("about"), summary: d.get("summary"), twoFactor: d.get("twoFactor") === "on",
    });
    save("Trainer profile saved.");
  });
  byId("tp-pw").addEventListener("click", () => notify("Password updated (temp preview)."));
  byId("tp-share").addEventListener("click", () => notify(`Copied public profile link: ${state.trainer.portfolio}`));
  byId("tp-pdf").addEventListener("click", () => window.print());
}

document.querySelectorAll(".nav-btn").forEach((b) => {
  b.addEventListener("click", () => { currentSection = b.dataset.section; render(); });
});
byId("reset-demo").addEventListener("click", () => { state = clone(INITIAL_TEACHER_DATA); save("Temporary trainer data reset."); });

updateChrome();
render();
hydrateWorkspace();
