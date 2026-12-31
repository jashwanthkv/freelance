import { INITIAL_STUDENT_DATA } from "./student-data.js?v=1";
import { mountLiveChart } from "./app.js?v=8";

const STORAGE_KEY = "alphatrade_student_temp_v1";
const byId = (id) => document.getElementById(id);
const view = byId("view");
const modal = byId("modal");
const modalTitle = byId("modal-title");
const modalBody = byId("modal-body");
const toastEl = byId("toast");

let state = loadState();
let workspaceData = { user: null, rules: [], strategies: [] };
let currentSection = "dashboard";
let activeChart = null;
let toastTimer;

const ui = {
  courseSearch: "", courseFilter: "All",
  activeCourseId: state.courses[0]?.id || "CRS-01",
  activeLessonId: "L-103",
  videoPlaying: false, videoTimeSec: 210, videoSpeed: "1x", captionsOn: true,
  matCourse: "All", matType: "All",
  calcCapital: 100000, calcRiskPct: 1, calcEntry: 1280, calcSl: 1264,
  classView: "list",
  simSymbol: "RELIANCE", simTf: "15m", simStrategy: "Opening Range Breakout", simTestResult: "",
  histSide: "All", histSegment: "All", histOutcome: "All", histSort: "date", histIndex: 0,
  verifyCertId: "",
};

function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return clone(INITIAL_STUDENT_DATA);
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

function inr(n) { return "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 }); }

function badgeClass(status) {
  const s = String(status).toLowerCase();
  if (["paid", "issued", "graded", "win", "live", "completed", "pro"].includes(s)) return "good";
  if (["pending", "upcoming", "free", "in progress"].includes(s)) return "warn";
  if (["loss", "locked", "overdue"].includes(s)) return "bad";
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
  byId("notif-badge").textContent = `${unread} Alert${unread === 1 ? "" : "s"}`;
  byId("plan-badge").textContent = `${state.student.plan} Plan`;
  byId("plan-badge").className = `badge ${state.student.plan === "Pro" ? "good" : "warn"}`;
  const name = workspaceData.user?.username || state.student.name;
  const initials = name.split(/\s+/).map((p) => p[0] || "").join("").slice(0, 2).toUpperCase() || "ST";
  byId("student-initials").textContent = initials;
  byId("student-badge").textContent = `${name} · ${state.student.id}`;
}

async function hydrateWorkspace() {
  try {
    const res = await fetch("/api/workspace", { cache: "no-store" });
    if (res.ok) {
      workspaceData = await res.json();
      updateChrome();
      if (currentSection === "simulator") render();
    }
  } catch {}
}

function allLessons() {
  const flat = [];
  for (const c of state.courses) {
    for (const m of c.modules) {
      for (const l of m.lessons) flat.push({ course: c, module: m, lesson: l });
    }
  }
  return flat;
}

function recalcCourseProgress(course) {
  const lessons = course.modules.flatMap((m) => m.lessons);
  if (!lessons.length) return;
  const done = lessons.filter((l) => l.completed).length;
  course.progress = Math.round((done / lessons.length) * 100);
  if (course.progress === 100 && !course.certificateEarned) {
    course.certificateEarned = true;
    state.certificates.unshift({ id: "CERT-2026-" + Date.now().toString().slice(-3), course: course.title, issuedOn: "2026-12-30", status: "Issued" });
  }
}

const META = {
  dashboard: ["Student Dashboard", "Course progress, upcoming classes, simulator results, payments, and alerts"],
  home: ["Academy Home & Book Stall", "Course catalogue, bookshelf, WhatsApp book ordering, announcements, and reviews"],
  courses: ["My Courses", "Course library, module outline, locked lessons, and progress"],
  learning: ["Learning Player", "Video controls, takeaways, personal notes, discussion, and lesson checklist"],
  materials: ["Learning Materials & Tools", "Downloadable PDFs, spreadsheets, templates, strategy packs, and position calculator"],
  classes: ["Class Schedule & Live Sessions", "Upcoming timetable, reminders, live class join, and recordings"],
  assignments: ["Assignments", "Pending tasks, submissions, resubmissions, quizzes, and released grades"],
  simulator: ["Trading Simulator", "Free vs Pro practice mode, backtest/forward test, and virtual order ticket"],
  history: ["Trading History", "Trade records, filters, win rate, profit factor, and trade-by-trade details"],
  progress: ["My Progress & Certificates", "Completion overview, earned certificates, PDF download, and ID verification"],
  payments: ["Payments & Plans", "Course fees, receipts, and Free vs Premium Pro upgrade"],
  profile: ["My Profile & Support", "Account settings, 2FA toggle, announcements, and help support"],
};

function render() {
  if (currentSection !== "simulator" && activeChart) {
    activeChart.destroy();
    activeChart = null;
  }
  const [title, subtitle] = META[currentSection] || ["Student Portal", ""];
  byId("page-title").textContent = title;
  byId("page-subtitle").textContent = subtitle;
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.setAttribute("aria-current", b.dataset.section === currentSection ? "page" : "false");
  });
  const map = {
    dashboard: renderDashboard, home: renderHome, courses: renderCourses, learning: renderLearning,
    materials: renderMaterials, classes: renderClasses, assignments: renderAssignments,
    simulator: renderSimulator, history: renderHistory, progress: renderProgress,
    payments: renderPayments, profile: renderProfile,
  };
  (map[currentSection] || renderDashboard)();
}

function renderDashboard() {
  const flat = allLessons();
  const doneCount = flat.filter((x) => x.lesson.completed).length;
  const totalCount = flat.length;
  const completedCourses = state.courses.filter((c) => c.progress === 100).length;
  const netPnl = state.tradeHistory.reduce((s, t) => s + t.pnl, 0);
  const wins = state.tradeHistory.filter((t) => t.pnl > 0).length;
  const winRate = state.tradeHistory.length ? Math.round((wins / state.tradeHistory.length) * 100) : 0;
  const pendingPay = state.payments.filter((p) => p.status === "Pending");
  const nextClass = state.classes.find((c) => c.status !== "Completed");

  view.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">Purchased Courses</span><span class="kpi-value">${state.courses.length}</span><span class="kpi-sub">${completedCourses} completed · ${state.courses.length - completedCourses} in progress</span></div>
      <div class="kpi"><span class="kpi-label">Lesson Progress</span><span class="kpi-value">${doneCount} / ${totalCount}</span><span class="kpi-sub">${totalCount - doneCount} remaining lessons</span></div>
      <div class="kpi"><span class="kpi-label">Simulator (${esc(state.student.plan)})</span><span class="kpi-value">${inr(netPnl)}</span><span class="kpi-sub">${state.tradeHistory.length} trades · ${winRate}% win rate</span></div>
      <div class="kpi"><span class="kpi-label">Payment Status</span><span class="kpi-value">${pendingPay.length ? `${pendingPay.length} Pending` : "All Paid"}</span><span class="kpi-sub">${pendingPay.length ? inr(pendingPay[0].amount) + " due" : "No dues"}</span></div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Continue Learning &amp; Shortcuts</h2>
        <button id="mark-notifs" class="sm">Mark Alerts Read</button>
      </div>
      <div class="toolbar">
        <button class="primary" id="dash-continue">Continue: Pin Bar &amp; Rejection Zones</button>
        <button data-jump="materials">Open Materials &amp; Calculator</button>
        <button data-jump="simulator">Practice Simulator</button>
        <button data-jump="assignments">Assignments</button>
        <a class="btn-link" href="/my-strategies">Strategy Builder ↗</a>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Upcoming Live Class</h2><button class="sm" data-jump="classes">Full Schedule</button></div>
        ${nextClass ? `
          <div class="list-item">
            <div><strong>${esc(nextClass.title)}</strong><div class="muted">${esc(nextClass.date)} ${esc(nextClass.start)}–${esc(nextClass.end)} · ${esc(nextClass.trainer)}</div></div>
            <div class="list-item-actions"><span class="badge ${badgeClass(nextClass.status)}">${esc(nextClass.status)}</span><button class="sm primary" data-jump="classes">${nextClass.status === "Live" ? "Join Class" : "Details"}</button></div>
          </div>
        ` : '<p class="muted">No upcoming classes.</p>'}
      </div>

      <div class="card">
        <div class="card-header"><h2>Notifications</h2></div>
        <div class="list-stack">
          ${state.notifications.map((n) => `<div class="list-item"><div>${esc(n.text)}</div><div class="list-item-actions"><span class="badge ${n.read ? "info" : "warn"}">${n.read ? "Read" : "Unread"}</span></div></div>`).join("")}
        </div>
      </div>
    </div>
  `;

  view.querySelectorAll("[data-jump]").forEach((b) => b.addEventListener("click", () => { currentSection = b.dataset.jump; render(); }));
  byId("dash-continue").addEventListener("click", () => { currentSection = "learning"; render(); });
  byId("mark-notifs").addEventListener("click", () => { state.notifications.forEach((n) => { n.read = true; }); save("All notifications marked read."); });
}

function renderHome() {
  view.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>Course Catalogue</h2><span class="muted">Compare modules, lessons, and fees</span></div>
      <div class="grid-3">
        ${state.catalogue.map((c) => `
          <div class="card" style="padding:14px;">
            <strong>${esc(c.title)}</strong>
            <div class="muted">${esc(c.category)} · ${c.modules} modules · ${c.lessons} lessons</div>
            <div><strong>${inr(c.fee)}</strong> <span class="badge ${c.enrolled ? "good" : "info"}">${c.enrolled ? "Enrolled" : "Available"}</span></div>
          </div>
        `).join("")}
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Book Stall &amp; Bookshelf</h2><span class="muted">Order books directly via WhatsApp</span></div>
      <div class="grid-3">
        ${state.books.map((b) => `
          <div class="card" style="padding:14px;">
            <div class="card-header" style="padding-bottom:6px;"><strong>${esc(b.title)}</strong><span class="badge good">${esc(b.tag)}</span></div>
            <div class="muted">${esc(b.author)} · ${esc(b.category)}</div>
            <div class="toolbar" style="justify-content:space-between;">
              <strong>${inr(b.price)}</strong>
              <button class="sm primary" data-buy-book="${esc(b.id)}">Buy on WhatsApp</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Announcements</h2></div>
        <div class="list-stack">
          ${state.announcements.map((a) => `<div class="list-item"><div><strong>${esc(a.title)}</strong><div class="muted">${esc(a.date)} — ${esc(a.detail)}</div></div><span class="badge info">Notice</span></div>`).join("")}
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h2>Student Reviews &amp; Certification Info</h2></div>
        <div class="list-stack">
          ${state.reviews.map((r) => `<div class="list-item"><div><strong>${esc(r.student)}</strong> (${r.rating}/5 ★)<div class="muted">${esc(r.text)}</div></div><span class="badge good">Review</span></div>`).join("")}
          <div class="list-item"><div><strong>Certification Criteria</strong><div class="muted">Complete 100% of mandatory lessons and pass module assignments.</div></div><span class="badge info">Guide</span></div>
        </div>
      </div>
    </div>
  `;

  view.querySelectorAll("[data-buy-book]").forEach((b) => b.addEventListener("click", () => {
    const book = state.books.find((x) => x.id === b.dataset.buyBook);
    if (!book) return;
    const msg = encodeURIComponent(`Hi AlphaTrade Academy, I want to order "${book.title}" (${inr(book.price)}). Student: ${state.student.name}`);
    openModal(`Order Book — ${book.title}`, `
      <p><strong>Price:</strong> ${inr(book.price)} · <strong>Author:</strong> ${esc(book.author)}</p>
      <p class="muted">Prefilled WhatsApp order message ready for academy team confirmation.</p>
      <div class="toolbar">
        <a class="btn-link primary" href="https://wa.me/?text=${msg}" target="_blank" rel="noopener noreferrer">Open WhatsApp Order ↗</a>
        <button class="sm" id="confirm-book-temp">Simulate Order Confirmation</button>
      </div>
    `, (root) => {
      root.querySelector("#confirm-book-temp").addEventListener("click", () => { modal.close(); notify(`Order confirmed for "${book.title}".`); });
    });
  }));
}

function renderCourses() {
  const q = ui.courseSearch.toLowerCase();
  const list = state.courses.filter((c) =>
    (ui.courseFilter === "All" || (ui.courseFilter === "Completed" ? c.progress === 100 : c.progress < 100)) &&
    (!q || c.title.toLowerCase().includes(q))
  );

  view.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h2>My Courses (${list.length})</h2>
        <div class="toolbar">
          <input id="mc-search" placeholder="Search enrolled courses..." value="${esc(ui.courseSearch)}">
          <select id="mc-filter"><option>All</option><option>In Progress</option><option>Completed</option></select>
        </div>
      </div>
      <div class="list-stack">
        ${list.map((c) => `
          <div class="card" style="padding:14px;">
            <div class="card-header">
              <div><strong>${esc(c.title)}</strong> <span class="badge ${c.progress === 100 ? "good" : "warn"}">${c.progress}%</span><div class="muted">${esc(c.category)} · ${esc(c.level)} · ${esc(c.duration)}</div></div>
              <div class="toolbar">
                ${c.certificateEarned ? `<button class="sm" data-jump="progress">View Certificate</button>` : ""}
                <button class="sm" data-jump="materials">Course Materials</button>
                <button class="sm primary" data-open-course="${esc(c.id)}">${c.progress === 100 ? "Rewatch" : "Continue Learning"}</button>
              </div>
            </div>
            <div class="list-stack">
              ${c.modules.map((m) => `
                <div class="muted"><strong>${esc(m.name)}</strong></div>
                ${m.lessons.map((l) => `
                  <div class="list-item">
                    <div>${l.locked ? "🔒 " : ""}${esc(l.title)} <span class="muted">(${esc(l.duration)})</span></div>
                    <div class="list-item-actions">
                      <span class="badge ${l.locked ? "bad" : l.completed ? "good" : "warn"}">${l.locked ? "Locked" : l.completed ? "Completed" : "Available"}</span>
                      ${!l.locked ? `<button class="sm" data-play-lesson="${esc(c.id)}:${esc(l.id)}">${l.completed ? "Rewatch" : "Open"}</button>` : ""}
                    </div>
                  </div>
                `).join("")}
              `).join("")}
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  byId("mc-filter").value = ui.courseFilter;
  byId("mc-search").addEventListener("input", (e) => { ui.courseSearch = e.target.value; renderCourses(); });
  byId("mc-filter").addEventListener("change", (e) => { ui.courseFilter = e.target.value; renderCourses(); });
  view.querySelectorAll("[data-jump]").forEach((b) => b.addEventListener("click", () => { currentSection = b.dataset.jump; render(); }));
  view.querySelectorAll("[data-open-course]").forEach((b) => b.addEventListener("click", () => {
    const c = state.courses.find((x) => x.id === b.dataset.openCourse);
    const first = c?.modules.flatMap((m) => m.lessons).find((l) => !l.completed && !l.locked) || c?.modules[0]?.lessons[0];
    if (c && first) { ui.activeCourseId = c.id; ui.activeLessonId = first.id; currentSection = "learning"; render(); }
  }));
  view.querySelectorAll("[data-play-lesson]").forEach((b) => b.addEventListener("click", () => {
    const [cid, lid] = b.dataset.playLesson.split(":");
    ui.activeCourseId = cid; ui.activeLessonId = lid; currentSection = "learning"; render();
  }));
}

function renderLearning() {
  const flat = allLessons().filter((x) => !x.lesson.locked);
  const idx = Math.max(0, flat.findIndex((x) => x.lesson.id === ui.activeLessonId));
  const current = flat[idx] || flat[0];
  if (!current) { view.innerHTML = '<div class="card"><p class="muted">No lessons available.</p></div>'; return; }
  const { course, module, lesson } = current;
  const mm = String(Math.floor(ui.videoTimeSec / 60)).padStart(2, "0");
  const ss = String(ui.videoTimeSec % 60).padStart(2, "0");

  view.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div><h2>${esc(lesson.title)}</h2><div class="muted">${esc(course.title)} · ${esc(module.name)} · ${esc(lesson.duration)}</div></div>
          <select id="lp-pick">${flat.map((x) => `<option value="${esc(x.lesson.id)}">${esc(x.lesson.title)}</option>`).join("")}</select>
        </div>
        <div style="background:#183b3c;color:#fff;border-radius:10px;padding:24px;display:grid;gap:10px;text-align:center;">
          <div style="font-size:1.1rem;font-weight:650;">${ui.videoPlaying ? "▶ Playing" : "⏸ Paused"} — ${esc(lesson.title)}</div>
          <div class="muted" style="color:#bfe0dc;">Timestamp ${mm}:${ss} · Speed ${esc(ui.videoSpeed)} · Captions ${ui.captionsOn ? "ON" : "OFF"}</div>
          <div class="toolbar" style="justify-content:center;">
            <button class="sm" id="vp-back">-10s</button>
            <button class="sm primary" id="vp-toggle">${ui.videoPlaying ? "Pause" : "Play"}</button>
            <button class="sm" id="vp-fwd">+10s</button>
            <select id="vp-speed" style="min-height:30px;"><option>1x</option><option>1.25x</option><option>1.5x</option><option>2x</option></select>
            <button class="sm" id="vp-cap">Captions: ${ui.captionsOn ? "On" : "Off"}</button>
          </div>
        </div>
        <p>${esc(lesson.overview)}</p>
        <div><strong>Key Takeaways:</strong> ${lesson.takeaways.map((t) => `<span class="badge good">${esc(t)}</span>`).join(" ")}</div>
        <div class="toolbar">
          <button class="sm" id="lp-understood">${lesson.understood ? "✓ Understood" : "Mark as Understood"}</button>
          <button class="sm primary" id="lp-complete">${lesson.completed ? "✓ Completed" : "Mark as Completed"}</button>
          <button class="sm" id="lp-prev" ${idx <= 0 ? "disabled" : ""}>← Previous</button>
          <button class="sm" id="lp-next" ${idx >= flat.length - 1 ? "disabled" : ""}>Next →</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Lesson Notes &amp; Discussion</h2></div>
        <form id="lp-notes-form" class="form-grid">
          <label class="field" style="grid-column:1/-1;">My Notes <textarea name="notes" rows="3">${esc(lesson.notes)}</textarea></label>
          <div class="form-actions"><button class="primary sm" type="submit">Save Notes</button></div>
        </form>
        <form id="lp-comment-form" class="form-grid">
          <label class="field" style="grid-column:1/-1;">Discussion Comment <input name="comment" placeholder="Ask a question or share a takeaway..." required></label>
          <div class="form-actions"><button class="sm" type="submit">Post Comment</button></div>
        </form>
        <div class="list-stack">
          ${lesson.comments.map((c) => `<div class="list-item"><div>${esc(c)}</div></div>`).join("") || '<p class="muted">No comments yet.</p>'}
        </div>
      </div>
    </div>
  `;

  byId("lp-pick").value = lesson.id;
  byId("vp-speed").value = ui.videoSpeed;
  byId("lp-pick").addEventListener("change", (e) => { ui.activeLessonId = e.target.value; renderLearning(); });
  byId("vp-toggle").addEventListener("click", () => { ui.videoPlaying = !ui.videoPlaying; renderLearning(); });
  byId("vp-back").addEventListener("click", () => { ui.videoTimeSec = Math.max(0, ui.videoTimeSec - 10); renderLearning(); });
  byId("vp-fwd").addEventListener("click", () => { ui.videoTimeSec += 10; renderLearning(); });
  byId("vp-speed").addEventListener("change", (e) => { ui.videoSpeed = e.target.value; renderLearning(); });
  byId("vp-cap").addEventListener("click", () => { ui.captionsOn = !ui.captionsOn; renderLearning(); });
  byId("lp-understood").addEventListener("click", () => { lesson.understood = !lesson.understood; save("Updated lesson understanding status."); });
  byId("lp-complete").addEventListener("click", () => { lesson.completed = !lesson.completed; recalcCourseProgress(course); save("Updated lesson completion."); });
  byId("lp-prev").addEventListener("click", () => { if (idx > 0) { ui.activeLessonId = flat[idx - 1].lesson.id; renderLearning(); } });
  byId("lp-next").addEventListener("click", () => { if (idx < flat.length - 1) { ui.activeLessonId = flat[idx + 1].lesson.id; renderLearning(); } });
  byId("lp-notes-form").addEventListener("submit", (e) => { e.preventDefault(); lesson.notes = new FormData(e.target).get("notes"); save("Lesson notes saved."); });
  byId("lp-comment-form").addEventListener("submit", (e) => { e.preventDefault(); lesson.comments.unshift(`${state.student.name}: ${new FormData(e.target).get("comment")}`); save("Comment posted."); });
}

function renderMaterials() {
  const list = state.materials.filter((m) => (ui.matCourse === "All" || m.course === ui.matCourse) && (ui.matType === "All" || m.type === ui.matType));
  const riskAmt = (ui.calcCapital * ui.calcRiskPct) / 100;
  const perShareRisk = Math.abs(ui.calcEntry - ui.calcSl);
  const qty = perShareRisk > 0 ? Math.floor(riskAmt / perShareRisk) : 0;

  view.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2>Course Materials (${list.length})</h2>
          <div class="toolbar">
            <select id="mat-course"><option>All</option>${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select>
            <select id="mat-type"><option>All</option><option>PDF</option><option>Spreadsheet</option><option>Template</option><option>Strategy Pack</option></select>
          </div>
        </div>
        <div class="list-stack">
          ${list.map((m) => `
            <div class="list-item">
              <div><strong>${esc(m.title)}</strong> <span class="badge info">${esc(m.type)}</span><div class="muted">${esc(m.course)} · ${esc(m.size)} · ${m.downloads} downloads</div></div>
              <div class="list-item-actions"><button class="sm primary" data-dl-mat="${esc(m.id)}">Download</button></div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Position Size Calculator</h2><span class="badge good">Course Tool</span></div>
        <form id="pos-calc-form" class="form-grid">
          <label class="field">Capital (₹) <input type="number" name="capital" value="${ui.calcCapital}" min="1000"></label>
          <label class="field">Risk % <input type="number" name="riskPct" value="${ui.calcRiskPct}" step="0.1" min="0.1"></label>
          <label class="field">Entry Price <input type="number" name="entry" value="${ui.calcEntry}" step="0.05"></label>
          <label class="field">Stop Loss <input type="number" name="sl" value="${ui.calcSl}" step="0.05"></label>
          <div class="form-actions"><button class="primary" type="submit">Calculate Position</button></div>
        </form>
        <div class="list-item">
          <div><strong>Recommended Quantity: ${qty} units</strong><div class="muted">Max Risk: ${inr(riskAmt)} · Risk/Share: ${inr(perShareRisk)}</div></div>
          <span class="badge good">Ready</span>
        </div>
      </div>
    </div>
  `;

  byId("mat-course").value = ui.matCourse;
  byId("mat-type").value = ui.matType;
  byId("mat-course").addEventListener("change", (e) => { ui.matCourse = e.target.value; renderMaterials(); });
  byId("mat-type").addEventListener("change", (e) => { ui.matType = e.target.value; renderMaterials(); });
  view.querySelectorAll("[data-dl-mat]").forEach((b) => b.addEventListener("click", () => {
    const m = state.materials.find((x) => x.id === b.dataset.dlMat);
    if (m) { m.downloads += 1; save(`Downloaded ${m.title} (temp).`); }
  }));
  byId("pos-calc-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    ui.calcCapital = Number(d.get("capital"));
    ui.calcRiskPct = Number(d.get("riskPct"));
    ui.calcEntry = Number(d.get("entry"));
    ui.calcSl = Number(d.get("sl"));
    renderMaterials();
  });
}

function renderClasses() {
  view.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h2>Class Schedule &amp; Recordings</h2>
        <div class="tabs">
          <button class="tab-btn" data-cv="list" aria-selected="${ui.classView === "list"}">List View</button>
          <button class="tab-btn" data-cv="weekly" aria-selected="${ui.classView === "weekly"}">Weekly View</button>
        </div>
      </div>
      <div class="list-stack">
        ${state.classes.map((c) => `
          <div class="list-item">
            <div><strong>${esc(c.title)}</strong> <span class="badge ${badgeClass(c.status)}">${esc(c.status)}</span><div class="muted">${esc(c.date)} ${esc(c.start)}–${esc(c.end)} · ${esc(c.course)} · ${esc(c.trainer)} · Materials: ${esc(c.materials)}</div></div>
            <div class="list-item-actions">
              ${c.status === "Live" ? `<button class="sm primary" data-sc-join="${esc(c.id)}">Join Live Class</button>` : ""}
              ${c.status === "Upcoming" ? `<button class="sm" data-sc-rem="${esc(c.id)}">${c.reminded ? "Reminder Set ✓" : "Remind Me"}</button><button class="sm" data-sc-cal="${esc(c.id)}">Add to Calendar</button>` : ""}
              ${c.recording ? `<button class="sm" data-sc-rec="${esc(c.id)}">Watch Recording</button>` : ""}
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
  view.querySelectorAll("[data-cv]").forEach((b) => b.addEventListener("click", () => { ui.classView = b.dataset.cv; renderClasses(); }));
  view.querySelectorAll("[data-sc-join]").forEach((b) => b.addEventListener("click", () => notify("Joined live session (temp preview).")));
  view.querySelectorAll("[data-sc-rem]").forEach((b) => b.addEventListener("click", () => {
    const c = state.classes.find((x) => x.id === b.dataset.scRem);
    if (c) { c.reminded = !c.reminded; save(c.reminded ? "Class reminder enabled." : "Reminder removed."); }
  }));
  view.querySelectorAll("[data-sc-cal]").forEach((b) => b.addEventListener("click", () => notify("Added class event to calendar (temp).")));
  view.querySelectorAll("[data-sc-rec]").forEach((b) => b.addEventListener("click", () => openModal("Class Recording", "<p>Playback ready for <strong>Breakout Volume Recap</strong> (58 min).</p>")));
}

function renderAssignments() {
  view.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>My Assignments</h2></div>
      <div class="list-stack">
        ${state.assignments.map((a) => `
          <div class="list-item">
            <div>
              <strong>${esc(a.title)}</strong> <span class="badge info">${esc(a.type)}</span> <span class="badge ${badgeClass(a.status)}">${esc(a.status)}</span>
              <div class="muted">${esc(a.course)} · Due ${esc(a.due)} · Max ${a.maxMarks} marks${a.marks !== null ? ` · Score: ${a.marks}/${a.maxMarks} (${a.grade})` : ""}</div>
              ${a.feedback ? `<div class="muted">Feedback: ${esc(a.feedback)}</div>` : ""}
            </div>
            <div class="list-item-actions">
              <button class="sm" data-as-ans="${esc(a.id)}">View Solution</button>
              <button class="sm primary" data-as-sub="${esc(a.id)}">${a.status === "Pending" ? "Submit Work" : "Resubmit"}</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  view.querySelectorAll("[data-as-ans]").forEach((b) => b.addEventListener("click", () => {
    const a = state.assignments.find((x) => x.id === b.dataset.asAns);
    if (a) openModal(`Answer & Results — ${a.title}`, `<p><strong>Marks:</strong> ${a.marks ?? "Pending"} / ${a.maxMarks}</p><p><strong>Solution Key:</strong> ${esc(a.releasedAnswer)}</p>`);
  }));
  view.querySelectorAll("[data-as-sub]").forEach((b) => b.addEventListener("click", () => {
    const a = state.assignments.find((x) => x.id === b.dataset.asSub);
    if (!a) return;
    openModal(`Submit Assignment — ${a.title}`, `
      <form id="sub-as-form" class="form-grid">
        <label class="field" style="grid-column:1/-1;">Your Answer <textarea name="answerText" rows="3" required>${esc(a.answerText)}</textarea></label>
        <label class="field" style="grid-column:1/-1;">Attachment Name <input name="file" value="${esc(a.file || "my_submission.pdf")}"></label>
        <div class="form-actions"><button class="primary" type="submit">Submit Assignment</button></div>
      </form>
    `, (root) => {
      root.querySelector("#sub-as-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const d = new FormData(e.target);
        a.answerText = d.get("answerText");
        a.file = d.get("file");
        a.status = "Submitted";
        modal.close();
        save(`Submitted "${a.title}".`);
      });
    });
  }));
}

function renderSimulator() {
  if (!byId("sim-live-chart")) {
    view.innerHTML = `<div id="sim-live-chart"></div><div id="sim-controls" style="display:grid;gap:16px;"></div>`;
    activeChart = mountLiveChart(byId("sim-live-chart"), {
      showHeader: true,
      initialSymbol: ui.simSymbol === "TCS" ? "11536" : ui.simSymbol === "INFY" ? "1594" : ui.simSymbol === "HDFCBANK" ? "1333" : ui.simSymbol === "NIFTY 50" ? "99926000" : "2885",
      onStockChange({ symbol }) {
        if (state.simStocks.some((s) => s.symbol === symbol)) {
          ui.simSymbol = symbol;
          renderSimulatorControls();
        }
      },
    });
  }
  renderSimulatorControls();
}

function renderSimulatorControls() {
  const controls = byId("sim-controls");
  if (!controls) return;
  const isPro = state.student.plan === "Pro";
  const stock = state.simStocks.find((s) => s.symbol === ui.simSymbol) || state.simStocks[0];
  const strategies = [...state.simStrategies, ...(workspaceData.strategies || []).map((s) => ({ id: "WS-" + s.id, name: s.config?.title || "My Strategy", proOnly: false, rules: `My Strategy · ${s.config?.direction} · ${s.config?.timeframe}` }))];
  const strat = strategies.find((s) => s.name === ui.simStrategy) || strategies[0];

  controls.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">Virtual Capital</span><span class="kpi-value">${inr(state.student.virtualCapital)}</span><span class="kpi-sub">${esc(state.student.plan)} Plan</span></div>
      <div class="kpi"><span class="kpi-label">Selected Stock</span><span class="kpi-value">${esc(stock.symbol)}</span><span class="kpi-sub">${inr(stock.price)} (${stock.changePct >= 0 ? "+" : ""}${stock.changePct}%)</span></div>
      <div class="kpi"><span class="kpi-label">Open Positions</span><span class="kpi-value">${state.openTrades.length}</span></div>
      <div class="kpi"><span class="kpi-label">Available Strategies</span><span class="kpi-value">${strategies.filter((s) => isPro || !s.proOnly).length}</span></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2>Strategy Testing &amp; Apply</h2>
          <div class="toolbar">
            <a class="btn-link sm" href="/my-strategies">My Strategies ↗</a>
          </div>
        </div>
        <div class="form-grid">
          <label class="field">Stock
            <select id="sim-stock">${state.simStocks.map((s) => `<option value="${esc(s.symbol)}" ${!isPro && s.proOnly ? "disabled" : ""}>${esc(s.symbol)} (${inr(s.price)})${s.proOnly ? " [Pro]" : ""}</option>`).join("")}</select>
          </label>
          <label class="field">Timeframe
            <select id="sim-tf"><option>5m</option><option>15m</option><option>30m</option><option>1h</option><option>4h</option><option>1d</option></select>
          </label>
          <label class="field" style="grid-column:1/-1;">Strategy
            <select id="sim-strat">${strategies.map((s) => `<option value="${esc(s.name)}" ${!isPro && s.proOnly ? "disabled" : ""}>${esc(s.name)}${s.proOnly ? " [Pro]" : ""}</option>`).join("")}</select>
          </label>
        </div>
        <div class="list-item"><div><strong>Strategy Rules:</strong><div class="muted">${esc(strat.rules)}</div></div></div>
        <div class="toolbar">
          <button id="sim-backtest" class="primary sm">Run Backtest</button>
          <button id="sim-forward" class="sm">Run Forward Test</button>
        </div>
        ${ui.simTestResult ? `<p class="badge good">${esc(ui.simTestResult)}</p>` : ""}
      </div>

      <form id="sim-order-form" class="card">
        <div class="card-header"><h2>Place Virtual Trade</h2><span class="badge info">No Real Money</span></div>
        <div class="form-grid">
          <label class="field">Direction <select name="side"><option>Buy</option><option>Sell</option></select></label>
          <label class="field">Quantity <input type="number" name="qty" value="10" min="1" required></label>
          <label class="field">Entry Price <input type="number" name="entry" value="${stock.price}" step="0.05" required></label>
          <label class="field">Stop Loss <input type="number" name="sl" value="${(stock.price * 0.99).toFixed(2)}" step="0.05" required></label>
          <label class="field">Target Price <input type="number" name="target" value="${(stock.price * 1.02).toFixed(2)}" step="0.05" required></label>
          <div class="form-actions"><button class="primary" type="submit">Place Trade</button></div>
        </div>
      </form>
    </div>

    <div class="card">
      <div class="card-header"><h2>Open Virtual Trades (${state.openTrades.length})</h2></div>
      <div class="list-stack">
        ${state.openTrades.map((t) => `
          <div class="list-item">
            <div><strong>${esc(t.side)} ${t.qty} ${esc(t.symbol)}</strong> @ ${inr(t.entry)} <span class="muted">· SL ${inr(t.sl)} · Target ${inr(t.target)} · ${esc(t.strategy)}</span></div>
            <div class="list-item-actions"><button class="sm danger" data-close-tr="${esc(t.id)}">Close Trade (+₹420 est)</button></div>
          </div>
        `).join("") || '<p class="muted">No open trades.</p>'}
      </div>
    </div>
  `;

  byId("sim-stock").value = stock.symbol;
  byId("sim-tf").value = ui.simTf;
  byId("sim-strat").value = strat.name;
  byId("sim-stock").addEventListener("change", (e) => {
    ui.simSymbol = e.target.value;
    activeChart?.setSymbol(ui.simSymbol);
    renderSimulatorControls();
  });
  byId("sim-tf").addEventListener("change", (e) => { ui.simTf = e.target.value; renderSimulatorControls(); });
  byId("sim-strat").addEventListener("change", (e) => { ui.simStrategy = e.target.value; renderSimulatorControls(); });
  byId("sim-backtest").addEventListener("click", () => { ui.simTestResult = `Backtest (${stock.symbol} ${ui.simTf}): 18 trades · 66.7% Win Rate · +₹14,250 net`; renderSimulatorControls(); });
  byId("sim-forward").addEventListener("click", () => { ui.simTestResult = `Forward Test (${stock.symbol} ${ui.simTf}): 4 signals · 3 Wins · +₹3,180`; renderSimulatorControls(); });
  byId("sim-order-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.openTrades.unshift({
      id: "TRD-" + Date.now().toString().slice(-3),
      symbol: stock.symbol, segment: stock.segment, side: d.get("side"),
      qty: Number(d.get("qty")), entry: Number(d.get("entry")), sl: Number(d.get("sl")), target: Number(d.get("target")),
      strategy: strat.name, openedAt: "2026-12-30 17:45",
    });
    save(`Placed ${d.get("side")} ${d.get("qty")} ${stock.symbol}.`);
  });
  controls.querySelectorAll("[data-close-tr]").forEach((b) => b.addEventListener("click", () => {
    const t = state.openTrades.find((x) => x.id === b.dataset.closeTr);
    if (!t) return;
    const exitPrice = Number((t.entry * (t.side === "Buy" ? 1.008 : 0.992)).toFixed(2));
    const pnl = Number(((t.side === "Buy" ? exitPrice - t.entry : t.entry - exitPrice) * t.qty).toFixed(2));
    state.openTrades = state.openTrades.filter((x) => x.id !== t.id);
    state.student.virtualCapital += pnl;
    state.tradeHistory.unshift({
      id: t.id, date: "2026-12-30", symbol: t.symbol, segment: t.segment, side: t.side, qty: t.qty,
      entry: t.entry, exit: exitPrice, sl: t.sl, target: t.target, strategy: t.strategy,
      pnl, pnlPct: Number(((pnl / (t.entry * t.qty)) * 100).toFixed(2)), outcome: pnl >= 0 ? "Win" : "Loss",
    });
    save(`Closed ${t.symbol} trade (${inr(pnl)}).`);
  }));
}

function renderHistory() {
  const list = state.tradeHistory.filter((t) =>
    (ui.histSide === "All" || t.side === ui.histSide) &&
    (ui.histSegment === "All" || t.segment === ui.histSegment) &&
    (ui.histOutcome === "All" || t.outcome === ui.histOutcome)
  ).sort((a, b) => ui.histSort === "pnl" ? b.pnl - a.pnl : b.date.localeCompare(a.date));

  const wins = list.filter((t) => t.pnl > 0);
  const losses = list.filter((t) => t.pnl <= 0);
  const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const pf = grossLoss > 0 ? (grossWin / grossLoss).toFixed(2) : "∞";

  view.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">Filtered Trades</span><span class="kpi-value">${list.length}</span></div>
      <div class="kpi"><span class="kpi-label">Wins / Losses</span><span class="kpi-value">${wins.length} / ${losses.length}</span></div>
      <div class="kpi"><span class="kpi-label">Win Rate</span><span class="kpi-value">${list.length ? Math.round((wins.length / list.length) * 100) : 0}%</span></div>
      <div class="kpi"><span class="kpi-label">Profit Factor</span><span class="kpi-value">${pf}</span></div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Trade Records</h2>
        <div class="toolbar">
          <select id="th-side"><option>All</option><option>Buy</option><option>Sell</option></select>
          <select id="th-seg"><option>All</option><option>Equity</option><option>Index</option></select>
          <select id="th-out"><option>All</option><option>Win</option><option>Loss</option></select>
          <select id="th-sort"><option value="date">Sort: Latest</option><option value="pnl">Sort: P&amp;L</option></select>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID / Date</th><th>Stock</th><th>Side / Qty</th><th>Entry → Exit</th><th>Strategy</th><th>P&amp;L</th><th>Details</th></tr></thead>
          <tbody>
            ${list.map((t, i) => `
              <tr>
                <td><strong>${esc(t.id)}</strong><div class="muted">${esc(t.date)}</div></td>
                <td>${esc(t.symbol)}<div class="muted">${esc(t.segment)}</div></td>
                <td>${esc(t.side)} · ${t.qty}</td>
                <td>${inr(t.entry)} → ${inr(t.exit)}</td>
                <td>${esc(t.strategy)}</td>
                <td><span class="badge ${badgeClass(t.outcome)}">${inr(t.pnl)} (${t.pnlPct}%)</span></td>
                <td class="actions-cell"><button class="sm" data-th-det="${i}">Inspect</button></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
  byId("th-side").value = ui.histSide;
  byId("th-seg").value = ui.histSegment;
  byId("th-out").value = ui.histOutcome;
  byId("th-sort").value = ui.histSort;
  byId("th-side").addEventListener("change", (e) => { ui.histSide = e.target.value; renderHistory(); });
  byId("th-seg").addEventListener("change", (e) => { ui.histSegment = e.target.value; renderHistory(); });
  byId("th-out").addEventListener("change", (e) => { ui.histOutcome = e.target.value; renderHistory(); });
  byId("th-sort").addEventListener("change", (e) => { ui.histSort = e.target.value; renderHistory(); });
  view.querySelectorAll("[data-th-det]").forEach((b) => b.addEventListener("click", () => {
    let idx = Number(b.dataset.thDet);
    const showTrade = () => {
      const t = list[idx];
      if (!t) return;
      openModal(`Trade Details — ${t.id}`, `
        <p><strong>${esc(t.side)} ${t.qty} ${esc(t.symbol)}</strong> (${esc(t.date)}) · Strategy: ${esc(t.strategy)}</p>
        <p>Entry: ${inr(t.entry)} · Exit: ${inr(t.exit)} · SL: ${inr(t.sl)} · Target: ${inr(t.target)}</p>
        <p><strong>Outcome:</strong> <span class="badge ${badgeClass(t.outcome)}">${inr(t.pnl)} (${t.pnlPct}%)</span></p>
        <div class="toolbar">
          <button class="sm" id="td-prev" ${idx <= 0 ? "disabled" : ""}>← Previous</button>
          <button class="sm" id="td-next" ${idx >= list.length - 1 ? "disabled" : ""}>Next →</button>
        </div>
      `, (root) => {
        root.querySelector("#td-prev").addEventListener("click", () => { idx -= 1; showTrade(); });
        root.querySelector("#td-next").addEventListener("click", () => { idx += 1; showTrade(); });
      });
    };
    showTrade();
  }));
}

function renderProgress() {
  const verified = ui.verifyCertId ? state.certificates.find((c) => c.id.toLowerCase() === ui.verifyCertId.trim().toLowerCase()) : null;
  view.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Learning Progress</h2></div>
        <div class="bar-chart">
          ${state.courses.map((c) => `<div class="bar-row"><strong>${esc(c.title)}</strong><div class="bar-track"><div class="bar-fill" style="width:${c.progress}%"></div></div><span>${c.progress}%</span></div>`).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Verify Certificate by ID</h2></div>
        <div class="toolbar">
          <input id="sc-lookup" placeholder="e.g. CERT-2026-108" value="${esc(ui.verifyCertId)}">
          <button id="sc-check" class="primary">Verify</button>
        </div>
        ${ui.verifyCertId ? (verified ? `<p class="badge good">Valid: ${esc(verified.course)} (${esc(verified.issuedOn)})</p>` : `<p class="badge bad">No certificate found.</p>`) : '<p class="muted">Enter your certificate number to verify.</p>'}
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>My Certificates</h2></div>
      <div class="list-stack">
        ${state.certificates.map((c) => `
          <div class="list-item">
            <div><strong>${esc(c.id)}</strong> — ${esc(c.course)}<div class="muted">Issued on ${esc(c.issuedOn)}</div></div>
            <div class="list-item-actions"><span class="badge good">${esc(c.status)}</span><button class="sm primary" data-sc-pdf="${esc(c.id)}">Download PDF</button></div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
  byId("sc-check").addEventListener("click", () => { ui.verifyCertId = byId("sc-lookup").value; renderProgress(); });
  view.querySelectorAll("[data-sc-pdf]").forEach((b) => b.addEventListener("click", () => window.print()));
}

function renderPayments() {
  view.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Simulator Plan: ${esc(state.student.plan)}</h2></div>
        <p>${state.student.plan === "Pro" ? "You have full Premium Pro access: 100+ stocks, all strategies, and extended backtests." : "Free plan includes 5 stocks and 4 strategies. Upgrade to unlock all stocks and Pro strategies."}</p>
        <div class="toolbar">
          <button id="toggle-pro" class="primary">${state.student.plan === "Pro" ? "Switch to Free (Demo)" : "Upgrade to Premium Pro"}</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Payments &amp; Receipts</h2></div>
        <div class="list-stack">
          ${state.payments.map((p) => `
            <div class="list-item">
              <div><strong>${esc(p.item)}</strong><div class="muted">${esc(p.id)} · ${inr(p.amount)} · ${esc(p.date)}</div></div>
              <div class="list-item-actions">
                <span class="badge ${badgeClass(p.status)}">${esc(p.status)}</span>
                ${p.status === "Pending" ? `<button class="sm primary" data-sp-pay="${esc(p.id)}">Pay Now</button>` : `<button class="sm" data-sp-rec="${esc(p.id)}">Receipt</button>`}
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    </div>
  `;
  byId("toggle-pro").addEventListener("click", () => {
    state.student.plan = state.student.plan === "Pro" ? "Free" : "Pro";
    save(`Switched simulator plan to ${state.student.plan}.`);
  });
  view.querySelectorAll("[data-sp-pay]").forEach((b) => b.addEventListener("click", () => {
    const p = state.payments.find((x) => x.id === b.dataset.spPay);
    if (p) { p.status = "Paid"; p.mode = "UPI"; save(`Payment ${p.id} completed.`); }
  }));
  view.querySelectorAll("[data-sp-rec]").forEach((b) => b.addEventListener("click", () => {
    const p = state.payments.find((x) => x.id === b.dataset.spRec);
    if (p) openModal(`Receipt — ${p.id}`, `<p><strong>Item:</strong> ${esc(p.item)}</p><p><strong>Amount:</strong> ${inr(p.amount)} (${esc(p.mode)})</p><p><strong>Date:</strong> ${esc(p.date)}</p>`);
  }));
}

function renderProfile() {
  const s = state.student;
  view.innerHTML = `
    <div class="grid-2">
      <form id="sp-form" class="card">
        <div class="card-header"><h2>My Profile (${esc(s.id)})</h2></div>
        <label class="field">Name <input name="name" value="${esc(s.name)}" required></label>
        <label class="field">Username <input name="username" value="${esc(s.username)}" required></label>
        <label class="field">Email <input name="email" value="${esc(s.email)}" required></label>
        <label class="field">Phone <input name="phone" value="${esc(s.phone)}"></label>
        <label class="check-row"><input type="checkbox" name="twoFactor" ${s.twoFactor ? "checked" : ""}> Enable Two-Factor Authentication (2FA)</label>
        <div class="form-actions">
          <button type="button" id="sp-pw" class="sm">Reset Password</button>
          <button class="primary" type="submit">Save Profile</button>
        </div>
      </form>

      <div class="card">
        <div class="card-header"><h2>Support &amp; Announcements</h2></div>
        <form id="sp-help-form" class="form-grid">
          <label class="field" style="grid-column:1/-1;">Need Help? <input name="issue" placeholder="Describe your question or issue..." required></label>
          <div class="form-actions"><button class="primary sm" type="submit">Send Support Request</button></div>
        </form>
        <div class="list-stack">
          ${state.announcements.map((a) => `<div class="list-item"><div><strong>${esc(a.title)}</strong><div class="muted">${esc(a.detail)}</div></div><span class="badge info">Notice</span></div>`).join("")}
        </div>
      </div>
    </div>
  `;
  byId("sp-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    Object.assign(state.student, { name: d.get("name"), username: d.get("username"), email: d.get("email"), phone: d.get("phone"), twoFactor: d.get("twoFactor") === "on" });
    save("Student profile updated.");
  });
  byId("sp-pw").addEventListener("click", () => notify("Password reset link sent (temp)."));
  byId("sp-help-form").addEventListener("submit", (e) => { e.preventDefault(); e.target.reset(); notify("Support ticket submitted to academy team."); });
}

document.querySelectorAll(".nav-btn").forEach((b) => {
  b.addEventListener("click", () => { currentSection = b.dataset.section; render(); });
});
byId("reset-demo").addEventListener("click", () => { state = clone(INITIAL_STUDENT_DATA); save("Temporary student data reset."); });

updateChrome();
render();
hydrateWorkspace();
