import { ChartView } from "./chart-view.js?v=2";

export const starterStocks = [
  { token: "2885", symbol: "RELIANCE", name: "Reliance Industries" },
  { token: "14366", symbol: "IDEA", name: "Vodafone Idea" },
  { token: "12018", symbol: "SUZLON", name: "Suzlon Energy" },
  { token: "3499", symbol: "TATASTEEL", name: "Tata Steel" },
  { token: "11630", symbol: "NTPC", name: "NTPC" },
  { token: "2475", symbol: "ONGC", name: "Oil and Natural Gas Corporation" },
  { token: "3045", symbol: "SBIN", name: "State Bank of India" },
  { token: "1333", symbol: "HDFCBANK", name: "HDFC Bank" },
  { token: "4963", symbol: "ICICIBANK", name: "ICICI Bank" },
  { token: "11536", symbol: "TCS", name: "Tata Consultancy Services" },
  { token: "1594", symbol: "INFY", name: "Infosys" },
  { token: "99926000", symbol: "NIFTY 50", name: "NSE index" },
];

const intervals = {
  ONE_MINUTE: { seconds: 60, maxDays: 30 },
  FIVE_MINUTE: { seconds: 300, maxDays: 100 },
  FIFTEEN_MINUTE: { seconds: 900, maxDays: 200 },
};

const dayMs = 86_400_000;
const istOffsetMs = 19_800_000;

function marketTime(timestamp) {
  return new Date(timestamp + istOffsetMs).toISOString().slice(0, 16).replace("T", " ");
}

function formatIstTimestamp(epochSeconds) {
  return new Date(epochSeconds * 1000 + istOffsetMs).toISOString().slice(0, 19).replace("T", " ");
}

export function marketChartMarkup({ showHeader = true } = {}) {
  return `
    ${showHeader ? `
      <div class="live-chart-head">
        <div>
          <h2>Live &amp; Historical Market Chart</h2>
          <p class="muted">Angel One market data · Select a stock, switch Live / History, or export CSV</p>
        </div>
        <button id="reconnect" type="button" class="sm" aria-controls="login-panel" aria-expanded="false">Connect market data</button>
      </div>
    ` : ""}
    <section id="login-panel" class="login-panel" aria-labelledby="login-title" hidden>
      <h2 id="login-title">Connect the Angel One market feed</h2>
      <form id="login" method="post" autocomplete="off">
        <label>API key
          <input name="api_key" type="password" required spellcheck="false">
        </label>
        <label>Client ID
          <input name="client_id" type="text" required spellcheck="false" autocapitalize="none">
        </label>
        <label>PIN
          <input name="pin" type="password" inputmode="numeric" pattern="[0-9]+" required>
        </label>
        <label>TOTP setup secret
          <input name="totp_secret" type="password" required spellcheck="false" aria-describedby="totp-help">
        </label>
        <button id="connect" class="primary" type="submit">Connect</button>
      </form>
      <p id="totp-help" class="login-hint">Use the setup key shown with your Angel One TOTP QR code.</p>
      <p id="login-feedback" role="alert"></p>
    </section>

    <div class="market-layout">
      <aside class="stocks-panel" aria-labelledby="stocks-title">
        <div class="stocks-header">
          <h2 id="stocks-title">Stocks</h2>
          <input id="stock-search" type="search" aria-label="Find an NSE stock"
            placeholder="Search NSE stocks" autocomplete="off" maxlength="64">
        </div>
        <p id="stock-note" class="stock-note" role="status"></p>
        <ul id="stock-list" class="stock-list"></ul>
      </aside>

      <section class="chart-panel" aria-label="Market candlestick chart">
        <div class="controls">
          <div class="modes" role="group" aria-label="Chart mode">
            <button type="button" data-mode="live" aria-pressed="true">Live</button>
            <button type="button" data-mode="history" aria-pressed="false">History</button>
          </div>
          <form id="settings">
            <label>NSE symbol token
              <input name="symbol" value="2885" type="text" inputmode="numeric"
                pattern="[0-9]+" required autocomplete="off">
            </label>
            <label>Candle interval
              <select name="interval">
                <option value="ONE_MINUTE">1 minute</option>
                <option value="FIVE_MINUTE" selected>5 minutes</option>
                <option value="FIFTEEN_MINUTE">15 minutes</option>
              </select>
            </label>
            <div id="dates" class="dates" hidden>
              <label>From <input name="from" type="date" required disabled></label>
              <label>To <input name="to" type="date" required disabled></label>
            </div>
            <button id="load" type="submit" disabled>Load chart</button>
          </form>
        </div>

        <div class="chart-header">
          <div>
            <h2 id="instrument">RELIANCE &middot; NSE</h2>
            <p id="status" class="status" data-tone="neutral" role="status">Connect to load market data.</p>
          </div>
          <div class="chart-actions">
            <div class="view-controls" role="group" aria-label="Chart view">
              <button id="zoom-out" type="button" aria-label="Zoom out" disabled>&minus;</button>
              <button id="zoom-in" type="button" aria-label="Zoom in" disabled>+</button>
              <button id="latest" type="button" aria-label="Show latest candles" disabled>Latest</button>
            </div>
            <div class="candle-filters" role="group" aria-label="Filter candles">
              <button type="button" data-candle-filter="green" aria-label="Green candles only" aria-pressed="false">Green</button>
              <button type="button" data-candle-filter="red" aria-label="Red candles only" aria-pressed="false">Red</button>
            </div>
            <button id="export-csv" type="button" hidden disabled>Export CSV</button>
          </div>
        </div>

        <div class="plot">
          <canvas id="chart" tabindex="0" aria-label="Candlestick price and trading volume chart"
            aria-describedby="chart-help candle-tooltip"></canvas>
          <p id="placeholder">Candles will appear here after you connect.</p>
          <div id="candle-tooltip" class="candle-tooltip" role="tooltip" hidden>
            <time id="candle-time"></time>
            <dl>
              <div><dt>Open</dt><dd id="open"></dd></div>
              <div><dt>High</dt><dd id="high"></dd></div>
              <div><dt>Low</dt><dd id="low"></dd></div>
              <div><dt>Close</dt><dd id="close"></dd></div>
              <div><dt>Volume</dt><dd id="volume"></dd></div>
            </dl>
          </div>
        </div>

        <footer id="chart-help" class="chart-footer">
          <span>Hover or tap a candle to see its prices and volume. Select an active color again to show both.</span>
          <span>Price in INR &middot; Time in IST</span>
        </footer>
      </section>
    </div>
  `;
}

export function mountLiveChart(container, { injectMarkup = true, showHeader = true, initialSymbol, onStockChange, onPrice } = {}) {
  if (injectMarkup && container) {
    container.innerHTML = marketChartMarkup({ showHeader });
  }
  const root = container || document;
  const q = (sel) => root.querySelector(sel);
  const byId = (id) => q(`#${id}`);

  const knownStocks = new Map(starterStocks.map((stock) => [stock.token, stock]));
  const connect = byId("connect");
  const login = byId("login");
  const loginPanel = byId("login-panel");
  const loginFeedback = byId("login-feedback");
  const reconnect = byId("reconnect");
  const load = byId("load");
  const settings = byId("settings");
  const symbol = settings.elements.namedItem("symbol");
  const stockSearch = byId("stock-search");
  const stockList = byId("stock-list");
  const stockNote = byId("stock-note");
  const filters = [...root.querySelectorAll("[data-candle-filter]")];
  const exportCsv = byId("export-csv");
  const dates = byId("dates");
  const from = settings.elements.namedItem("from");
  const to = settings.elements.namedItem("to");
  const interval = settings.elements.namedItem("interval");
  const modes = [...root.querySelectorAll("[data-mode]")];
  const status = byId("status");
  const placeholder = byId("placeholder");
  const chart = new ChartView({
    canvas: byId("chart"),
    latest: byId("latest"),
    zoomIn: byId("zoom-in"),
    zoomOut: byId("zoom-out"),
    fields: Object.fromEntries(["open", "high", "low", "close", "volume"].map((name) => [name, byId(name)])),
    time: byId("candle-time"),
    tooltip: byId("candle-tooltip"),
  });

  if (initialSymbol) symbol.value = initialSymbol;

  const today = marketTime(Date.now()).slice(0, 10);
  from.max = to.max = today;
  from.value = marketTime(Date.now() - 6 * dayMs).slice(0, 10);
  to.value = today;

  let destroyed = false;
  let mode = "live";
  let session;
  let active;
  let searchTimer;
  let searchRequest;
  let connecting = false;

  function showInstrument(token) {
    const stock = knownStocks.get(token);
    byId("instrument").textContent = stock ? stock.symbol + " · NSE" : "NSE · " + token;
    for (const button of stockList.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.token === token));
    }
  }

  function renderStocks(stocks) {
    const selectedToken = active?.symbol ?? symbol.value;
    const rows = stocks.map((stock) => {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.token = stock.token;
      button.setAttribute("aria-pressed", String(stock.token === selectedToken));

      const ticker = document.createElement("strong");
      ticker.textContent = stock.symbol;
      const name = document.createElement("span");
      name.textContent = stock.name && stock.name !== stock.symbol ? stock.name : "NSE";
      button.append(ticker, name);
      row.append(button);
      return row;
    });
    stockList.replaceChildren(...rows);
  }

  function searchStocks() {
    clearTimeout(searchTimer);
    searchRequest?.abort();
    const query = stockSearch.value.trim().toUpperCase();
    const local = starterStocks.filter((stock) =>
      stock.symbol.includes(query) || stock.name.toUpperCase().includes(query) || stock.token.includes(query)
    );
    renderStocks(local);

    stockNote.textContent = "";
    if (!session || query.length < 2 || local.some((stock) => stock.symbol === query)) {
      if (!local.length) stockNote.textContent = session ? "No matching stocks." : "Connect to search more NSE stocks.";
      return;
    }

    const controller = new AbortController();
    searchRequest = controller;
    stockNote.textContent = "Searching Angel One…";
    searchTimer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ session_id: session, q: query });
        const remote = await request("/api/instruments?" + params, { signal: controller.signal });
        if (controller.signal.aborted || destroyed) return;
        const matches = new Map(local.map((stock) => [stock.token, stock]));
        for (const stock of remote) {
          if (!matches.has(stock.token)) {
            const known = knownStocks.get(stock.token) ?? stock;
            knownStocks.set(stock.token, known);
            matches.set(stock.token, known);
          }
        }
        renderStocks([...matches.values()]);
        stockNote.textContent = matches.size ? "" : "No matching stocks.";
      } catch {
        if (!controller.signal.aborted && !destroyed) stockNote.textContent = "Stock search is temporarily unavailable.";
      }
    }, 500);
  }

  function showStatus(message, tone = "neutral") {
    if (status.textContent !== message) status.textContent = message;
    status.dataset.tone = tone;
  }

  function showPlaceholder(message) {
    placeholder.textContent = message;
    placeholder.hidden = !message;
  }

  async function request(path, options = {}) {
    const timeout = AbortSignal.timeout(20_000);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    const response = await fetch(path, { ...options, signal });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const error = new Error(typeof body.detail === "string" ? body.detail : "The request failed.");
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  function stopChart() {
    if (!active) return;
    const previous = active;
    active = undefined;
    previous.abort.abort();
    clearTimeout(previous.retryTimer);
    previous.socket?.close();
    exportCsv.disabled = true;
  }

  function setLoginVisible(visible) {
    loginPanel.hidden = !visible;
    if (reconnect) {
      reconnect.textContent = visible ? "Hide market data settings" : session ? "Reconnect market data" : "Connect market data";
      reconnect.setAttribute("aria-expanded", String(visible));
    }
    if (!visible) {
      login.reset();
      loginFeedback.textContent = "";
    }
  }

  function showRequestError(error, fallback) {
    if (destroyed) return;
    if (error.status === 401 && session) {
      stopChart();
      session = undefined;
      searchStocks();
      load.disabled = true;
      setLoginVisible(true);
      showStatus("Session expired. Connect to Angel One again.", "error");
      return;
    }
    showStatus(error.status ? error.message : fallback, "error");
  }

  function fetchCandles(run, start, end) {
    const query = new URLSearchParams({
      session_id: session,
      exchange: "NSE",
      symbol_token: run.symbol,
      interval: run.interval,
      from_date: start,
      to_date: end,
    });
    return request("/api/candles?" + query, { signal: run.abort.signal });
  }

  function combineCandles(existing, incoming) {
    const byTime = new Map(existing.map((candle) => [candle.time, candle]));
    for (const candle of incoming) byTime.set(candle.time, candle);
    return [...byTime.values()].sort((first, second) => first.time - second.time);
  }

  function volumeDelta(run, tick) {
    if (!Number.isSafeInteger(tick.day_volume) || tick.day_volume < 0) return null;
    const day = Math.floor((tick.time * 1000 + istOffsetMs) / dayMs);
    const last = run.volumeQuote;
    if (last && (tick.time < last.time || (day === last.day && tick.day_volume < last.total))) return null;
    run.volumeQuote = { time: tick.time, day, total: tick.day_volume };
    return last?.day === day ? tick.day_volume - last.total : null;
  }

  function applyTick(run, tick, historyThrough = -Infinity) {
    if (String(tick.symbol_token) !== run.symbol ||
        !Number.isFinite(tick.price) || tick.price <= 0 ||
        !Number.isFinite(tick.time) || tick.time <= 0) return false;

    const { seconds } = intervals[run.interval];
    const time = Math.floor(tick.time / seconds) * seconds;
    const last = run.candles.at(-1);
    if (last && time < last.time) return false;
    if (last?.tickTime !== undefined && tick.time < last.tickTime) return false;
    const delta = volumeDelta(run, tick);
    const volume = time > historyThrough ? delta : null;
    if (last && time === last.time) {
      if (volume !== null) last.volume = (last.volume ?? 0) + volume;
      last.high = Math.max(last.high, tick.price);
      last.low = Math.min(last.low, tick.price);
      if (last.tickTime === undefined || tick.time >= last.tickTime) {
        last.close = tick.price;
        last.tickTime = tick.time;
      }
    } else {
      run.candles.push({
        time, open: tick.price, high: tick.price, low: tick.price, close: tick.price, volume, tickTime: tick.time,
      });
    }
    if (onPrice && historyThrough === -Infinity) {
      const stock = knownStocks.get(run.symbol);
      onPrice({ token: run.symbol, symbol: stock?.symbol ?? run.symbol, price: tick.price, time: tick.time });
    }
    return true;
  }

  function exportHistoricalCsv() {
    if (mode !== "history" || !active?.candles?.length) return;
    const stock = knownStocks.get(active.symbol)?.symbol ?? active.symbol;
    const safeName = stock.replace(/[^a-z0-9_-]+/gi, "_");
    const lines = ["timestamp,open,high,low,close,volume"];
    for (const c of active.candles) {
      lines.push([formatIstTimestamp(c.time), c.open, c.high, c.low, c.close, c.volume ?? ""].join(","));
    }
    const blob = new Blob([lines.join("\n") + "\n"], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeName}_${active.interval}_${from.value}_${to.value}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function drawCandles(run, emptyMessage) {
    chart.setCandles(run.candles);
    showPlaceholder(run.candles.length ? "" : emptyMessage);
  }

  async function showHistory(run) {
    const now = marketTime(Date.now());
    const end = to.value === now.slice(0, 10) ? now : to.value + " 23:59";
    try {
      const candles = await fetchCandles(run, from.value + " 00:00", end);
      if (active !== run || destroyed) return;
      run.candles = combineCandles([], candles);
      drawCandles(run, "No candles found in this date range.");
      exportCsv.disabled = !run.candles.length;
      showStatus(run.candles.length ? run.candles.length.toLocaleString("en-IN") + " candles loaded" : "No historical data");
    } catch (error) {
      if (active !== run || destroyed) return;
      exportCsv.disabled = true;
      showRequestError(error, "Could not load historical candles. Try again.");
      showPlaceholder("Historical candles could not be loaded.");
    }
  }

  function watchLive(run) {
    const query = new URLSearchParams({
      session_id: session,
      symbol_token: run.symbol,
      exchange_type: "1",
      include_volume: String(run.symbol !== "99926000"),
    });
    const url = new URL("/ws/market?" + query, window.location.href);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(url);
    run.socket = socket;
    run.volumeQuote = undefined;

    let historyThrough = -Infinity;
    let pending = true;
    let connected = false;
    let receivedTick = false;
    let historyFailed = false;
    let feedError = "";
    const buffered = [];

    function updateStatus() {
      if (destroyed || active !== run) return;
      if (socket.readyState === WebSocket.CLOSED) {
        showStatus("Live feed disconnected. Reconnecting…", "error");
      } else if (feedError) {
        showStatus(feedError, "error");
      } else if (pending) {
        showStatus("Loading recent candles…");
      } else {
        const message = receivedTick ? "Streaming live" : connected ? "Waiting for market ticks" : "Connecting to live feed…";
        showStatus(message + (historyFailed ? " · Recent history unavailable" : ""), receivedTick ? "good" : "neutral");
      }
    }

    function scheduleRetry() {
      if (pending || active !== run || destroyed) return;
      const delay = Math.min(30_000, 1000 * 2 ** run.retries);
      run.retries += 1;
      run.retryTimer = setTimeout(() => watchLive(run), delay);
    }

    socket.addEventListener("message", ({ data }) => {
      if (active !== run || destroyed) return;
      const message = JSON.parse(data);
      if (message.type === "tick") {
        connected = true;
        feedError = "";
        if (pending) {
          buffered.push(message);
        } else if (applyTick(run, message)) {
          receivedTick = true;
          run.retries = 0;
          if (!run.frame) {
            run.frame = requestAnimationFrame(() => {
              run.frame = undefined;
              if (active === run && !destroyed) drawCandles(run, "Waiting for market ticks.");
            });
          }
        }
      } else if (message.state === "connected") {
        connected = true;
        feedError = "";
      } else if (message.type === "error" || message.state === "disconnected") {
        connected = false;
        receivedTick = false;
        feedError = message.message;
      }
      updateStatus();
    });

    socket.addEventListener("close", () => {
      if (active !== run || destroyed) return;
      updateStatus();
      scheduleRetry();
    });

    const now = Date.now();
    const start = marketTime(now - 6 * dayMs).slice(0, 10) + " 00:00";
    fetchCandles(run, start, marketTime(now))
      .then((candles) => {
        if (active === run && !destroyed) {
          run.candles = combineCandles(run.candles, candles);
          if (candles.length) historyThrough = run.candles.at(-1).time;
        }
      })
      .catch((error) => {
        if (active !== run || destroyed) return;
        if (error.status === 401) {
          showRequestError(error);
          if (!run.candles.length) showPlaceholder("Connect again to load market data.");
        } else {
          historyFailed = true;
        }
      })
      .finally(() => {
        if (active !== run || destroyed) return;
        pending = false;
        buffered.sort((first, second) => first.time - second.time);
        for (const tick of buffered) {
          if (applyTick(run, tick, historyThrough)) receivedTick = true;
        }
        buffered.length = 0;
        if (receivedTick) run.retries = 0;
        drawCandles(run, "Waiting for market ticks.");
        updateStatus();
        if (socket.readyState === WebSocket.CLOSED) scheduleRetry();
      });
  }

  function startChart() {
    stopChart();
    exportCsv.hidden = mode !== "history";
    exportCsv.disabled = true;
    const run = {
      symbol: symbol.value,
      interval: interval.value,
      abort: new AbortController(),
      candles: [],
      retries: 0,
    };
    active = run;
    showInstrument(run.symbol);
    chart.setCandles([], true);
    showPlaceholder("Loading candles…");
    showStatus(mode === "live" ? "Loading recent candles…" : "Loading historical candles…");
    if (mode === "live") watchLive(run);
    else showHistory(run);
  }

  function validateDates() {
    to.setCustomValidity("");
    if (mode !== "history" || !from.value || !to.value) return;
    const span = (Date.parse(to.value) - Date.parse(from.value)) / dayMs + 1;
    const { maxDays } = intervals[interval.value];
    if (span < 1) {
      to.setCustomValidity("Choose a date on or after the start date.");
    } else if (span > maxDays) {
      to.setCustomValidity("Angel One allows up to " + maxDays + " days at this interval. Shorten the range or choose a longer interval.");
    }
  }

  function selectMode(nextMode) {
    mode = nextMode;
    stopChart();
    for (const button of modes) button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    setLoginVisible(!connecting && !session);
    dates.hidden = from.disabled = to.disabled = mode !== "history";
    exportCsv.hidden = mode !== "history";
    exportCsv.disabled = true;
    validateDates();
    if (!session) {
      showInstrument(symbol.value);
      chart.setCandles([], true);
      showStatus(connecting ? "Connecting to Angel One…" : "Connect to Angel One for market data.");
      showPlaceholder(connecting ? "Waiting for Angel One…" : "Connect above to see candles for this stock.");
    } else if (settings.reportValidity()) {
      startChart();
    } else {
      chart.setCandles([], true);
      showStatus("Check the chart settings and load the chart.");
      showPlaceholder("Choose valid chart settings.");
    }
  }

  renderStocks(starterStocks);
  stockSearch.addEventListener("input", searchStocks);
  stockList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-token]");
    if (!button) return;
    symbol.value = button.dataset.token;
    const stock = knownStocks.get(symbol.value);
    if (onStockChange) onStockChange({ token: symbol.value, symbol: stock?.symbol ?? symbol.value });
    if (session) settings.requestSubmit();
    else showInstrument(symbol.value);
  });
  for (const button of filters) {
    button.addEventListener("click", () => {
      const selected = button.getAttribute("aria-pressed") === "true" ? null : button;
      for (const filter of filters) filter.setAttribute("aria-pressed", String(filter === selected));
      chart.setFilter(selected?.dataset.candleFilter);
    });
  }
  from.addEventListener("input", validateDates);
  to.addEventListener("input", validateDates);
  interval.addEventListener("change", validateDates);
  settings.addEventListener("submit", (event) => {
    event.preventDefault();
    if (session) startChart();
  });
  exportCsv.addEventListener("click", exportHistoricalCsv);
  for (const button of modes) {
    button.addEventListener("click", () => {
      if (button.dataset.mode !== mode) selectMode(button.dataset.mode);
    });
  }
  if (reconnect) {
    reconnect.addEventListener("click", () => {
      setLoginVisible(loginPanel.hidden);
      if (!loginPanel.hidden) login.elements.namedItem("api_key").focus();
    });
  }
  login.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (connect.disabled) return;
    const credentials = Object.fromEntries(
      Array.from(new FormData(login), ([name, value]) => [name, value.trim()])
    );
    if (Object.values(credentials).some((value) => !value)) {
      loginFeedback.textContent = "Enter all four Angel One sign-in fields.";
      return;
    }
    connect.disabled = true;
    if (reconnect) reconnect.disabled = true;
    connect.textContent = "Connecting…";
    loginFeedback.textContent = "";
    try {
      const response = await request("/api/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      });
      if (!response.session_id) throw new Error("No market data session returned.");
      if (destroyed) return;
      session = response.session_id;
      searchStocks();
      load.disabled = false;
      selectMode(mode);
    } catch (error) {
      if (!destroyed) loginFeedback.textContent = error.status ? error.message : "Could not connect to Angel One. Try again.";
    } finally {
      connect.disabled = false;
      if (reconnect) reconnect.disabled = false;
      connect.textContent = "Connect";
    }
    if (loginPanel.hidden && active && reconnect) reconnect.focus();
  });

  async function openChart() {
    let student;
    try {
      student = await request("/api/chart-session");
    } catch (error) {
      if (destroyed) return;
      if (error.status === 401) {
        location.replace("/login");
        return;
      }
      if (!active) selectMode(mode);
      return;
    }
    if (destroyed) return;
    if (!session) session = student.market_session;
    if (!session && student.academy_feed_configured && !connect.disabled) {
      connecting = connect.disabled = true;
      if (reconnect) reconnect.disabled = true;
      selectMode(mode);
      try {
        const result = await request("/api/chart-session/connect", { method: "POST" });
        if (!destroyed) session = result.session_id;
      } catch (error) {
        if (!destroyed) loginFeedback.textContent = error.status ? error.message : "Could not reach the academy market feed.";
      } finally {
        connecting = connect.disabled = false;
        if (reconnect) reconnect.disabled = false;
      }
    }
    if (destroyed) return;
    load.disabled = !session;
    if (!active) selectMode(mode);
  }

  openChart();

  return {
    destroy() {
      destroyed = true;
      clearTimeout(searchTimer);
      searchRequest?.abort();
      stopChart();
    },
    setSymbol(tokenOrSymbol) {
      const match = starterStocks.find((s) => s.token === tokenOrSymbol || s.symbol === tokenOrSymbol);
      if (!match) return;
      symbol.value = match.token;
      if (session) settings.requestSubmit();
      else showInstrument(symbol.value);
    },
    getCandles() {
      return active?.candles ?? [];
    },
  };
}

// Standalone compatibility if loaded directly on a page that already contains #chart
if (document.getElementById("chart") && !document.getElementById("strategy-replay") && !document.getElementById("sim-live-chart")) {
  mountLiveChart(document.body, { injectMarkup: false, showHeader: false });
}
