import { mountLiveChart } from "./app.js?v=8";

const root = document.getElementById("strategy-replay");
if (location.pathname === "/my-strategies" && root) {
  root.hidden = false;
  mountLiveChart(root, { showHeader: true });

  document.addEventListener("click", (event) => {
    if (!event.target.closest("[data-preview]")) return;
    root.scrollIntoView({ block: "start", behavior: "smooth" });
  });
}
