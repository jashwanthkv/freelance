import { PracticeSession, loadPracticeAccount } from "./practice.js";
import { renderTradeSummary, summaryMarkup } from "./practice-ui.js";

export function mountMarketPractice(root, summary, {user, markers, currentPrice}) {
  const storageKey = `dda.chart.virtual-account.v2:${user.username}`;
  root.innerHTML = `<div class="practice-heading"><h2>Virtual trading</h2>
    <a class="classroom-link" href="/my-strategies">Build a strategy</a></div>
  <div class="practice-inline">
    <label>Trading mode <select id="practice-mode">
      <option value="manual">Manual</option>
      <option value="auto" selected>Automated strategy</option>
    </select></label>
  </div>
  <form id="manual-trade" class="practice-inline" hidden>
    <label>Quantity <input name="quantity" type="number" value="10" min="1" step="1" required></label>
    <label>Stop loss (%) <input name="stop" type="number" value="2" min=".01" max="99.99" step="any" required></label>
    <label>Target (%) <input name="target" type="number" value="4" min=".01" max="99.99" step="any" required></label>
    <button name="buy" class="primary" type="submit">Buy</button>
    <button name="sell" type="submit">Sell</button>
  </form>
  <div id="auto-trade">
    <div class="practice-inline">
      <label>My saved strategies <select id="practice-strategy"><option>Loading strategies…</option></select></label>
      <button id="practice-apply" class="primary" type="button" disabled>Apply &amp; Start</button>
      <button id="practice-pause" type="button" disabled>Pause strategy</button>
      <button id="practice-stop" type="button" disabled>Stop strategy</button>
    </div>
    <p id="strategy-settings" class="practice-status"></p>
  </div>
  <p id="practice-feed-note" class="practice-status"></p>
  <div class="practice-inline"><button type="button" id="practice-close" disabled>Close position</button></div>`;
  summary.innerHTML = summaryMarkup();
  const select = root.querySelector("#practice-strategy");
  const mode = root.querySelector("#practice-mode");
  const manual = root.querySelector("#manual-trade");
  const apply = root.querySelector("#practice-apply");
  const pause = root.querySelector("#practice-pause");
  const stop = root.querySelector("#practice-stop");
  const close = root.querySelector("#practice-close");
  let choices = [];
  let libraryMessage = "Loading your strategies…";
  function describe() {
    const config = choices.find(row=>row.key===select.value)?.config;
    root.querySelector("#strategy-settings").textContent = config
      ? `${config.direction} ${config.quantity} · ${config.timeframe} candles · Stop ${config.stop}% · Target ${config.target}%`
      : libraryMessage;
  }
  async function refresh() {
    const selected = select.value;
    try {
      const response = await fetch("/api/workspace", {cache:"no-store"});
      if (response.status === 401) return location.replace("/login");
      if (!response.ok) throw Error("Could not load strategies. Select Automated strategy again to retry.");
      const {rules, strategies} = await response.json();
      choices = strategies.map(row => ({key:String(row.id), config:row.config, rules}));
      libraryMessage = "Save a strategy in Strategy Builder, then return here to apply it.";
    } catch (error) {
      choices = [];
      libraryMessage = error.message;
    }
    select.replaceChildren(...(choices.length ? choices.map(row=>new Option(row.config.title,row.key)) : [new Option("No saved strategies","")]));
    const preferred = new URLSearchParams(location.search).get("strategy") || selected;
    if (choices.some(row=>row.key===preferred)) select.value = preferred;
    draw(practice);
  }
  function draw(practice) {
    const ready = !!practice.key && currentPrice(practice);
    const active = !!practice.activation;
    manual.elements.buy.disabled = manual.elements.sell.disabled = !ready || !!practice.position;
    apply.disabled = !ready || active || !!practice.position || !select.value || !choices.length;
    select.disabled = active || !choices.length;
    pause.disabled = stop.disabled = !active;
    pause.textContent = practice.activation?.state === "paused" ? "Resume strategy" : "Pause strategy";
    close.disabled = !ready || !practice.position;
    root.querySelector("#practice-feed-note").textContent = ready
      ? "Trading runs while this Chart page is open."
      : "Virtual trading needs a fresh Angel One price in Live mode.";
    describe();
    renderTradeSummary(summary,practice);
    markers(practice);
  }
  const practice = new PracticeSession({
    account:loadPracticeAccount(storageKey), onChange:draw,
    save(account) {
      try { localStorage.setItem(storageKey,JSON.stringify(account)); }
      catch { /* The current session retains the practice account. */ }
    },
  });
  mode.addEventListener("change",()=>{
    const automatic = mode.value==="auto";
    manual.hidden = automatic;
    root.querySelector("#auto-trade").hidden = !automatic;
    if (automatic) refresh();
    else practice.stop();
    draw(practice);
  });
  refresh();
  window.addEventListener("pageshow",event=>{if(event.persisted && !practice.activation) refresh()});
  window.addEventListener("focus",()=>{if(!practice.activation && mode.value==="auto") refresh()});
  select.addEventListener("change",describe);
  const report = message => {
    if (message) practice.status = message;
    draw(practice);
  };
  manual.addEventListener("submit",event=>{
    event.preventDefault();
    if (!currentPrice(practice)) return report("Wait for a fresh price.");
    const {quantity,stop,target} = manual.elements;
    report(practice.enter(event.submitter?.name==="sell"?"Sell":"Buy",+quantity.value,+stop.value,+target.value));
  });
  apply.addEventListener("click",()=>{
    if (!currentPrice(practice)) return report("Wait for a fresh price.");
    const strategy = choices.find(row=>row.key===select.value);
    if (strategy) report(practice.prepare(strategy.config,strategy.rules));
  });
  pause.addEventListener("click",()=>practice.pause());
  stop.addEventListener("click",()=>practice.stop());
  close.addEventListener("click",()=>{
    if (currentPrice(practice)) practice.close();
    else report("Wait for a fresh price.");
  });
  return practice;
}
