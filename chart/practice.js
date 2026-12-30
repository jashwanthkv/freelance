import "./strategy-rules.js";

const { evaluateTree } = window.StrategyRules;
const money = new Intl.NumberFormat("en-IN", {style:"currency", currency:"INR"});

const cents = amount => Math.round(amount * 100) / 100;
const direction = side => side === "Sell" ? -1 : 1;
const profit = (position, price) => cents((price-position.price)*position.quantity*direction(position.side));
const defaultAccount = () => ({closed:[], open:{}, next:1});

export function loadPracticeAccount(storageKey) {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey));
    if (value?.open && Array.isArray(value.closed) && Number.isSafeInteger(value.next)) return value;
  } catch {
    // Practice remains available for this page when storage is unavailable.
  }
  return defaultAccount();
}

export function strategyIssue(config, rules, depth = 0, tree = config?.entry) {
  if (!config?.title?.trim() || !["Buy","Sell"].includes(config.direction) ||
      !Number.isSafeInteger(config.quantity) || config.quantity < 1 ||
      !Number.isSafeInteger(config.expiry) || config.expiry < 1 ||
      ![config.stop,config.target].every(value => Number.isFinite(value) && value > 0 && value < 100)) {
    return "Check the name, direction, quantity, stop loss, target and expiry.";
  }
  if (!tree || depth > 12) return "Check the rule groups.";
  if (tree.rule_id != null) {
    return rules.some(rule => rule.id === Number(tree.rule_id) && rule.state === "published")
      ? "" : "Choose a published rule.";
  }
  if (!["AND","OR","SCORE"].includes(tree.type) || !tree.children?.length) return "Add a rule to every group.";
  if (tree.type === "SCORE" && (!Number.isInteger(tree.minimum) || tree.minimum < 1 ||
      tree.children.some(child => !Number.isInteger(child.weight) || child.weight < 1) ||
      tree.children.reduce((sum, child) => sum + child.weight, 0) < tree.minimum)) {
    return "Check the score and rule weights.";
  }
  const childIssue = tree.children.map(child => strategyIssue(config,rules,depth+1,child)).find(Boolean);
  if (childIssue) return childIssue;
  return depth === 0 && config.exit && tree === config.entry ? strategyIssue(config,rules,0,config.exit) : "";
}

export class PracticeSession {
  constructor({account = defaultAccount(), onChange = () => {}, save = () => {}} = {}) {
    this.account = account;
    this.onChange = onChange;
    this.save = save;
    this.setContext("", "", 300);
  }

  setContext(key, label, seconds) {
    this.stop();
    this.key = key;
    this.label = label;
    this.seconds = seconds;
    this.quote = null;
    this.evidence = null;
    this.status = "Waiting for a price.";
    this.changed();
  }

  get position() { return this.account.open[this.key]; }
  get balance() { return cents(100000 + this.account.closed.reduce((total,row) => total + row.pnl,0)); }
  get available() {
    return cents(this.balance - Object.values(this.account.open).reduce((total,row) => total + row.price*row.quantity,0));
  }
  get unrealised() { return this.position && this.quote ? profit(this.position,this.quote.price) : null; }

  changed() { this.onChange(this); }

  prepare(config, rules) {
    const issue = strategyIssue(config,rules);
    if (issue) return issue;
    if (config.trigger === "Manual confirmation") return "Choose Next candle open in Strategy Builder to use automated trading.";
    if (parseInt(config.timeframe,10) * 60 !== this.seconds) return "Match the chart candle interval to the saved strategy.";
    if (this.position) return "Close the open position before starting a strategy for this stock.";
    if (!this.key) return "Load a chart first.";
    this.activation = {config:structuredClone(config),rules:structuredClone(rules),state:"active"};
    this.evidence = null;
    this.status = "Running. Waiting for the next candle to close.";
    this.changed();
    return "";
  }

  pause() {
    if (!this.activation) return;
    const run = this.activation;
    run.state = run.state === "active" ? "paused" : "active";
    run.pending = null;
    this.status = run.state === "paused" ? "Paused. Stops and targets still apply to open positions." : "Running. Waiting for a closed candle.";
    this.changed();
  }

  stop() {
    if (!this.activation) return;
    this.activation = null;
    this.status = "Stopped. Stops and targets still apply to open positions.";
    this.changed();
  }

  updateQuote(price, time, barTime = time) {
    if (!Number.isFinite(price) || price <= 0) return;
    this.quote = {price,time,barTime};
  }

  enter(side, quantity, stop, target, strategy = null) {
    if (!this.quote || !this.key) return "Wait for an available price.";
    if (this.position) return "Close the open position first.";
    if (!Number.isSafeInteger(quantity) || quantity < 1 ||
        ![stop,target].every(value => Number.isFinite(value) && value > 0 && value < 100)) {
      return "Enter a whole quantity and stop and target percentages between 0 and 100.";
    }
    const {price, time, barTime} = this.quote;
    if (cents(quantity*price) > this.available) return "There is insufficient available virtual capital.";
    const sign = direction(side);
    this.account.open[this.key] = {
      id:this.account.next++, name:this.label, key:this.key, side, quantity, price, time, barTime,
      stop:cents(price*(1-sign*stop/100)), target:cents(price*(1+sign*target/100)),
      strategy:strategy?.config.title, exit:strategy?.config.exit, rules:strategy?.rules,
    };
    this.status = `Virtual ${side.toLowerCase()} of ${quantity} at ${money.format(price)}.`;
    this.save(this.account);
    this.changed();
    return "";
  }

  close(reason = "Closed manually", price = this.quote?.price) {
    if (!this.quote || !this.position) return;
    const position = this.position;
    const {time,barTime} = this.quote;
    const pnl = profit(position,price);
    this.account.closed.unshift({...position, exit:undefined, rules:undefined, exitPrice:price,
      exitTime:time, exitBarTime:barTime, reason, pnl});
    delete this.account.open[this.key];
    this.status = `${reason} at ${money.format(price)}. P&L ${money.format(pnl)}.`;
    this.save(this.account);
    this.changed();
  }

  evaluateClose(candles) {
    const bar = candles.at(-1);
    if (!bar) return;
    const position = this.position;
    const run = this.activation;
    if (position?.exit && position.time < bar.time + this.seconds) {
      const exit = evaluateTree(position.exit,position.rules,candles,this.seconds);
      if (exit.ok) {
        // Fill the exit on the next observed candle, like a strategy entry.
        position.exitPending = true;
        this.save(this.account);
      }
    }
    if (position || run?.state !== "active" || run.lastChecked === bar.time) return;
    run.lastChecked = bar.time;
    this.evidence = evaluateTree(run.config.entry,run.rules,candles,this.seconds);
    this.status = this.evidence.ok === null ? "Waiting for enough data to check the rules." :
      this.evidence.ok ? "Entry rules passed. Waiting for the next candle." : "Entry rules did not pass.";
    if (this.evidence.ok) run.pending = {opens:bar.time+this.seconds, expires:bar.time+(run.config.expiry+1)*this.seconds};
  }

  processPrice(price, time, barTime, opening = false) {
    if (this.quote && time < this.quote.time) return;
    this.updateQuote(price,time,barTime);
    const position = this.position;
    if (position?.exitPending && opening) this.close("Exit rule");
    else if (position && (price-position.stop)*direction(position.side) <= 0) this.close("Stop loss");
    else if (position && (price-position.target)*direction(position.side) >= 0) this.close("Target reached");
    const run = this.activation;
    if (opening && run?.pending && barTime >= run.pending.opens) {
      const pending = run.pending;
      run.pending = null;
      if (barTime >= pending.expires || barTime !== pending.opens) {
        this.status = "Entry skipped because the next candle was unavailable.";
      } else {
        const {direction,quantity,stop,target} = run.config;
        const issue = this.enter(direction,quantity,stop,target,run);
        if (issue) this.status = issue;
      }
    }
  }

  processReplay(candles) {
    const candle = candles.at(-1);
    this.processPrice(candle.open,candle.time,candle.time,true);
    const position = this.position;
    if (position) {
      const long = position.side === "Buy";
      const stopHit = long ? candle.low <= position.stop : candle.high >= position.stop;
      const targetHit = long ? candle.high >= position.target : candle.low <= position.target;
      if (stopHit || targetHit) this.close(stopHit ? "Stop loss" : "Target reached",stopHit ? position.stop : position.target);
    }
    this.updateQuote(candle.close,candle.time+this.seconds-1,candle.time);
    this.evaluateClose(candles);
  }

  markers(candles) {
    const rows = this.account.closed.filter(row => row.key === this.key);
    if (this.position) rows.push(this.position);
    const at = (time, fallback) => {
      if (!candles) return fallback;
      for (let index = candles.length - 1; index >= 0; index--) {
        const bar = candles[index];
        if (time >= bar.time) return time < bar.time + this.seconds ? bar.time : null;
      }
      return null;
    };
    return rows.flatMap(row => [
      {time:at(row.time,row.barTime),price:row.price,kind:row.side.toLowerCase()},
      ...(row.exitPrice == null ? [] : [{time:at(row.exitTime,row.exitBarTime),price:row.exitPrice,kind:"exit"}]),
    ]);
  }
}
