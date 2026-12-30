const money = new Intl.NumberFormat("en-IN", {style:"currency",currency:"INR"});
const date = new Intl.DateTimeFormat("en-IN", {
  timeZone:"Asia/Kolkata", day:"numeric", month:"short", hour:"2-digit", minute:"2-digit", second:"2-digit",
});

function element(name, value, cls) {
  const node = document.createElement(name);
  if (value != null) node.textContent = value;
  if (cls) node.className = cls;
  return node;
}

export function renderTradeSummary(root, practice, {replay = false} = {}) {
  const find = key => root.querySelector(`[data-practice="${key}"]`);
  find("balance").textContent = money.format(practice.balance);
  find("available").textContent = money.format(practice.available);
  const position = practice.position;
  find("position").textContent = position ?
    `${position.side} ${position.quantity} at ${money.format(position.price)} · Stop ${money.format(position.stop)} · Target ${money.format(position.target)}` :
    "No open position on this chart.";
  const unrealised = practice.unrealised;
  find("unrealised").textContent = unrealised == null ? "—" : money.format(unrealised);
  if (find("other")) {
    const elsewhere = Object.values(practice.account.open).filter(row => row.key !== practice.key);
    find("other").textContent = elsewhere.length
      ? `Open on another chart · ${elsewhere.map(row=>row.name).join(", ")}. Return to that chart for price updates and exits.` : "";
  }
  find("status").textContent = practice.status;
  const evidenceRoot = find("evidence");
  evidenceRoot.hidden = !practice.evidence;
  if (practice.evidence) {
    const checks = [];
    const add = node => {
      if (node.rows) {
        const li = element("li");
        const outcome = node.ok === null ? "Waiting" : node.ok ? "Pass" : "Fail";
        li.append(element("strong",`${outcome} · ${node.desc}`),
          element("span",node.rows.map(row=>row.detail).join(" · ")));
        checks.push(li);
      } else node.items?.forEach(add);
    };
    add(practice.evidence);
    find("checks").replaceChildren(...checks);
    const result = practice.evidence.ok;
    find("verdict").textContent = result === null ? "Waiting for data" : result ? "Entry rules passed" : "Entry rules did not pass";
  }
  const trades = replay ? practice.account.closed.filter(row=>row.key===practice.key) : practice.account.closed;
  const table = find("trades");
  const signature = trades.map(row=>row.id).join(",");
  if (table.dataset.rows !== signature) {
    table.dataset.rows = signature;
    table.replaceChildren(...trades.map(row => {
      const tr = element("tr");
      for (const cell of [
        `${row.name} · ${row.side} ${row.quantity}`, row.strategy ?? "Manual",
        money.format(row.price), money.format(row.exitPrice),
        `${row.reason} · ${date.format(row.exitTime*1000)} IST`, money.format(row.pnl),
      ]) tr.append(element("td",cell));
      return tr;
    }));
  }
  find("empty").hidden = trades.length > 0;
  find("history").hidden = !trades.length;
}

export function summaryMarkup(replay = false) {
  return `<dl class="practice-balances">
    <div><dt>${replay ? "Replay balance" : "Virtual balance"}</dt><dd data-practice="balance"></dd></div>
    <div><dt>Available for entry</dt><dd data-practice="available"></dd></div>
    <div><dt>Open trade P&amp;L</dt><dd data-practice="unrealised"></dd></div>
  </dl>
  <p class="practice-position" data-practice="position"></p>
  ${replay ? "" : '<p class="practice-status" data-practice="other"></p>'}
  <p class="practice-status" data-practice="status" role="status"></p>
  <details data-practice="evidence" hidden open>
    <summary data-practice="verdict"></summary>
    <ul class="practice-checks" data-practice="checks"></ul>
  </details>
  <div class="practice-history">
    <h3>Closed trades</h3>
    <p class="practice-status" data-practice="empty">Closed trades will appear here.</p>
    <div class="practice-scroll" data-practice="history" hidden>
      <table><thead><tr><th>Position</th><th>Strategy</th><th>Entry</th><th>Exit</th><th>Closed</th><th>P&amp;L</th></tr></thead>
      <tbody data-practice="trades"></tbody></table>
    </div>
  </div>`;
}
