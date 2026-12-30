import { ChartView } from "./chart-view.js";

const byId = (id) => document.getElementById(id);
const views = ["teacher", "student", "admin", "assignment"];
const decisions = [...document.querySelectorAll("[data-side]")];
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 4 });
const chart = new ChartView({
  canvas: byId("chart"),
  latest: byId("latest"),
  zoomIn: byId("zoom-in"),
  zoomOut: byId("zoom-out"),
  fields: Object.fromEntries(["open", "high", "low", "close", "volume"].map((field) => [field, byId(field)])),
  time: byId("candle-time"),
  tooltip: byId("candle-tooltip"),
});

let viewVersion = 0;
let assignmentId;
let question;

function show(view) {
  for (const id of views) byId(id).hidden = id !== view;
  byId("page-error").hidden = true;
  return ++viewVersion;
}

function feedback(id, text, error = false) {
  const element = byId(id);
  element.textContent = text;
  element.dataset.error = String(error);
}

async function request(path, options = {}) {
  const response = await fetch("/api/classroom" + path, options);
  const payload = await response.json();
  if (!response.ok) {
    const error = new Error(typeof payload.detail === "string" ? payload.detail : "Please check the submitted information.");
    error.status = response.status;
    if (response.status === 401) location.replace("/login");
    throw error;
  }
  return payload;
}

function post(path, data) {
  return request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

function showUser(user) {
  byId("identity").textContent = user.username + " · " + user.role;
  byId("user-menu").hidden = false;
  const navigation = byId("workspace-nav");
  const audience = user.role === "student" ? "student" : "staff";
  for (const link of navigation.querySelectorAll("[data-audience]")) {
    const target = link.dataset.audience;
    link.hidden = target === "admin" || target === "teacher" ? user.role !== target : target !== audience;
  }
  navigation.hidden = false;
  if (user.role === "student") showCourses();
  else show(user.role);
}

async function showCourses() {
  const version = show("student");
  const list = byId("course-list");
  list.replaceChildren();
  feedback("course-feedback", "Loading courses…");
  try {
    const lessons = await request("/lessons");
    if (version !== viewVersion) return;

    for (const lesson of lessons) {
      const card = document.createElement("article");
      card.className = "course-card";
      const title = document.createElement("h3");
      title.textContent = lesson.name;
      const meet = document.createElement("a");
      meet.className = "classroom-link";
      meet.href = lesson.meet_url;
      meet.target = "_blank";
      meet.rel = "noopener noreferrer";
      meet.textContent = "Join Google Meet";
      const assignment = document.createElement("button");
      assignment.type = "button";
      assignment.className = "primary";
      assignment.textContent = "Open assignment";
      assignment.addEventListener("click", () => openAssignment(lesson.id, lesson.name));
      card.append(title, meet, assignment);
      list.append(card);
    }
    feedback("course-feedback", lessons.length ? "" : "No lessons have been published yet.");
  } catch (error) {
    if (version === viewVersion) feedback("course-feedback", error.message, true);
  }
}

async function openAssignment(id, name) {
  const version = show("assignment");
  assignmentId = id;
  byId("assignment-title").textContent = name || byId("assignment-title").textContent;
  byId("quiz").hidden = true;
  feedback("assignment-feedback", "Loading assignment…");
  try {
    const state = await request("/lessons/" + id + "/assignment");
    if (version !== viewVersion) return;

    byId("assignment-title").textContent = state.lesson;
    if (state.candles === null) {
      feedback("assignment-feedback", "Assignment complete · " + state.score + " / " + state.total + " points");
      return;
    }

    question = state;
    feedback("assignment-feedback", "");
    byId("question").textContent = "Question " + (state.answered + 1) + " of " + state.total;
    byId("question-score").textContent = state.score + " / " + state.total + " points";
    byId("result").hidden = true;
    byId("decision").hidden = false;
    byId("quiz").hidden = false;
    for (const button of decisions) button.disabled = false;
    chart.setCandles(state.candles, true);
  } catch (error) {
    if (version === viewVersion) feedback("assignment-feedback", error.message, true);
  }
}

byId("lesson-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  button.disabled = true;
  const version = viewVersion;
  feedback("lesson-feedback", "Publishing lesson…");
  try {
    const lesson = await request("/lessons", { method: "POST", body: new FormData(form) });
    if (version !== viewVersion) return;
    form.reset();
    feedback("lesson-feedback", lesson.name + " published with " + lesson.question_count + " questions.");
  } catch (error) {
    if (version === viewVersion) feedback("lesson-feedback", error.message, true);
  } finally {
    button.disabled = false;
  }
});

for (const button of decisions) {
  button.addEventListener("click", async () => {
    for (const option of decisions) option.disabled = true;
    const version = viewVersion;
    feedback("assignment-feedback", "");
    try {
      const result = await post("/lessons/" + assignmentId + "/answer", {
        question: question.answered + 1,
        side: button.dataset.side,
      });
      if (version !== viewVersion) return;
      chart.setCandles([...question.candles, result.outcome]);
      byId("question-score").textContent = result.score + " / " + question.total + " points";
      const amount = result.pnl > 0 ? "Profit " + money.format(result.pnl)
        : result.pnl < 0 ? "Loss " + money.format(-result.pnl) : "Break-even";
      byId("result-text").textContent = button.textContent + " · Entry " + money.format(result.outcome.open) +
        " · Exit " + money.format(result.outcome.close) + " · " + amount + " · " + result.points + (result.points === 1 ? " point" : " points");
      byId("decision").hidden = true;
      byId("result").hidden = false;
      byId("next").textContent = question.answered + 1 === question.total ? "See final score" : "Next question";
      byId("next").focus();
    } catch (error) {
      if (version !== viewVersion) return;
      feedback("assignment-feedback", error.message, true);
      for (const option of decisions) option.disabled = false;
    }
  });
}
byId("next").addEventListener("click", () => openAssignment(assignmentId));
byId("back").addEventListener("click", showCourses);

request("/me").then(showUser).catch((error) => {
  if (error.status === 401) return;
  feedback("page-error", error.message, true);
  byId("page-error").hidden = false;
});
