import { ChartView } from "./chart-view.js";
import { PracticeSession } from "./practice.js";
import { sampleCandles, sampleWarmup } from "./sample-candles.js";
import { renderTradeSummary, summaryMarkup } from "./practice-ui.js";

const root = document.getElementById("strategy-replay");
const isStrategyPage = location.pathname === "/my-strategies";
if (isStrategyPage) {
  root.hidden = false;
  root.innerHTML = `
  <section class="chart-panel">
    <header class="chart-header">
      <div><h2>Try your strategy on the chart</h2><p class="practice-status">Sample stock · Five-minute candles · Separate replay balance</p></div>
      <div class="view-controls">
        <button id="replay-out" type="button" aria-label="Zoom out">−</button>
        <button id="replay-in" type="button" aria-label="Zoom in">+</button>
        <button id="replay-latest" type="button">Latest</button>
      </div>
    </header>
    <div class="plot">
      <canvas id="replay-chart" tabindex="0" aria-label="Sample price and volume chart" aria-describedby="replay-tooltip"></canvas>
      <div id="replay-tooltip" class="candle-tooltip" role="tooltip" hidden>
        <time id="replay-time"></time>
        <dl>${["Open","High","Low","Close","Volume"].map(name=>`<div><dt>${name}</dt><dd id="replay-${name.toLowerCase()}"></dd></div>`).join("")}</dl>
      </div>
    </div>
    <section class="practice-panel" aria-label="Sample strategy replay">
      <div class="practice-inline">
        <button id="replay-apply" class="primary" type="button">Apply current strategy</button>
        <button id="replay-play" type="button" disabled>Play candles</button>
        <button id="replay-step" type="button" disabled>Next candle</button>
        <button id="replay-reset" type="button">Reset replay</button>
      </div>
      <p class="practice-status">Apply the strategy above, then play or advance one candle at a time to watch the rules and trades.</p>
      ${summaryMarkup(true)}
    </section>
  </section>`;
  const byId = id => document.getElementById(`replay-${id}`);
  const view = new ChartView({
    canvas:byId("chart"), latest:byId("latest"), zoomIn:byId("in"), zoomOut:byId("out"),
    fields:Object.fromEntries(["open","high","low","close","volume"].map(name=>[name,byId(name)])),
    time:byId("time"), tooltip:byId("tooltip"),
  });
  let replay, cursor, timer;
  function show() {
    view.setCandles(sampleCandles.slice(0,cursor));
    view.setTradeMarkers(replay.markers());
    renderTradeSummary(root,replay,{replay:true});
    byId("play").disabled = byId("step").disabled = !replay.activation || cursor === sampleCandles.length;
    byId("play").textContent = timer ? "Pause candles" : "Play candles";
  }
  function pause() {
    clearInterval(timer);
    timer = null;
  }
  function reset() {
    pause();
    cursor = sampleWarmup;
    replay = new PracticeSession();
    replay.setContext("replay","Sample stock",300);
    replay.status = "Ready for a strategy.";
    view.setCandles([],true);
    show();
  }
  function apply() {
    const {problem,strategy,rules} = window.getPracticeStrategy();
    if (problem) {
      replay.status = problem;
    } else if (strategy.timeframe !== "5 min") {
      replay.status = "The sample chart uses five-minute candles. Set Candle interval to 5 min to try it here.";
    } else {
      reset();
      const issue = replay.prepare(strategy,rules);
      if (issue) replay.status = issue;
      else replay.status = `${strategy.title} applied. Play candles or step through one at a time.`;
    }
    show();
  }
  function advance() {
    if (!replay.activation || cursor >= sampleCandles.length) return;
    cursor++;
    replay.processReplay(sampleCandles.slice(0,cursor));
    if (cursor === sampleCandles.length) {
      pause();
      replay.stop();
      if (replay.position) replay.close("End of sample");
      else replay.status += " Replay complete.";
    }
    show();
  }
  byId("apply").addEventListener("click",apply);
  byId("reset").addEventListener("click",reset);
  byId("step").addEventListener("click",advance);
  byId("play").addEventListener("click",() => {
    if (timer) pause();
    else timer = setInterval(advance,650);
    show();
  });
  document.addEventListener("click",event => {
    if (!event.target.closest("[data-preview]")) return;
    apply();
    root.scrollIntoView({block:"start",behavior:"smooth"});
  });
  reset();
}
