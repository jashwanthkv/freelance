import { INITIAL_DATA } from "./admin-data.js?v=1";

const STORAGE_KEY = "alphatrade_admin_temp_v1";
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
  studentSearch: "", studentStatus: "All", studentPayment: "All",
  teacherSearch: "", courseSearch: "", courseStatus: "All",
  strategyStatus: "All", paymentStatus: "All", subStatus: "All",
  reportTab: "student", reportCourse: "All",
  verifyCertId: "",
};

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return clone(INITIAL_DATA);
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

function inr(amount) {
  return "₹" + Number(amount || 0).toLocaleString("en-IN");
}

function badgeClass(status) {
  const s = String(status).toLowerCase();
  if (["active", "paid", "published", "approved", "live", "issued", "resolved", "submitted", "replied"].includes(s)) return "good";
  if (["pending", "pending review", "expiring", "scheduled", "draft", "upcoming", "sent", "medium"].includes(s)) return "warn";
  if (["overdue", "rejected", "revoked", "expired", "inactive", "past", "failed", "high", "ended", "closed"].includes(s)) return "bad";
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
  byId("brand-name").textContent = state.academy.name;
  byId("maint-banner").hidden = !state.academy.maintenanceMode;
  const pendingCount = state.approvals.filter((a) => a.status === "Pending").length;
  byId("pending-badge").textContent = `${pendingCount} Pending Approvals`;
  const who = workspaceData.user?.username || "Admin";
  byId("admin-badge").textContent = `Signed in: ${who}`;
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

const SECTION_META = {
  dashboard: ["Dashboard", "Live academy KPIs, Students vs Revenue, Quick Actions, and Pending Queue"],
  home: ["Home & Access", "Academy overview, announcements, reviews, and sign-in/2FA preview"],
  students: ["Students", "Directory, payment filters, enrolments, analytics, and account CRUD"],
  teachers: ["Teachers", "Teacher directory, workload, assignments, instructions, and support tickets"],
  admins: ["Admins", "Admin directory and internal admin messaging"],
  courses: ["Courses", "Course CRUD, enrolments vs completions, setup, and teacher proposals"],
  lessons: ["Content & Lessons", "Modules, lessons, material uploads, resource library, and publishing"],
  strategies: ["Strategies & Builders", "Connected Rule/Strategy Builders plus rule library, packs, and approvals"],
  simulator: ["Trading Simulator", "Free vs Pro plan access, limits, and backtest/forward-test controls"],
  classes: ["Classes & Attendance", "Live controls, weekly timetable, scheduling, and attendance tracking"],
  assignments: ["Assignments & Evaluation", "Tasks, submission counts, grading preview, and reminders"],
  payments: ["Payments", "Pending fees, offline payment entry, receipts, refunds, and revenue chart"],
  subscriptions: ["Subscriptions", "Plans, active/expiring/expired status, and renewal controls"],
  certificates: ["Certificates", "Templates, issue/revoke/reissue, and ID verification"],
  reports: ["Reports & Analytics", "Filterable student, teaching, assessment, and financial reports"],
  approvals: ["Approvals & Notifications", "Review queue, bulk approval, and academy announcements"],
  settings: ["Settings", "Account, 2FA, roles, academy config, integrations, backups, and maintenance"],
};

function render() {
  const [title, subtitle] = SECTION_META[currentSection] || ["Admin Portal", ""];
  byId("page-title").textContent = title;
  byId("page-subtitle").textContent = subtitle;
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.setAttribute("aria-current", btn.dataset.section === currentSection ? "page" : "false");
  });

  const renderers = {
    dashboard: renderDashboard,
    home: renderHome,
    students: renderStudents,
    teachers: renderTeachers,
    admins: renderAdmins,
    courses: renderCourses,
    lessons: renderLessons,
    strategies: renderStrategies,
    simulator: renderSimulator,
    classes: renderClasses,
    assignments: renderAssignments,
    payments: renderPayments,
    subscriptions: renderSubscriptions,
    certificates: renderCertificates,
    reports: renderReports,
    approvals: renderApprovals,
    settings: renderSettings,
  };
  (renderers[currentSection] || renderDashboard)();
}

function renderDashboard() {
  const activeStudents = state.students.filter((s) => s.status === "Active").length;
  const totalRev = state.payments.filter((p) => p.status === "Paid").reduce((s, p) => s + p.amount, 0);
  const pendingPay = state.payments.filter((p) => ["Pending", "Overdue"].includes(p.status)).reduce((s, p) => s + p.amount, 0);
  const maxRev = Math.max(...state.revenueSeries.map((r) => r.revenue), 1);

  view.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">Registered Students</span><span class="kpi-value">${state.students.length}</span><span class="kpi-sub">${activeStudents} active</span></div>
      <div class="kpi"><span class="kpi-label">Collected Revenue</span><span class="kpi-value">${inr(totalRev)}</span><span class="kpi-sub">${inr(pendingPay)} pending/overdue</span></div>
      <div class="kpi"><span class="kpi-label">Live Courses</span><span class="kpi-value">${state.courses.filter((c) => c.status === "Live").length}</span><span class="kpi-sub">${state.courses.length} total courses</span></div>
      <div class="kpi"><span class="kpi-label">Pending Approvals</span><span class="kpi-value">${state.approvals.filter((a) => a.status === "Pending").length}</span><span class="kpi-sub">${state.classes.filter((c) => c.status !== "Completed").length} upcoming/live classes</span></div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Quick Actions</h2><span class="muted">Jump straight to common tasks or builders</span></div>
      <div class="toolbar">
        <button class="primary" data-jump="students">+ Add Student</button>
        <button data-jump="teachers">+ Add Teacher</button>
        <button data-jump="courses">+ Create Course</button>
        <button data-jump="lessons">+ Upload Lesson</button>
        <button data-jump="classes">+ Schedule Class</button>
        <button data-jump="payments">+ Record Payment</button>
        <a class="btn-link" href="/rule-builder">Open Rule Builder ↗</a>
        <a class="btn-link" href="/strategy-builder">Open Strategy Builder ↗</a>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Students vs Revenue</h2><span class="muted">Last 5 months</span></div>
        <div class="bar-chart">
          ${state.revenueSeries.map((r) => `
            <div class="bar-row">
              <strong>${esc(r.month)} (${r.students})</strong>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.round((r.revenue / maxRev) * 100)}%"></div></div>
              <span>${inr(r.revenue)}</span>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Upcoming &amp; Live Classes</h2><button class="sm" data-jump="classes">Manage</button></div>
        <div class="list-stack">
          ${state.classes.filter((c) => c.status !== "Completed").map((c) => `
            <div class="list-item">
              <div><strong>${esc(c.title)}</strong><div class="muted">${esc(c.day)} ${esc(c.time)} · ${esc(c.teacher)} · ${esc(c.batch)}</div></div>
              <div class="list-item-actions"><span class="badge ${badgeClass(c.status)}">${esc(c.status)}</span></div>
            </div>
          `).join("")}
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Pending Actions</h2><button class="sm" data-jump="approvals">Open Queue</button></div>
      <div class="list-stack">
        ${state.approvals.filter((a) => a.status === "Pending").map((a) => `
          <div class="list-item">
            <div><strong>${esc(a.title)}</strong><div class="muted">${esc(a.type)} · Submitted by ${esc(a.submittedBy)}</div></div>
            <div class="list-item-actions">
              <button class="sm primary" data-quick-approve="${esc(a.id)}">Approve</button>
              <button class="sm danger" data-quick-reject="${esc(a.id)}">Reject</button>
            </div>
          </div>
        `).join("") || '<p class="muted">All pending actions cleared.</p>'}
      </div>
    </div>
  `;

  view.querySelectorAll("[data-jump]").forEach((b) => b.addEventListener("click", () => {
    currentSection = b.dataset.jump;
    render();
  }));
  view.querySelectorAll("[data-quick-approve]").forEach((b) => b.addEventListener("click", () => {
    const item = state.approvals.find((a) => a.id === b.dataset.quickApprove);
    if (item) { item.status = "Approved"; save(`Approved "${item.title}"`); }
  }));
  view.querySelectorAll("[data-quick-reject]").forEach((b) => b.addEventListener("click", () => {
    const item = state.approvals.find((a) => a.id === b.dataset.quickReject);
    if (item) { item.status = "Rejected"; save(`Rejected "${item.title}"`); }
  }));
}

function renderHome() {
  view.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Academy Overview</h2><span class="badge info">${esc(state.academy.timezone)}</span></div>
        <p><strong>${esc(state.academy.name)}</strong> — ${esc(state.academy.tagline)}</p>
        <div class="toolbar"><strong>Categories:</strong> ${state.home.categories.map((c) => `<span class="badge good">${esc(c)}</span>`).join("")}</div>
        <div class="toolbar"><strong>Books:</strong> ${state.home.books.map((b) => `<span class="badge">${esc(b)}</span>`).join("")}</div>
        <div class="toolbar">
          <a href="/rule-builder" class="btn-link sm">Rule Builder ↗</a>
          <a href="/strategy-builder" class="btn-link sm">Strategy Builder ↗</a>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Account Access &amp; Security Preview</h2></div>
        <form id="access-demo-form" class="form-grid">
          <label class="field">Role
            <select name="role"><option>Student</option><option>Teacher</option><option>Admin</option></select>
          </label>
          <label class="field">Email / Username <input name="user" placeholder="e.g. aarav@example.com" required></label>
          <div class="form-actions">
            <button id="demo-reset-pw" type="button" class="sm">Send Password Reset</button>
            <button id="demo-2fa" type="button" class="sm">Verify 2FA Code</button>
            <button class="primary" type="submit">Simulate Sign In</button>
          </div>
        </form>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Announcements</h2></div>
        <form id="ann-form" class="form-grid">
          <label class="field">Title <input name="title" required></label>
          <label class="field">Audience <select name="audience"><option>All Users</option><option>Students</option><option>Teachers</option></select></label>
          <label class="field" style="grid-column:1/-1;">Message <input name="text" required></label>
          <div class="form-actions"><button class="primary" type="submit">Post Announcement</button></div>
        </form>
        <div class="list-stack">
          ${state.home.announcements.map((a) => `
            <div class="list-item">
              <div><strong>${esc(a.title)}</strong> <span class="badge info">${esc(a.audience)}</span><div class="muted">${esc(a.date)} — ${esc(a.text)}</div></div>
              <div class="list-item-actions"><button class="sm danger" data-del-ann="${esc(a.id)}">Delete</button></div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Student Reviews &amp; Certificate Rules</h2></div>
        <div class="list-stack">
          ${state.home.reviews.map((r) => `
            <div class="list-item"><div><strong>${esc(r.student)}</strong> (${r.rating}/5 ★)<div class="muted">${esc(r.comment)}</div></div><div class="list-item-actions"><span class="badge good">Verified</span></div></div>
          `).join("")}
          <div class="list-item"><div><strong>How to Earn a Certificate</strong><div class="muted">Complete 80% attendance and pass all module assignments.</div></div><div class="list-item-actions"><span class="badge info">Policy</span></div></div>
        </div>
      </div>
    </div>
  `;

  byId("access-demo-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    notify(`Simulated ${d.get("role")} sign-in for ${d.get("user")}`);
  });
  byId("demo-reset-pw").addEventListener("click", () => notify("Password reset link generated (temp preview)."));
  byId("demo-2fa").addEventListener("click", () => notify("2FA verification passed (temp code accepted)."));
  byId("ann-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.home.announcements.unshift({
      id: "ANN-" + Date.now().toString().slice(-4),
      title: d.get("title"),
      audience: d.get("audience"),
      text: d.get("text"),
      date: "2026-12-30",
    });
    save("Announcement posted.");
  });
  view.querySelectorAll("[data-del-ann]").forEach((b) => b.addEventListener("click", () => {
    state.home.announcements = state.home.announcements.filter((a) => a.id !== b.dataset.delAnn);
    save("Announcement deleted.");
  }));
}

function renderStudents() {
  const q = ui.studentSearch.toLowerCase();
  const list = state.students.filter((s) =>
    (ui.studentStatus === "All" || s.status === ui.studentStatus) &&
    (ui.studentPayment === "All" || s.payment === ui.studentPayment) &&
    (!q || s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q) || s.id.toLowerCase().includes(q))
  );

  view.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">Total Students</span><span class="kpi-value">${state.students.length}</span></div>
      <div class="kpi"><span class="kpi-label">Active</span><span class="kpi-value">${state.students.filter((s) => s.status === "Active").length}</span></div>
      <div class="kpi"><span class="kpi-label">Past</span><span class="kpi-value">${state.students.filter((s) => s.status === "Past").length}</span></div>
      <div class="kpi"><span class="kpi-label">Pending / Overdue Fees</span><span class="kpi-value">${state.students.filter((s) => s.payment !== "Paid").length}</span></div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Add Student</h2></div>
      <form id="add-student-form" class="form-grid">
        <label class="field">Name <input name="name" required></label>
        <label class="field">Email <input name="email" type="email" required></label>
        <label class="field">Phone <input name="phone" value="+91 98000 00000"></label>
        <label class="field">Course <select name="course">${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select></label>
        <label class="field">Teacher <select name="teacher">${state.teachers.map((t) => `<option>${esc(t.name)}</option>`).join("")}</select></label>
        <label class="field">Payment <select name="payment"><option>Paid</option><option>Pending</option><option>Overdue</option></select></label>
        <div class="form-actions"><button class="primary" type="submit">Add Student</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Student Directory (${list.length})</h2>
        <div class="toolbar">
          <input id="stu-search" placeholder="Search name, email, ID..." value="${esc(ui.studentSearch)}">
          <select id="stu-status"><option>All</option><option>Active</option><option>Past</option></select>
          <select id="stu-pay"><option>All</option><option>Paid</option><option>Pending</option><option>Overdue</option></select>
          <button id="stu-import" type="button" class="sm">Bulk Import (Temp)</button>
          <button id="stu-notify" type="button" class="sm">Notify Filtered</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>Student</th><th>Course / Batch</th><th>Teacher</th><th>Payment</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${list.map((s) => `
              <tr>
                <td><strong>${esc(s.id)}</strong></td>
                <td>${esc(s.name)}<div class="muted">${esc(s.email)}</div></td>
                <td>${esc(s.course)}<div class="muted">${esc(s.batch)}</div></td>
                <td>${esc(s.teacher)}</td>
                <td><span class="badge ${badgeClass(s.payment)}">${esc(s.payment)}</span>${s.balance ? `<div class="muted">${inr(s.balance)} due</div>` : ""}</td>
                <td><span class="badge ${badgeClass(s.status)}">${esc(s.status)}</span></td>
                <td class="actions-cell">
                  <div class="toolbar">
                    <button class="sm" data-stu-view="${esc(s.id)}">Profile</button>
                    <button class="sm" data-stu-edit="${esc(s.id)}">Edit</button>
                    <button class="sm" data-stu-toggle="${esc(s.id)}">${s.status === "Active" ? "Deactivate" : "Activate"}</button>
                    <button class="sm danger" data-stu-del="${esc(s.id)}">Delete</button>
                  </div>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  byId("stu-status").value = ui.studentStatus;
  byId("stu-pay").value = ui.studentPayment;
  byId("stu-search").addEventListener("input", (e) => { ui.studentSearch = e.target.value; renderStudents(); });
  byId("stu-status").addEventListener("change", (e) => { ui.studentStatus = e.target.value; renderStudents(); });
  byId("stu-pay").addEventListener("change", (e) => { ui.studentPayment = e.target.value; renderStudents(); });
  byId("stu-import").addEventListener("click", () => {
    state.students.push({
      id: "STU-" + (101 + state.students.length),
      name: "Imported Learner " + (state.students.length + 1),
      email: `learner${state.students.length + 1}@example.com`,
      phone: "+91 98111 00000",
      course: state.courses[0]?.title || "Price Action Mastery",
      batch: "Batch A",
      teacher: state.teachers[0]?.name || "Vikram Rao",
      status: "Active",
      payment: "Paid",
      balance: 0,
      attendance: 80,
      progress: 10,
      avgScore: 0,
      joined: "2026-12-30",
    });
    save("Bulk import added 1 temp student.");
  });
  byId("stu-notify").addEventListener("click", () => notify(`Sent notification to ${list.length} filtered student(s).`));

  byId("add-student-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const pay = d.get("payment");
    state.students.unshift({
      id: "STU-" + Date.now().toString().slice(-3),
      name: d.get("name"), email: d.get("email"), phone: d.get("phone"),
      course: d.get("course"), batch: "Batch A", teacher: d.get("teacher"),
      status: "Active", payment: pay, balance: pay === "Paid" ? 0 : 4500,
      attendance: 100, progress: 0, avgScore: 0, joined: "2026-12-30",
    });
    save(`Added student ${d.get("name")}`);
  });

  view.querySelectorAll("[data-stu-view]").forEach((b) => b.addEventListener("click", () => {
    const s = state.students.find((x) => x.id === b.dataset.stuView);
    if (!s) return;
    openModal(`Student Profile — ${s.name}`, `
      <p><strong>ID:</strong> ${esc(s.id)} · <strong>Joined:</strong> ${esc(s.joined)}</p>
      <p><strong>Contact:</strong> ${esc(s.email)} · ${esc(s.phone)}</p>
      <p><strong>Enrolment:</strong> ${esc(s.course)} (${esc(s.batch)}) · Teacher: ${esc(s.teacher)}</p>
      <p><strong>Analytics:</strong> Attendance ${s.attendance}% · Progress ${s.progress}% · Avg Score ${s.avgScore}%</p>
    `);
  }));

  view.querySelectorAll("[data-stu-edit]").forEach((b) => b.addEventListener("click", () => {
    const s = state.students.find((x) => x.id === b.dataset.stuEdit);
    if (!s) return;
    openModal(`Edit Student — ${s.name}`, `
      <form id="edit-stu-form" class="form-grid">
        <label class="field">Name <input name="name" value="${esc(s.name)}" required></label>
        <label class="field">Course <input name="course" value="${esc(s.course)}" required></label>
        <label class="field">Batch <input name="batch" value="${esc(s.batch)}" required></label>
        <label class="field">Teacher <input name="teacher" value="${esc(s.teacher)}" required></label>
        <label class="field">Payment <select name="payment"><option>Paid</option><option>Pending</option><option>Overdue</option></select></label>
        <div class="form-actions"><button class="primary" type="submit">Save Changes</button></div>
      </form>
    `, (root) => {
      root.querySelector('[name="payment"]').value = s.payment;
      root.querySelector("#edit-stu-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const d = new FormData(e.target);
        s.name = d.get("name");
        s.course = d.get("course");
        s.batch = d.get("batch");
        s.teacher = d.get("teacher");
        s.payment = d.get("payment");
        if (s.payment === "Paid") s.balance = 0;
        modal.close();
        save(`Updated ${s.name}`);
      });
    });
  }));

  view.querySelectorAll("[data-stu-toggle]").forEach((b) => b.addEventListener("click", () => {
    const s = state.students.find((x) => x.id === b.dataset.stuToggle);
    if (s) { s.status = s.status === "Active" ? "Past" : "Active"; save(`${s.name} marked ${s.status}`); }
  }));

  view.querySelectorAll("[data-stu-del]").forEach((b) => b.addEventListener("click", () => {
    state.students = state.students.filter((x) => x.id !== b.dataset.stuDel);
    save("Student deleted.");
  }));
}

function renderTeachers() {
  const q = ui.teacherSearch.toLowerCase();
  const list = state.teachers.filter((t) => !q || t.name.toLowerCase().includes(q) || t.expertise.toLowerCase().includes(q));

  view.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>Add Teacher</h2></div>
      <form id="add-teacher-form" class="form-grid">
        <label class="field">Name <input name="name" required></label>
        <label class="field">Email <input name="email" type="email" required></label>
        <label class="field">Expertise <input name="expertise" required></label>
        <div class="form-actions"><button class="primary" type="submit">Add Teacher</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Teacher Directory (${list.length})</h2>
        <input id="tch-search" placeholder="Search teacher or expertise..." value="${esc(ui.teacherSearch)}">
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>Teacher</th><th>Expertise</th><th>Workload</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${list.map((t) => `
              <tr>
                <td><strong>${esc(t.id)}</strong></td>
                <td>${esc(t.name)}<div class="muted">${esc(t.email)}</div></td>
                <td>${esc(t.expertise)}</td>
                <td>${t.courses.length} course(s) · ${t.studentsCount} students<div class="muted">${esc(t.batches.join(", "))}</div></td>
                <td><span class="badge ${badgeClass(t.status)}">${esc(t.status)}</span></td>
                <td class="actions-cell">
                  <div class="toolbar">
                    <button class="sm" data-tch-edit="${esc(t.id)}">Edit</button>
                    <button class="sm" data-tch-pw="${esc(t.id)}">Reset PW</button>
                    <button class="sm" data-tch-toggle="${esc(t.id)}">${t.status === "Active" ? "Deactivate" : "Activate"}</button>
                    <button class="sm danger" data-tch-del="${esc(t.id)}">Delete</button>
                  </div>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Instructions &amp; Replies</h2></div>
        <form id="ins-form" class="form-grid">
          <label class="field">Teacher <select name="teacher">${state.teachers.map((t) => `<option>${esc(t.name)}</option>`).join("")}</select></label>
          <label class="field">Subject <input name="subject" required></label>
          <label class="field" style="grid-column:1/-1;">Instruction <input name="message" required></label>
          <div class="form-actions"><button class="primary" type="submit">Send Instruction</button></div>
        </form>
        <div class="list-stack">
          ${state.teacherInstructions.map((i) => `
            <div class="list-item">
              <div><strong>${esc(i.subject)}</strong> (${esc(i.teacher)})<div class="muted">${esc(i.message)}${i.reply ? ` · Reply: "${esc(i.reply)}"` : ""}</div></div>
              <div class="list-item-actions"><span class="badge ${badgeClass(i.status)}">${esc(i.status)}</span></div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Teacher Support Tickets</h2></div>
        <form id="tkt-form" class="form-grid">
          <label class="field">Teacher <select name="teacher">${state.teachers.map((t) => `<option>${esc(t.name)}</option>`).join("")}</select></label>
          <label class="field">Priority <select name="priority"><option>High</option><option>Medium</option></select></label>
          <label class="field" style="grid-column:1/-1;">Issue <input name="title" required></label>
          <div class="form-actions"><button class="primary" type="submit">Create Ticket</button></div>
        </form>
        <div class="list-stack">
          ${state.teacherTickets.map((t) => `
            <div class="list-item">
              <div><strong>${esc(t.title)}</strong><div class="muted">${esc(t.id)} · ${esc(t.teacher)} · ${esc(t.priority)}</div></div>
              <div class="list-item-actions"><button class="sm" data-tkt-toggle="${esc(t.id)}">${t.status === "Open" ? "Resolve" : "Reopen"}</button></div>
            </div>
          `).join("")}
        </div>
      </div>
    </div>
  `;

  byId("tch-search").addEventListener("input", (e) => { ui.teacherSearch = e.target.value; renderTeachers(); });
  byId("add-teacher-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.teachers.unshift({
      id: "TCH-" + Date.now().toString().slice(-3),
      name: d.get("name"), email: d.get("email"), expertise: d.get("expertise"),
      status: "Active", courses: [], batches: [], studentsCount: 0,
    });
    save(`Added teacher ${d.get("name")}`);
  });
  view.querySelectorAll("[data-tch-edit]").forEach((b) => b.addEventListener("click", () => {
    const t = state.teachers.find((x) => x.id === b.dataset.tchEdit);
    if (!t) return;
    openModal(`Edit Teacher — ${t.name}`, `
      <form id="edit-tch-form" class="form-grid">
        <label class="field">Name <input name="name" value="${esc(t.name)}" required></label>
        <label class="field">Expertise <input name="expertise" value="${esc(t.expertise)}" required></label>
        <label class="field">Courses (comma-separated) <input name="courses" value="${esc(t.courses.join(", "))}"></label>
        <label class="field">Batches (comma-separated) <input name="batches" value="${esc(t.batches.join(", "))}"></label>
        <div class="form-actions"><button class="primary" type="submit">Save</button></div>
      </form>
    `, (root) => {
      root.querySelector("#edit-tch-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const d = new FormData(e.target);
        t.name = d.get("name");
        t.expertise = d.get("expertise");
        t.courses = String(d.get("courses")).split(",").map((x) => x.trim()).filter(Boolean);
        t.batches = String(d.get("batches")).split(",").map((x) => x.trim()).filter(Boolean);
        modal.close();
        save(`Updated ${t.name}`);
      });
    });
  }));
  view.querySelectorAll("[data-tch-pw]").forEach((b) => b.addEventListener("click", () => notify("Password reset initiated for teacher.")));
  view.querySelectorAll("[data-tch-toggle]").forEach((b) => b.addEventListener("click", () => {
    const t = state.teachers.find((x) => x.id === b.dataset.tchToggle);
    if (t) { t.status = t.status === "Active" ? "Inactive" : "Active"; save(`${t.name} marked ${t.status}`); }
  }));
  view.querySelectorAll("[data-tch-del]").forEach((b) => b.addEventListener("click", () => {
    state.teachers = state.teachers.filter((x) => x.id !== b.dataset.tchDel);
    save("Teacher removed.");
  }));
  byId("ins-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.teacherInstructions.unshift({ id: "INS-" + Date.now().toString().slice(-3), teacher: d.get("teacher"), subject: d.get("subject"), message: d.get("message"), status: "Sent", reply: "" });
    save("Instruction sent.");
  });
  byId("tkt-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.teacherTickets.unshift({ id: "TKT-" + Date.now().toString().slice(-3), teacher: d.get("teacher"), title: d.get("title"), priority: d.get("priority"), status: "Open" });
    save("Support ticket created.");
  });
  view.querySelectorAll("[data-tkt-toggle]").forEach((b) => b.addEventListener("click", () => {
    const t = state.teacherTickets.find((x) => x.id === b.dataset.tktToggle);
    if (t) { t.status = t.status === "Open" ? "Resolved" : "Open"; save(`Ticket ${t.id} ${t.status}`); }
  }));
}

function renderAdmins() {
  view.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Admin Directory</h2></div>
        <form id="add-admin-form" class="form-grid">
          <label class="field">Name <input name="name" required></label>
          <label class="field">Email <input name="email" type="email" required></label>
          <label class="field">Role <select name="role"><option>Operations Admin</option><option>Super Admin</option></select></label>
          <div class="form-actions"><button class="primary" type="submit">Add Admin</button></div>
        </form>
        <div class="list-stack">
          ${state.admins.map((a) => `
            <div class="list-item">
              <div><strong>${esc(a.name)}</strong> <span class="badge info">${esc(a.role)}</span><div class="muted">${esc(a.email)}</div></div>
              <div class="list-item-actions"><span class="badge ${badgeClass(a.status)}">${esc(a.status)}</span></div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Admin Messages</h2></div>
        <form id="adm-msg-form" class="form-grid">
          <label class="field">To <select name="to">${state.admins.map((a) => `<option>${esc(a.name)}</option>`).join("")}</select></label>
          <label class="field">Message <input name="text" required></label>
          <div class="form-actions"><button class="primary" type="submit">Send Message</button></div>
        </form>
        <div class="list-stack">
          ${state.adminMessages.map((m) => `
            <div class="list-item">
              <div><strong>${esc(m.from)} → ${esc(m.to)}</strong><div>${esc(m.text)}</div>${m.reply ? `<div class="muted">Reply: ${esc(m.reply)}</div>` : ""}</div>
              <div class="list-item-actions"><span class="badge good">Sent</span></div>
            </div>
          `).join("")}
        </div>
      </div>
    </div>
  `;
  byId("add-admin-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.admins.push({ id: "ADM-" + Date.now().toString().slice(-2), name: d.get("name"), email: d.get("email"), role: d.get("role"), status: "Active" });
    save("Admin added.");
  });
  byId("adm-msg-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.adminMessages.unshift({ id: "MSG-" + Date.now().toString().slice(-3), from: workspaceData.user?.username || "Karan Shah", to: d.get("to"), text: d.get("text"), reply: "" });
    save("Admin message sent.");
  });
}

function renderCourses() {
  const q = ui.courseSearch.toLowerCase();
  const list = state.courses.filter((c) =>
    (ui.courseStatus === "All" || c.status === ui.courseStatus) &&
    (!q || c.title.toLowerCase().includes(q) || c.teacher.toLowerCase().includes(q) || c.category.toLowerCase().includes(q))
  );

  view.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">Total Courses</span><span class="kpi-value">${state.courses.length}</span></div>
      <div class="kpi"><span class="kpi-label">Live</span><span class="kpi-value">${state.courses.filter((c) => c.status === "Live").length}</span></div>
      <div class="kpi"><span class="kpi-label">Ended / Draft</span><span class="kpi-value">${state.courses.filter((c) => c.status !== "Live").length}</span></div>
      <div class="kpi"><span class="kpi-label">Pending Proposals</span><span class="kpi-value">${state.courseProposals.filter((p) => p.status === "Pending").length}</span></div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Create Course</h2></div>
      <form id="add-course-form" class="form-grid">
        <label class="field">Title <input name="title" required></label>
        <label class="field">Category <input name="category" value="Price Action" required></label>
        <label class="field">Teacher <select name="teacher">${state.teachers.map((t) => `<option>${esc(t.name)}</option>`).join("")}</select></label>
        <label class="field">Status <select name="status"><option>Live</option><option>Draft</option></select></label>
        <div class="form-actions"><button class="primary" type="submit">Create Course</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Course Directory (${list.length})</h2>
        <div class="toolbar">
          <input id="crs-search" placeholder="Search course, teacher..." value="${esc(ui.courseSearch)}">
          <select id="crs-status"><option>All</option><option>Live</option><option>Draft</option><option>Ended</option></select>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Course</th><th>Teacher</th><th>Enrolled / Completed</th><th>Revenue / Due</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${list.map((c) => `
              <tr>
                <td><strong>${esc(c.title)}</strong><div class="muted">${esc(c.category)} · ${c.classesHeld} classes</div></td>
                <td>${esc(c.teacher)}</td>
                <td>${c.enrolled} enrolled · ${c.completed} completed</td>
                <td>${inr(c.revenue)}<div class="muted">${inr(c.outstanding)} due</div></td>
                <td><span class="badge ${badgeClass(c.status)}">${esc(c.status)}</span></td>
                <td class="actions-cell">
                  <div class="toolbar">
                    <button class="sm" data-crs-edit="${esc(c.id)}">Edit</button>
                    <button class="sm" data-crs-dup="${esc(c.id)}">Duplicate</button>
                    <button class="sm" data-crs-pub="${esc(c.id)}">${c.status === "Live" ? "Archive" : "Publish"}</button>
                    <button class="sm danger" data-crs-del="${esc(c.id)}">Delete</button>
                  </div>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Enrolments vs Completions</h2></div>
        <div class="bar-chart">
          ${state.courses.map((c) => {
            const pct = c.enrolled ? Math.round((c.completed / c.enrolled) * 100) : 0;
            return `<div class="bar-row"><strong>${esc(c.id)}</strong><div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div><span>${c.completed}/${c.enrolled} (${pct}%)</span></div>`;
          }).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Teacher Course Proposals</h2></div>
        <div class="list-stack">
          ${state.courseProposals.map((p) => `
            <div class="list-item">
              <div><strong>${esc(p.title)}</strong><div class="muted">${esc(p.teacher)} · ${esc(p.category)}</div></div>
              <div class="list-item-actions">
                <span class="badge ${badgeClass(p.status)}">${esc(p.status)}</span>
                ${p.status === "Pending" ? `<button class="sm primary" data-prp-ok="${esc(p.id)}">Approve</button><button class="sm danger" data-prp-no="${esc(p.id)}">Reject</button>` : ""}
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    </div>
  `;

  byId("crs-status").value = ui.courseStatus;
  byId("crs-search").addEventListener("input", (e) => { ui.courseSearch = e.target.value; renderCourses(); });
  byId("crs-status").addEventListener("change", (e) => { ui.courseStatus = e.target.value; renderCourses(); });
  byId("add-course-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.courses.unshift({
      id: "CRS-" + Date.now().toString().slice(-2),
      title: d.get("title"), category: d.get("category"), teacher: d.get("teacher"), status: d.get("status"),
      enrolled: 0, completed: 0, classesHeld: 0, revenue: 0, outstanding: 0, batches: ["Batch A"], books: [],
    });
    save(`Created course "${d.get("title")}"`);
  });

  view.querySelectorAll("[data-crs-edit]").forEach((b) => b.addEventListener("click", () => {
    const c = state.courses.find((x) => x.id === b.dataset.crsEdit);
    if (!c) return;
    openModal(`Edit Course — ${c.title}`, `
      <form id="edit-crs-form" class="form-grid">
        <label class="field">Title <input name="title" value="${esc(c.title)}" required></label>
        <label class="field">Teacher <input name="teacher" value="${esc(c.teacher)}" required></label>
        <label class="field">Batches <input name="batches" value="${esc(c.batches.join(", "))}"></label>
        <label class="field">Books <input name="books" value="${esc(c.books.join(", "))}"></label>
        <div class="form-actions"><button class="primary" type="submit">Save Course</button></div>
      </form>
    `, (root) => {
      root.querySelector("#edit-crs-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const d = new FormData(e.target);
        c.title = d.get("title");
        c.teacher = d.get("teacher");
        c.batches = String(d.get("batches")).split(",").map((x) => x.trim()).filter(Boolean);
        c.books = String(d.get("books")).split(",").map((x) => x.trim()).filter(Boolean);
        modal.close();
        save(`Updated ${c.title}`);
      });
    });
  }));
  view.querySelectorAll("[data-crs-dup]").forEach((b) => b.addEventListener("click", () => {
    const c = state.courses.find((x) => x.id === b.dataset.crsDup);
    if (c) { state.courses.unshift({ ...clone(c), id: "CRS-" + Date.now().toString().slice(-2), title: c.title + " (Copy)", status: "Draft" }); save("Course duplicated."); }
  }));
  view.querySelectorAll("[data-crs-pub]").forEach((b) => b.addEventListener("click", () => {
    const c = state.courses.find((x) => x.id === b.dataset.crsPub);
    if (c) { c.status = c.status === "Live" ? "Ended" : "Live"; save(`${c.title} marked ${c.status}`); }
  }));
  view.querySelectorAll("[data-crs-del]").forEach((b) => b.addEventListener("click", () => {
    state.courses = state.courses.filter((x) => x.id !== b.dataset.crsDel);
    save("Course deleted.");
  }));
  view.querySelectorAll("[data-prp-ok]").forEach((b) => b.addEventListener("click", () => {
    const p = state.courseProposals.find((x) => x.id === b.dataset.prpOk);
    if (p) {
      p.status = "Approved";
      state.courses.unshift({ id: "CRS-" + Date.now().toString().slice(-2), title: p.title, category: p.category, teacher: p.teacher, status: "Live", enrolled: 0, completed: 0, classesHeld: 0, revenue: 0, outstanding: 0, batches: ["Batch A"], books: [] });
      save(`Approved & published "${p.title}"`);
    }
  }));
  view.querySelectorAll("[data-prp-no]").forEach((b) => b.addEventListener("click", () => {
    const p = state.courseProposals.find((x) => x.id === b.dataset.prpNo);
    if (p) { p.status = "Rejected"; save(`Rejected "${p.title}"`); }
  }));
}

function renderLessons() {
  view.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">Total Lessons</span><span class="kpi-value">${state.lessons.length}</span></div>
      <div class="kpi"><span class="kpi-label">Published</span><span class="kpi-value">${state.lessons.filter((l) => l.status === "Published").length}</span></div>
      <div class="kpi"><span class="kpi-label">Pending Review</span><span class="kpi-value">${state.lessons.filter((l) => l.status === "Pending Review").length}</span></div>
      <div class="kpi"><span class="kpi-label">Resources</span><span class="kpi-value">${state.resources.length}</span></div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Add Lesson / Module</h2></div>
      <form id="add-lesson-form" class="form-grid">
        <label class="field">Course <select name="course">${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select></label>
        <label class="field">Module <input name="module" value="Module 1: Basics" required></label>
        <label class="field">Lesson Title <input name="title" required></label>
        <label class="field">Material Type <select name="type"><option>Video + CSV</option><option>PDF + Quiz</option><option>Worksheet</option></select></label>
        <div class="form-actions"><button class="primary" type="submit">Add Lesson</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header"><h2>Course Structure &amp; Publishing</h2></div>
      <div class="list-stack">
        ${state.lessons.map((l, idx) => `
          <div class="list-item">
            <div>
              <strong>${esc(l.title)}</strong> <span class="badge ${badgeClass(l.status)}">${esc(l.status)}</span>
              <div class="muted">${esc(l.course)} · ${esc(l.module)} · ${esc(l.type)} · ${l.required ? "Required" : "Optional"}</div>
            </div>
            <div class="list-item-actions">
              <button class="sm" data-les-up="${idx}" ${idx === 0 ? "disabled" : ""}>↑</button>
              <button class="sm" data-les-dn="${idx}" ${idx === state.lessons.length - 1 ? "disabled" : ""}>↓</button>
              <button class="sm" data-les-prev="${esc(l.id)}">Student Preview</button>
              <button class="sm" data-les-pub="${esc(l.id)}">${l.status === "Published" ? "Withdraw" : "Publish"}</button>
              <button class="sm danger" data-les-del="${esc(l.id)}">Delete</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Resource Library &amp; Material Upload</h2></div>
      <form id="res-form" class="form-grid">
        <label class="field">File Name <input name="name" placeholder="e.g. Breakout_Examples.pdf" required></label>
        <label class="field">Course <select name="course">${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select></label>
        <label class="field">Kind <select name="kind"><option>Book</option><option>Dataset</option><option>Worksheet</option></select></label>
        <div class="form-actions"><button class="primary" type="submit">Upload Resource (Temp)</button></div>
      </form>
      <div class="list-stack">
        ${state.resources.map((r) => `
          <div class="list-item">
            <div><strong>${esc(r.name)}</strong><div class="muted">${esc(r.course)} · ${esc(r.kind)} · ${esc(r.size)}</div></div>
            <div class="list-item-actions"><button class="sm danger" data-res-del="${esc(r.id)}">Remove</button></div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  byId("add-lesson-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.lessons.push({ id: "LES-" + Date.now().toString().slice(-3), course: d.get("course"), module: d.get("module"), title: d.get("title"), type: d.get("type"), status: "Draft", required: true, downloads: true, comments: true });
    save("Lesson added.");
  });
  view.querySelectorAll("[data-les-up]").forEach((b) => b.addEventListener("click", () => {
    const i = Number(b.dataset.lesUp);
    [state.lessons[i - 1], state.lessons[i]] = [state.lessons[i], state.lessons[i - 1]];
    save("Lesson moved up.");
  }));
  view.querySelectorAll("[data-les-dn]").forEach((b) => b.addEventListener("click", () => {
    const i = Number(b.dataset.lesDn);
    [state.lessons[i + 1], state.lessons[i]] = [state.lessons[i], state.lessons[i + 1]];
    save("Lesson moved down.");
  }));
  view.querySelectorAll("[data-les-prev]").forEach((b) => b.addEventListener("click", () => {
    const l = state.lessons.find((x) => x.id === b.dataset.lesPrev);
    if (l) openModal(`Student Preview — ${l.title}`, `<p><strong>Course:</strong> ${esc(l.course)}</p><p><strong>Module:</strong> ${esc(l.module)}</p><p>Downloads: ${l.downloads ? "Enabled" : "Disabled"} · Comments: ${l.comments ? "Enabled" : "Disabled"}</p>`);
  }));
  view.querySelectorAll("[data-les-pub]").forEach((b) => b.addEventListener("click", () => {
    const l = state.lessons.find((x) => x.id === b.dataset.lesPub);
    if (l) { l.status = l.status === "Published" ? "Draft" : "Published"; save(`Lesson "${l.title}" -> ${l.status}`); }
  }));
  view.querySelectorAll("[data-les-del]").forEach((b) => b.addEventListener("click", () => {
    state.lessons = state.lessons.filter((x) => x.id !== b.dataset.lesDel);
    save("Lesson deleted.");
  }));
  byId("res-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.resources.unshift({ id: "RES-" + Date.now().toString().slice(-3), name: d.get("name"), course: d.get("course"), kind: d.get("kind"), size: "1.2 MB" });
    save("Resource uploaded (temp).");
  });
  view.querySelectorAll("[data-res-del]").forEach((b) => b.addEventListener("click", () => {
    state.resources = state.resources.filter((x) => x.id !== b.dataset.resDel);
    save("Resource removed.");
  }));
}

function renderStrategies() {
  const list = state.strategies.filter((s) => ui.strategyStatus === "All" || s.status === ui.strategyStatus);
  const liveRules = workspaceData.rules.filter((r) => !r.archived);
  const liveStrategies = workspaceData.strategies || [];

  view.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h2>Connected Strategy &amp; Rule Studio (Staff Workspace)</h2>
        <div class="toolbar">
          <a class="btn-link primary" href="/rule-builder">Open Rule Builder ↗</a>
          <a class="btn-link primary" href="/strategy-builder">Open Strategy Builder ↗</a>
        </div>
      </div>
      <div class="grid-2">
        <div class="list-stack">
          <strong>Live Workspace Rules (${liveRules.length})</strong>
          ${liveRules.slice(0, 4).map((r) => `
            <div class="list-item">
              <div><strong>${esc(r.title)}</strong> <span class="badge ${badgeClass(r.state)}">${esc(r.state)}</span><div class="muted">Revision ${r.revision} · Join: ${esc(r.join)}</div></div>
              <div class="list-item-actions"><a class="btn-link sm" href="/rule-builder">Edit in Builder</a></div>
            </div>
          `).join("") || '<p class="muted">Open Rule Builder to create or publish staff rules.</p>'}
        </div>
        <div class="list-stack">
          <strong>Saved Staff Strategies (${liveStrategies.length})</strong>
          ${liveStrategies.slice(0, 4).map((s) => `
            <div class="list-item">
              <div><strong>${esc(s.config?.title || "Untitled")}</strong> <span class="badge info">${esc(s.config?.direction || "")}</span><div class="muted">${esc(s.config?.timeframe || "")} · Stop ${esc(s.config?.stop)}% / Target ${esc(s.config?.target)}%</div></div>
              <div class="list-item-actions"><a class="btn-link sm" href="/strategy-builder">Open Studio</a></div>
            </div>
          `).join("") || '<p class="muted">Open Strategy Builder to compose and save strategies.</p>'}
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Quick Strategy Entry (Temp Demo)</h2></div>
      <form id="add-strat-form" class="form-grid">
        <label class="field">Name <input name="name" required></label>
        <label class="field">Entry <input name="entry" required></label>
        <label class="field">Exit <input name="exit" required></label>
        <label class="field">Risk / Target <input name="risk" value="1% / 1:2 RR"></label>
        <div class="form-actions"><button class="primary" type="submit">Create Strategy</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Strategy Catalog (${list.length})</h2>
        <select id="str-status"><option>All</option><option>Draft</option><option>Pending</option><option>Approved</option><option>Rejected</option></select>
      </div>
      <div class="list-stack">
        ${list.map((s) => `
          <div class="list-item">
            <div><strong>${esc(s.name)}</strong> <span class="muted">${esc(s.version)} by ${esc(s.author)}</span><div class="muted">Entry: ${esc(s.entry)} · Exit: ${esc(s.exit)}</div></div>
            <div class="list-item-actions">
              <span class="badge ${badgeClass(s.status)}">${esc(s.status)}</span>
              <button class="sm" data-str-copy="${esc(s.id)}">Copy</button>
              <button class="sm" data-str-sub="${esc(s.id)}">${s.status === "Draft" ? "Submit Approval" : "Approve"}</button>
              <button class="sm danger" data-str-del="${esc(s.id)}">Delete</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Demo Rule Library</h2></div>
        <form id="rule-form" class="form-grid">
          <label class="field">Rule Name <input name="name" required></label>
          <label class="field">Category <input name="category" value="Momentum"></label>
          <label class="field" style="grid-column:1/-1;">Condition <input name="condition" required></label>
          <div class="form-actions"><button class="primary" type="submit">Add Rule</button></div>
        </form>
        <div class="list-stack">
          ${state.rules.map((r) => `
            <div class="list-item">
              <div><strong>${esc(r.name)}</strong> <span class="badge info">${esc(r.category)}</span><div class="muted">${esc(r.condition)}</div></div>
              <div class="list-item-actions"><button class="sm danger" data-rul-del="${esc(r.id)}">Delete</button></div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Strategy Packs &amp; Teacher Suggestions</h2></div>
        <div class="list-stack">
          ${state.strategyPacks.map((p) => `<div class="list-item"><div><strong>${esc(p.name)}</strong><div class="muted">${esc(p.strategies.join(", "))}</div></div><div class="list-item-actions"><span class="badge good">Pack</span></div></div>`).join("")}
          ${state.teacherSuggestions.map((g) => `<div class="list-item"><div><strong>${esc(g.strategy)}</strong> (${esc(g.teacher)})<div class="muted">${esc(g.note)}</div></div><div class="list-item-actions"><button class="sm" data-sug-reply="${esc(g.id)}">Reply</button></div></div>`).join("")}
        </div>
      </div>
    </div>
  `;

  byId("str-status").value = ui.strategyStatus;
  byId("str-status").addEventListener("change", (e) => { ui.strategyStatus = e.target.value; renderStrategies(); });
  byId("add-strat-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.strategies.unshift({ id: "STR-" + Date.now().toString().slice(-3), name: d.get("name"), author: workspaceData.user?.username || "Admin", version: "v1.0", status: "Draft", entry: d.get("entry"), exit: d.get("exit"), risk: d.get("risk"), target: "1:2 RR" });
    save("Strategy created.");
  });
  view.querySelectorAll("[data-str-copy]").forEach((b) => b.addEventListener("click", () => {
    const s = state.strategies.find((x) => x.id === b.dataset.strCopy);
    if (s) { state.strategies.unshift({ ...clone(s), id: "STR-" + Date.now().toString().slice(-3), name: s.name + " (Copy)", status: "Draft" }); save("Strategy copied."); }
  }));
  view.querySelectorAll("[data-str-sub]").forEach((b) => b.addEventListener("click", () => {
    const s = state.strategies.find((x) => x.id === b.dataset.strSub);
    if (s) { s.status = s.status === "Draft" ? "Pending" : "Approved"; save(`Strategy "${s.name}" -> ${s.status}`); }
  }));
  view.querySelectorAll("[data-str-del]").forEach((b) => b.addEventListener("click", () => {
    state.strategies = state.strategies.filter((x) => x.id !== b.dataset.strDel);
    save("Strategy deleted.");
  }));
  byId("rule-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.rules.unshift({ id: "RUL-" + Date.now().toString().slice(-3), name: d.get("name"), category: d.get("category"), condition: d.get("condition") });
    save("Rule added.");
  });
  view.querySelectorAll("[data-rul-del]").forEach((b) => b.addEventListener("click", () => {
    state.rules = state.rules.filter((x) => x.id !== b.dataset.rulDel);
    save("Rule removed.");
  }));
  view.querySelectorAll("[data-sug-reply]").forEach((b) => b.addEventListener("click", () => notify("Replied to teacher suggestion (temp).")));
}

function renderSimulator() {
  view.innerHTML = `
    <div class="grid-2">
      ${["free", "pro"].map((key) => {
        const p = state.simulator[key];
        return `
          <form class="card sim-plan-form" data-plan="${key}">
            <div class="card-header"><h2>${esc(p.label)}</h2><span class="badge good">${key.toUpperCase()}</span></div>
            <label class="field">Available Stocks Limit <input type="number" name="stocksLimit" value="${p.stocksLimit}" min="1"></label>
            <label class="field">Active Strategies Limit <input type="number" name="strategiesLimit" value="${p.strategiesLimit}" min="1"></label>
            <label class="field">Daily Virtual Trades <input type="number" name="dailyTrades" value="${p.dailyTrades}" min="1"></label>
            <label class="check-row"><input type="checkbox" name="backtest" ${p.backtest ? "checked" : ""}> Enable Backtesting (Past Data)</label>
            <label class="check-row"><input type="checkbox" name="forwardTest" ${p.forwardTest ? "checked" : ""}> Enable Forward Testing (New Data)</label>
            <label class="check-row"><input type="checkbox" name="liveReplay" ${p.liveReplay ? "checked" : ""}> Enable Live Market Replay</label>
            <div class="form-actions"><button class="primary" type="submit">Save ${esc(p.label)}</button></div>
          </form>
        `;
      }).join("")}
    </div>
  `;
  view.querySelectorAll(".sim-plan-form").forEach((form) => form.addEventListener("submit", (e) => {
    e.preventDefault();
    const key = form.dataset.plan;
    const d = new FormData(form);
    state.simulator[key] = {
      ...state.simulator[key],
      stocksLimit: Number(d.get("stocksLimit")),
      strategiesLimit: Number(d.get("strategiesLimit")),
      dailyTrades: Number(d.get("dailyTrades")),
      backtest: d.get("backtest") === "on",
      forwardTest: d.get("forwardTest") === "on",
      liveReplay: d.get("liveReplay") === "on",
    };
    save(`Updated ${state.simulator[key].label} simulator limits.`);
  }));
}

function renderClasses() {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  view.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><span class="kpi-label">Total Classes</span><span class="kpi-value">${state.classes.length}</span></div>
      <div class="kpi"><span class="kpi-label">Live Now</span><span class="kpi-value">${state.classes.filter((c) => c.status === "Live").length}</span></div>
      <div class="kpi"><span class="kpi-label">Upcoming</span><span class="kpi-value">${state.classes.filter((c) => c.status === "Upcoming").length}</span></div>
      <div class="kpi"><span class="kpi-label">Avg Attendance</span><span class="kpi-value">89%</span></div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Schedule Class</h2></div>
      <form id="add-class-form" class="form-grid">
        <label class="field">Title <input name="title" required></label>
        <label class="field">Course <select name="course">${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select></label>
        <label class="field">Teacher <select name="teacher">${state.teachers.map((t) => `<option>${esc(t.name)}</option>`).join("")}</select></label>
        <label class="field">Day <select name="day">${days.map((d) => `<option>${d}</option>`).join("")}</select></label>
        <label class="field">Time <input name="time" value="19:30" required></label>
        <div class="form-actions"><button class="primary" type="submit">Schedule Class</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header"><h2>Weekly Timetable</h2></div>
      <div class="week-grid">
        ${days.map((d) => `
          <div class="day-col">
            <h4>${d}</h4>
            ${state.classes.filter((c) => c.day === d).map((c) => `
              <div class="day-slot"><strong>${esc(c.time)}</strong> · ${esc(c.title)}<div class="muted">${esc(c.teacher)}</div></div>
            `).join("") || '<span class="muted">No classes</span>'}
          </div>
        `).join("")}
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Classes, Live Controls &amp; Attendance</h2></div>
      <div class="list-stack">
        ${state.classes.map((c) => `
          <div class="list-item">
            <div>
              <strong>${esc(c.title)}</strong> <span class="badge ${badgeClass(c.status)}">${esc(c.status)}</span>
              <div class="muted">${esc(c.day)} ${esc(c.time)} · ${esc(c.course)} · ${esc(c.teacher)} · Attendance: ${c.attended}/${c.enrolled}</div>
            </div>
            <div class="list-item-actions">
              <button class="sm primary" data-cls-live="${esc(c.id)}">${c.status === "Live" ? "End Session" : "Start Live"}</button>
              <button class="sm" data-cls-att="${esc(c.id)}">Attendance</button>
              <button class="sm danger" data-cls-del="${esc(c.id)}">Remove</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  byId("add-class-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.classes.unshift({ id: "CLS-" + Date.now().toString().slice(-3), title: d.get("title"), course: d.get("course"), batch: "Batch A", teacher: d.get("teacher"), day: d.get("day"), time: d.get("time"), status: "Upcoming", enrolled: 25, attended: 0, capacity: 40, chat: true, recording: true, reminder: "30 mins before" });
    save("Class scheduled.");
  });
  view.querySelectorAll("[data-cls-live]").forEach((b) => b.addEventListener("click", () => {
    const c = state.classes.find((x) => x.id === b.dataset.clsLive);
    if (c) { c.status = c.status === "Live" ? "Completed" : "Live"; save(`${c.title} -> ${c.status}`); }
  }));
  view.querySelectorAll("[data-cls-att]").forEach((b) => b.addEventListener("click", () => {
    const c = state.classes.find((x) => x.id === b.dataset.clsAtt);
    if (c) openModal(`Attendance — ${c.title}`, `<p>Enrolled: ${c.enrolled} · Attended: ${c.attended} · Absentees: ${Math.max(0, c.enrolled - c.attended)}</p><p class="muted">Recording: ${c.recording ? "On" : "Off"} · Chat: ${c.chat ? "On" : "Off"} · Reminder: ${esc(c.reminder)}</p>`);
  }));
  view.querySelectorAll("[data-cls-del]").forEach((b) => b.addEventListener("click", () => {
    state.classes = state.classes.filter((x) => x.id !== b.dataset.clsDel);
    save("Class removed.");
  }));
}

function renderAssignments() {
  view.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>Create Assignment</h2><span class="badge info">Accepts Excel (.xlsx/.xls) &amp; CSV (.csv)</span></div>
      <form id="add-asg-form" class="form-grid">
        <label class="field">Title <input name="title" required></label>
        <label class="field">Course <select name="course">${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select></label>
        <label class="field">Due Date <input type="date" name="due" value="2027-01-10" required></label>
        <label class="field">Marks <input type="number" name="marks" value="50" required></label>
        <label class="field">Upload CSV / Excel File <input type="file" name="dataFile" accept=".csv,.xlsx,.xls"></label>
        <div class="form-actions"><button class="primary" type="submit">Create Assignment</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header"><h2>Assignments &amp; Submissions</h2></div>
      <div class="list-stack">
        ${state.assignments.map((a) => `
          <div class="list-item">
            <div><strong>${esc(a.title)}</strong> <span class="badge ${badgeClass(a.status)}">${esc(a.status)}</span><div class="muted">${esc(a.course)} · Due ${esc(a.due)} · ${a.completed} submitted / ${a.pending} pending${a.file ? ` · File: ${esc(a.file)}` : ""}</div></div>
            <div class="list-item-actions">
              <button class="sm" data-asg-sub="${esc(a.id)}">View Submissions</button>
              <button class="sm" data-asg-rem="${esc(a.id)}">Remind Pending</button>
              <button class="sm danger" data-asg-del="${esc(a.id)}">Delete</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  byId("add-asg-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const file = d.get("dataFile");
    const fileName = file && file.name ? file.name : "";
    state.assignments.unshift({ id: "ASG-" + Date.now().toString().slice(-3), title: d.get("title"), course: d.get("course"), module: "Module 1", due: d.get("due"), marks: Number(d.get("marks")), status: "Live", completed: 0, pending: 20, file: fileName });
    save(fileName ? `Assignment created with ${fileName}.` : "Assignment created.");
  });
  view.querySelectorAll("[data-asg-sub]").forEach((b) => b.addEventListener("click", () => {
    const subs = state.submissions.filter((s) => s.assignmentId === b.dataset.asgSub);
    openModal("Student Submissions", subs.map((s) => `<div class="list-item"><div><strong>${esc(s.student)}</strong><div class="muted">${esc(s.notes)}</div></div><div class="list-item-actions"><span class="badge ${badgeClass(s.status)}">${s.score !== null ? `${s.score} marks` : "Pending"}</span></div></div>`).join("") || '<p class="muted">No submissions yet.</p>');
  }));
  view.querySelectorAll("[data-asg-rem]").forEach((b) => b.addEventListener("click", () => notify("Reminder sent to students with pending work.")));
  view.querySelectorAll("[data-asg-del]").forEach((b) => b.addEventListener("click", () => {
    state.assignments = state.assignments.filter((x) => x.id !== b.dataset.asgDel);
    save("Assignment deleted.");
  }));
}

function renderPayments() {
  const list = state.payments
    .filter((p) => ui.paymentStatus === "All" || p.status === ui.paymentStatus)
    .sort((a, b) => (a.status === "Paid") - (b.status === "Paid"));
  const maxCourseRev = Math.max(...state.courses.map((c) => c.revenue), 1);

  view.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>Record Offline Payment</h2></div>
      <form id="add-pay-form" class="form-grid">
        <label class="field">Student <select name="student">${state.students.map((s) => `<option>${esc(s.name)}</option>`).join("")}</select></label>
        <label class="field">Course <select name="course">${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select></label>
        <label class="field">Amount (₹) <input type="number" name="amount" value="4500" required></label>
        <label class="field">Mode <select name="mode"><option>Cash</option><option>UPI</option><option>Bank Transfer</option></select></label>
        <div class="form-actions"><button class="primary" type="submit">Record Payment</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Payments &amp; Transactions (${list.length})</h2>
        <div class="toolbar">
          <select id="pay-status"><option>All</option><option>Pending</option><option>Overdue</option><option>Paid</option><option>Refunded</option></select>
          <button id="pay-export" type="button" class="sm">Export CSV</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>Student</th><th>Course</th><th>Amount</th><th>Mode / Date</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${list.map((p) => `
              <tr>
                <td><strong>${esc(p.id)}</strong></td>
                <td>${esc(p.student)}</td>
                <td>${esc(p.course)}</td>
                <td>${inr(p.amount)}</td>
                <td>${esc(p.mode)} · ${esc(p.date)}</td>
                <td><span class="badge ${badgeClass(p.status)}">${esc(p.status)}</span></td>
                <td class="actions-cell">
                  <div class="toolbar">
                    ${p.status !== "Paid" ? `<button class="sm primary" data-pay-ok="${esc(p.id)}">Verify Paid</button>` : ""}
                    <button class="sm" data-pay-rec="${esc(p.id)}">Receipt</button>
                    <button class="sm" data-pay-rem="${esc(p.id)}">Remind</button>
                    ${p.status === "Paid" ? `<button class="sm danger" data-pay-ref="${esc(p.id)}">Refund</button>` : ""}
                  </div>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Revenue by Course</h2></div>
      <div class="bar-chart">
        ${state.courses.map((c) => `
          <div class="bar-row">
            <strong>${esc(c.title)}</strong>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round((c.revenue / maxCourseRev) * 100)}%"></div></div>
            <span>${inr(c.revenue)}</span>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  byId("pay-status").value = ui.paymentStatus;
  byId("pay-status").addEventListener("change", (e) => { ui.paymentStatus = e.target.value; renderPayments(); });
  byId("pay-export").addEventListener("click", () => downloadCsv("payments.csv", [["ID", "Student", "Course", "Amount", "Mode", "Date", "Status"], ...list.map((p) => [p.id, p.student, p.course, p.amount, p.mode, p.date, p.status])]));
  byId("add-pay-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.payments.unshift({ id: "PAY-" + Date.now().toString().slice(-3), student: d.get("student"), course: d.get("course"), amount: Number(d.get("amount")), mode: d.get("mode"), date: "2026-12-30", status: "Paid" });
    save("Offline payment recorded.");
  });
  view.querySelectorAll("[data-pay-ok]").forEach((b) => b.addEventListener("click", () => {
    const p = state.payments.find((x) => x.id === b.dataset.payOk);
    if (p) { p.status = "Paid"; save(`Payment ${p.id} verified.`); }
  }));
  view.querySelectorAll("[data-pay-ref]").forEach((b) => b.addEventListener("click", () => {
    const p = state.payments.find((x) => x.id === b.dataset.payRef);
    if (p) { p.status = "Refunded"; save(`Refunded ${p.id}.`); }
  }));
  view.querySelectorAll("[data-pay-rem]").forEach((b) => b.addEventListener("click", () => notify("Fee reminder sent.")));
  view.querySelectorAll("[data-pay-rec]").forEach((b) => b.addEventListener("click", () => {
    const p = state.payments.find((x) => x.id === b.dataset.payRec);
    if (p) openModal(`Receipt — ${p.id}`, `<p><strong>Student:</strong> ${esc(p.student)}</p><p><strong>Course:</strong> ${esc(p.course)}</p><p><strong>Amount:</strong> ${inr(p.amount)} (${esc(p.mode)})</p><p><strong>Status:</strong> ${esc(p.status)} · Date: ${esc(p.date)}</p>`);
  }));
}

function renderSubscriptions() {
  const subs = state.subscriptions.filter((s) => ui.subStatus === "All" || s.status === ui.subStatus);
  view.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>Subscription Plans</h2></div>
      <form id="add-plan-form" class="form-grid">
        <label class="field">Plan Name <input name="name" required></label>
        <label class="field">Price (₹) <input type="number" name="price" value="1999" required></label>
        <label class="field">Duration <input name="duration" value="30 days" required></label>
        <label class="field">Access Limit <input name="limit" value="All Courses + Simulator" required></label>
        <div class="form-actions"><button class="primary" type="submit">Add Plan</button></div>
      </form>
      <div class="grid-3">
        ${state.plans.map((p) => `<div class="list-item"><div><strong>${esc(p.name)}</strong> — ${inr(p.price)}<div class="muted">${esc(p.duration)} · ${esc(p.limit)} · ${p.activeUsers} users</div></div><div class="list-item-actions"><span class="badge good">Plan</span></div></div>`).join("")}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Student Subscriptions</h2>
        <select id="sub-status"><option>All</option><option>Active</option><option>Expiring</option><option>Expired</option></select>
      </div>
      <div class="list-stack">
        ${subs.map((s) => `
          <div class="list-item">
            <div><strong>${esc(s.student)}</strong> — ${esc(s.plan)}<div class="muted">Expires: ${esc(s.expires)} · Auto-renew: ${s.autoRenew ? "On" : "Off"}</div></div>
            <div class="list-item-actions">
              <span class="badge ${badgeClass(s.status)}">${esc(s.status)}</span>
              <button class="sm" data-sub-ren="${esc(s.id)}">Renew</button>
              <button class="sm" data-sub-auto="${esc(s.id)}">Toggle Auto-Renew</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
  byId("sub-status").value = ui.subStatus;
  byId("sub-status").addEventListener("change", (e) => { ui.subStatus = e.target.value; renderSubscriptions(); });
  byId("add-plan-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.plans.push({ id: "PLN-" + Date.now().toString().slice(-2), name: d.get("name"), price: Number(d.get("price")), duration: d.get("duration"), limit: d.get("limit"), activeUsers: 0 });
    save("Subscription plan added.");
  });
  view.querySelectorAll("[data-sub-ren]").forEach((b) => b.addEventListener("click", () => {
    const s = state.subscriptions.find((x) => x.id === b.dataset.subRen);
    if (s) { s.status = "Active"; s.expires = "2027-12-30"; save(`Renewed ${s.student}'s subscription.`); }
  }));
  view.querySelectorAll("[data-sub-auto]").forEach((b) => b.addEventListener("click", () => {
    const s = state.subscriptions.find((x) => x.id === b.dataset.subAuto);
    if (s) { s.autoRenew = !s.autoRenew; save(`Auto-renew ${s.autoRenew ? "enabled" : "disabled"}.`); }
  }));
}

function renderCertificates() {
  const verified = ui.verifyCertId ? state.certificates.find((c) => c.id.toLowerCase() === ui.verifyCertId.trim().toLowerCase()) : null;
  view.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2>Issue Certificate</h2></div>
        <form id="issue-cert-form" class="form-grid">
          <label class="field">Student <select name="student">${state.students.map((s) => `<option>${esc(s.name)}</option>`).join("")}</select></label>
          <label class="field">Course <select name="course">${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select></label>
          <label class="field">Template <select name="template"><option>Classic Teal</option><option>Executive Grey</option></select></label>
          <div class="form-actions"><button class="primary" type="submit">Issue Certificate</button></div>
        </form>
      </div>

      <div class="card">
        <div class="card-header"><h2>Verify by Certificate ID</h2></div>
        <div class="toolbar">
          <input id="cert-lookup" placeholder="e.g. CERT-2026-001" value="${esc(ui.verifyCertId)}">
          <button id="cert-check" type="button" class="primary">Verify</button>
        </div>
        ${ui.verifyCertId ? (verified ? `<p class="badge good">Valid: ${esc(verified.student)} — ${esc(verified.course)} (${esc(verified.status)})</p>` : `<p class="badge bad">No certificate found for "${esc(ui.verifyCertId)}"</p>`) : '<p class="muted">Enter a certificate ID to verify authenticity.</p>'}
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Certificate Register</h2></div>
      <div class="list-stack">
        ${state.certificates.map((c) => `
          <div class="list-item">
            <div><strong>${esc(c.id)}</strong> — ${esc(c.student)}<div class="muted">${esc(c.course)} · ${esc(c.template)} · Issued: ${esc(c.issuedOn)}</div></div>
            <div class="list-item-actions">
              <span class="badge ${badgeClass(c.status)}">${esc(c.status)}</span>
              <button class="sm" data-cert-prev="${esc(c.id)}">Preview</button>
              <button class="sm" data-cert-rev="${esc(c.id)}">${c.status === "Revoked" ? "Reissue" : "Revoke"}</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
  byId("issue-cert-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.certificates.unshift({ id: "CERT-2026-" + Date.now().toString().slice(-3), student: d.get("student"), course: d.get("course"), template: d.get("template"), status: "Issued", issuedOn: "2026-12-30" });
    save("Certificate issued.");
  });
  byId("cert-check").addEventListener("click", () => { ui.verifyCertId = byId("cert-lookup").value; renderCertificates(); });
  view.querySelectorAll("[data-cert-prev]").forEach((b) => b.addEventListener("click", () => {
    const c = state.certificates.find((x) => x.id === b.dataset.certPrev);
    if (c) openModal(`Certificate Preview — ${c.id}`, `<div style="border:2px solid #0f766e;padding:18px;border-radius:10px;text-align:center;"><h3>${esc(state.academy.name)}</h3><p class="muted">Certificate of Completion (${esc(c.template)})</p><h2 style="margin:10px 0;">${esc(c.student)}</h2><p>Completed <strong>${esc(c.course)}</strong></p><p class="muted" style="margin-top:8px;">ID: ${esc(c.id)} · Status: ${esc(c.status)}</p></div>`);
  }));
  view.querySelectorAll("[data-cert-rev]").forEach((b) => b.addEventListener("click", () => {
    const c = state.certificates.find((x) => x.id === b.dataset.certRev);
    if (c) { c.status = c.status === "Revoked" ? "Issued" : "Revoked"; save(`Certificate ${c.id} -> ${c.status}`); }
  }));
}

function renderReports() {
  const rows = ui.reportTab === "student"
    ? state.students.filter((s) => ui.reportCourse === "All" || s.course === ui.reportCourse).map((s) => [s.id, s.name, s.course, `${s.attendance}%`, `${s.progress}%`, `${s.avgScore}%`])
    : ui.reportTab === "teaching"
    ? state.teachers.map((t) => [t.id, t.name, t.expertise, t.courses.join(", "), t.studentsCount, t.status])
    : ui.reportTab === "assessment"
    ? state.assignments.map((a) => [a.id, a.title, a.course, a.marks, a.completed, a.pending])
    : state.payments.map((p) => [p.id, p.student, p.course, p.amount, p.mode, p.status]);

  const headers = {
    student: ["ID", "Student", "Course", "Attendance", "Progress", "Avg Score"],
    teaching: ["ID", "Teacher", "Expertise", "Courses", "Students", "Status"],
    assessment: ["ID", "Assignment", "Course", "Marks", "Submitted", "Pending"],
    financial: ["ID", "Student", "Course", "Amount", "Mode", "Status"],
  }[ui.reportTab];

  view.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div class="tabs">
          ${["student", "teaching", "assessment", "financial"].map((t) => `<button class="tab-btn" data-rep-tab="${t}" aria-selected="${ui.reportTab === t}">${t[0].toUpperCase() + t.slice(1)} Report</button>`).join("")}
        </div>
        <div class="toolbar">
          <select id="rep-course"><option>All</option>${state.courses.map((c) => `<option>${esc(c.title)}</option>`).join("")}</select>
          <button id="rep-csv" class="primary sm">Export CSV / Excel</button>
          <button id="rep-pdf" class="sm">Print / PDF</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
          <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>
        </table>
      </div>
    </div>
  `;
  byId("rep-course").value = ui.reportCourse;
  byId("rep-course").addEventListener("change", (e) => { ui.reportCourse = e.target.value; renderReports(); });
  view.querySelectorAll("[data-rep-tab]").forEach((b) => b.addEventListener("click", () => { ui.reportTab = b.dataset.repTab; renderReports(); }));
  byId("rep-csv").addEventListener("click", () => downloadCsv(`${ui.reportTab}_report.csv`, [headers, ...rows]));
  byId("rep-pdf").addEventListener("click", () => window.print());
}

function renderApprovals() {
  view.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h2>Review &amp; Approval Queue</h2>
        <button id="bulk-approve" class="primary sm">Approve All Pending</button>
      </div>
      <div class="list-stack">
        ${state.approvals.map((a) => `
          <div class="list-item">
            <div><strong>${esc(a.title)}</strong> <span class="badge info">${esc(a.type)}</span><div class="muted">Submitted by ${esc(a.submittedBy)}${a.comment ? ` · Comment: ${esc(a.comment)}` : ""}</div></div>
            <div class="list-item-actions">
              <span class="badge ${badgeClass(a.status)}">${esc(a.status)}</span>
              <button class="sm primary" data-apr-ok="${esc(a.id)}">Approve</button>
              <button class="sm danger" data-apr-no="${esc(a.id)}">Reject</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
  byId("bulk-approve").addEventListener("click", () => {
    state.approvals.forEach((a) => { if (a.status === "Pending") a.status = "Approved"; });
    save("All pending items approved.");
  });
  view.querySelectorAll("[data-apr-ok]").forEach((b) => b.addEventListener("click", () => {
    const a = state.approvals.find((x) => x.id === b.dataset.aprOk);
    if (a) { a.status = "Approved"; save(`Approved "${a.title}"`); }
  }));
  view.querySelectorAll("[data-apr-no]").forEach((b) => b.addEventListener("click", () => {
    const a = state.approvals.find((x) => x.id === b.dataset.aprNo);
    if (a) { a.status = "Rejected"; a.comment = "Needs revision"; save(`Rejected "${a.title}"`); }
  }));
}

function renderSettings() {
  view.innerHTML = `
    <div class="grid-2">
      <form id="academy-settings-form" class="card">
        <div class="card-header"><h2>Academy &amp; Security Settings</h2></div>
        <label class="field">Academy Name <input name="name" value="${esc(state.academy.name)}" required></label>
        <label class="field">Timezone <input name="timezone" value="${esc(state.academy.timezone)}" required></label>
        <label class="field">Currency <input name="currency" value="${esc(state.academy.currency)}" required></label>
        <label class="check-row"><input type="checkbox" name="allowSignup" ${state.academy.allowSignup ? "checked" : ""}> Allow Public Student Sign-up</label>
        <label class="check-row"><input type="checkbox" name="twoFactorEnabled" ${state.academy.twoFactorEnabled ? "checked" : ""}> Require Two-Factor Authentication (2FA)</label>
        <label class="check-row"><input type="checkbox" name="maintenanceMode" ${state.academy.maintenanceMode ? "checked" : ""}> Enable Maintenance Mode</label>
        <div class="form-actions"><button class="primary" type="submit">Save Settings</button></div>
      </form>

      <div class="card">
        <div class="card-header"><h2>Roles, Integrations &amp; Backups</h2></div>
        <div class="list-stack">
          ${state.roles.map((r) => `<div class="list-item"><div><strong>${esc(r.role)}</strong><div class="muted">${esc(r.permissions)}</div></div><div class="list-item-actions"><span class="badge info">Role</span></div></div>`).join("")}
          <div class="list-item"><div><strong>Integrations</strong><div class="muted">Google Meet · Angel One SmartAPI · Cloud Storage</div></div><div class="list-item-actions"><span class="badge good">Connected</span></div></div>
          <div class="list-item">
            <div><strong>Data Backup</strong><div class="muted">Last backup: ${esc(state.academy.lastBackup)}</div></div>
            <div class="list-item-actions"><button id="run-backup" class="primary sm">Run Backup Now</button></div>
          </div>
        </div>
      </div>
    </div>
  `;
  byId("academy-settings-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    state.academy.name = d.get("name");
    state.academy.timezone = d.get("timezone");
    state.academy.currency = d.get("currency");
    state.academy.allowSignup = d.get("allowSignup") === "on";
    state.academy.twoFactorEnabled = d.get("twoFactorEnabled") === "on";
    state.academy.maintenanceMode = d.get("maintenanceMode") === "on";
    save("Academy settings saved.");
  });
  byId("run-backup").addEventListener("click", () => {
    state.academy.lastBackup = new Date().toLocaleString("en-IN") + " (Temp)";
    save("Backup snapshot completed.");
  });
}

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentSection = btn.dataset.section;
    render();
  });
});

byId("reset-demo").addEventListener("click", () => {
  state = clone(INITIAL_DATA);
  save("Temporary demo data reset to defaults.");
});

updateChrome();
render();
hydrateWorkspace();
