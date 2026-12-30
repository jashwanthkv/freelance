const timeZone = "Asia/Kolkata";
const dayKey = new Intl.DateTimeFormat("en-GB", { timeZone, dateStyle: "short" });
const dayLabel = new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short" });
const timeLabel = new Intl.DateTimeFormat("en-GB", {
  timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const fullDate = new Intl.DateTimeFormat("en-IN", {
  timeZone, day: "numeric", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const priceLabel = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});

const volumeLabel = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const compactVolume = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

const up = "#008f58";
const down = "#e02740";

export class ChartView {
  constructor({ canvas, latest, zoomIn, zoomOut, fields, time, tooltip }) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.buttons = { latest, zoomIn, zoomOut };
    this.fields = fields;
    this.time = time;
    this.tooltip = tooltip;
    this.candles = [];
    this.start = null;
    this.targetCount = null;

    new ResizeObserver(() => this.render()).observe(canvas);
    zoomIn.addEventListener("click", () => this.zoom(0.7));
    zoomOut.addEventListener("click", () => this.zoom(1.4));
    latest.addEventListener("click", () => this.showLatest());
    canvas.addEventListener("keydown", (event) => this.onKey(event));
    canvas.addEventListener("pointerdown", (event) => this.startDrag(event));
    canvas.addEventListener("pointermove", (event) => this.movePointer(event));
    canvas.addEventListener("pointerup", (event) => this.endDrag(event));
    canvas.addEventListener("pointercancel", (event) => this.endDrag(event));
    canvas.addEventListener("lostpointercapture", (event) => this.endDrag(event));
    canvas.addEventListener("pointerleave", (event) => {
      if (this.drag || event.pointerType === "touch" || !this.hover) return;
      this.hover = null;
      this.render();
    });
    canvas.addEventListener("blur", () => {
      if (!this.keyboardSelection) return;
      this.keyboardSelection = false;
      this.render();
    });
    document.addEventListener("pointerdown", (event) => {
      if (event.target === canvas || !this.hover) return;
      this.hover = null;
      this.render();
    });
  }

  setCandles(candles, reset = false) {
    this.candles = candles;
    if (reset) {
      this.start = null;
      this.targetCount = null;
      this.hover = null;
      this.keyboardSelection = false;
    }
    this.render();
  }

  setFilter(filter) {
    this.filter = filter;
    this.hover = null;
    this.keyboardSelection = false;
    this.render();
  }

  setTradeMarkers(markers) {
    this.tradeMarkers = markers;
    this.render();
  }

  showLatest() {
    this.start = null;
    this.hover = null;
    this.render();
  }

  zoom(factor) {
    const { count, start } = this.viewport();
    if (!count) return;
    const next = Math.min(this.candles.length, Math.max(8, Math.round(count * factor)));
    this.targetCount = next;
    if (this.start !== null) this.start = start + Math.round((count - next) / 2);
    this.hover = null;
    this.render();
  }

  viewport() {
    const defaultCount = Math.max(20, Math.min(80, Math.floor(this.canvas.clientWidth / 8)));
    const count = Math.min(this.candles.length, this.targetCount ?? defaultCount);
    const lastStart = this.candles.length - count;
    const start = Math.min(lastStart, Math.max(0, this.start ?? lastStart));
    return { count, start, lastStart };
  }

  pan(start) {
    const { lastStart } = this.viewport();
    this.start = start >= lastStart ? null : Math.max(0, start);
    this.hover = null;
    this.render();
  }

  onKey(event) {
    if (event.key === "Escape" && !this.tooltip.hidden) {
      this.hover = null;
      this.keyboardSelection = false;
      this.render();
      event.preventDefault();
      return;
    }
    const { count, start } = this.viewport();
    if (!count || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;

    this.keyboardSelection = true;
    const step = Math.max(1, Math.round(count / 8));
    if (event.key === "ArrowLeft") this.pan(start - step);
    else if (event.key === "ArrowRight") this.pan(start + step);
    else if (event.key === "Home") this.pan(0);
    else this.showLatest();
    event.preventDefault();
  }

  startDrag(event) {
    if (!event.isPrimary || event.button !== 0 || !this.frame) return;
    const { x, y } = this.pointerPosition(event);
    if (x < this.frame.left || x >= this.frame.right || y < this.frame.top || y > this.frame.bottom) return;
    this.keyboardSelection = false;
    this.drag = { id: event.pointerId, x, start: this.viewport().start };
    this.canvas.setPointerCapture(event.pointerId);
  }

  endDrag(event) {
    if (this.drag?.id !== event.pointerId) return;
    const tapped = event.type === "pointerup" && event.pointerType === "touch" &&
      !this.canvas.dataset.dragging;
    this.drag = null;
    delete this.canvas.dataset.dragging;
    if (tapped) {
      this.hover = this.pointerPosition(event);
      this.render();
    }
  }

  pointerPosition(event) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  movePointer(event) {
    if (!event.isPrimary || !this.frame) return;
    const { x, y } = this.pointerPosition(event);
    if (this.drag && (Math.abs(x - this.drag.x) > 4 || this.canvas.dataset.dragging)) {
      this.canvas.dataset.dragging = "true";
      this.pan(this.drag.start - Math.round((x - this.drag.x) / this.frame.step));
      return;
    }
    this.keyboardSelection = false;
    this.hover = { x, y };
    this.render();
  }

  showTooltip(candle, x, y) {
    for (const [field, node] of Object.entries(this.fields)) {
      const value = candle[field];
      node.textContent = field === "volume"
        ? Number.isFinite(value) ? volumeLabel.format(value) : "—"
        : priceLabel.format(value);
    }
    this.time.textContent = fullDate.format(candle.time * 1000) + " IST";
    this.time.dateTime = new Date(candle.time * 1000).toISOString();
    this.tooltip.hidden = false;

    const { offsetWidth, offsetHeight } = this.tooltip;
    const gap = 14;
    const inset = 8;
    const horizontalLimit = this.canvas.clientWidth - offsetWidth - inset;
    const verticalLimit = this.canvas.clientHeight - offsetHeight - inset;
    const left = x + gap <= horizontalLimit ? x + gap : x - offsetWidth - gap;
    const top = y + gap <= verticalLimit ? y + gap : y - offsetHeight - gap;
    this.tooltip.style.transform = "translate(" +
      Math.max(inset, Math.min(horizontalLimit, left)) + "px, " +
      Math.max(inset, Math.min(verticalLimit, top)) + "px)";
  }

  render() {
    const { canvas, context: ctx } = this;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const { count, start } = this.viewport();
    const visible = this.candles.slice(start, start + count);
    canvas.dataset.ready = String(count > 0);
    this.buttons.zoomIn.disabled = count <= 8;
    this.buttons.zoomOut.disabled = count >= this.candles.length;
    this.buttons.latest.disabled = count === 0;
    this.frame = null;
    if (!count || width < 120 || height < 100) {
      this.tooltip.hidden = true;
      return;
    }

    let low = Infinity;
    let high = -Infinity;
    let maxVolume = 0;
    for (const candle of visible) {
      low = Math.min(low, candle.low);
      high = Math.max(high, candle.high);
      maxVolume = Math.max(maxVolume, candle.volume ?? 0);
    }
    const pad = Math.max((high - low) * 0.09, Math.abs(high) * 0.00002, 0.02);
    const min = low - pad;
    const max = high + pad;
    const left = 8;
    const right = width - 86;
    const top = 12;
    const bottom = height - 28;
    const volumeTop = bottom - Math.min(115, Math.max(64, height * 0.23));
    const priceBottom = volumeTop - 10;
    const step = (right - left) / count;
    this.frame = { left, right, top, bottom, step };

    const x = (index) => left + (index + 0.5) * step;
    const y = (price) => top + (max - price) * (priceBottom - top) / (max - min);
    const line = (x1, y1, x2, y2) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#505963";
    ctx.strokeStyle = "#e5e9ed";
    const rawStep = (max - min) / 5;
    const power = 10 ** Math.floor(Math.log10(rawStep));
    const gridStep = ([1, 2, 5, 10].find((size) => size * power >= rawStep) ?? 10) * power;
    for (let price = Math.ceil(min / gridStep) * gridStep; price <= max; price += gridStep) {
      const level = Math.round(y(price)) + 0.5;
      line(left, level, right, level);
      ctx.fillText(priceLabel.format(price), right + 8, level);
    }
    ctx.fillStyle = "#f5f7f9";
    ctx.fillRect(left, volumeTop, right - left, bottom - volumeTop);
    line(left, volumeTop + 0.5, right, volumeTop + 0.5);
    line(left, bottom + 0.5, right, bottom + 0.5);
    ctx.fillStyle = "#505963";
    ctx.fillText(maxVolume > 0 ? "Volume" : "Volume unavailable", left + 6, volumeTop + 12);
    const barHeight = bottom - volumeTop - 22;
    if (maxVolume > 0) {
      ctx.fillText(compactVolume.format(maxVolume), right + 8, volumeTop + 22);
      ctx.fillText("0", right + 8, bottom);
    }

    const matches = visible.map((candle) =>
      !this.filter || (candle.close >= candle.open) === (this.filter === "green")
    );
    ctx.textAlign = "center";
    const firstDay = dayKey.format(visible[0].time * 1000);
    const singleDay = firstDay === dayKey.format(visible.at(-1).time * 1000);
    const labelEvery = Math.ceil(86 / step);
    let previousDay;
    const bodyWidth = Math.max(1, Math.min(15, step * 0.74));
    const snap = (value) => Math.round(value * ratio) / ratio;
    for (const [index, candle] of visible.entries()) {
      const center = x(index);
      if (index % labelEvery === 0 && center >= left + 22 && center <= right - 23) {
        const timestamp = candle.time * 1000;
        const day = dayKey.format(timestamp);
        const label = singleDay || day === previousDay ? timeLabel.format(timestamp) : dayLabel.format(timestamp);
        ctx.fillStyle = "#505963";
        ctx.fillText(label, center, bottom + 16);
        previousDay = day;
      }
      if (!matches[index]) continue;
      const rising = candle.close >= candle.open;
      const bodyLeft = snap(center - bodyWidth / 2);
      ctx.strokeStyle = ctx.fillStyle = rising ? up : down;
      const wickX = (Math.floor(center * ratio) + 0.5) / ratio;
      line(wickX, y(candle.high), wickX, y(candle.low));
      ctx.fillRect(bodyLeft, snap(y(Math.max(candle.open, candle.close))),
        snap(bodyWidth), Math.max(2, snap(Math.abs(y(candle.open) - y(candle.close)))));
      if (candle.volume > 0) {
        const bar = Math.max(1, snap(candle.volume / maxVolume * barHeight));
        ctx.fillStyle = rising ? "#008f58a6" : "#e02740a6";
        ctx.fillRect(bodyLeft, bottom - bar, snap(bodyWidth), bar);
      }
    }

    for (const marker of this.tradeMarkers ?? []) {
      const index = visible.findIndex(candle => candle.time === marker.time);
      if (index === -1 || !matches[index]) continue;
      const center = x(index);
      const markerY = Math.min(priceBottom - 10, Math.max(top + 10, y(marker.price)));
      const color = marker.kind === "exit" ? "#595d70" : marker.kind === "buy" ? up : down;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(center, markerY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.textAlign = center + 42 > right ? "right" : "left";
      ctx.fillText(marker.kind.toUpperCase(), center + (center + 42 > right ? -8 : 8), markerY - 7);
    }
    const lastMatch = matches.lastIndexOf(true);
    if (lastMatch === -1) {
      ctx.fillStyle = "#505963";
      ctx.fillText("No " + this.filter + " candles in this view", (left + right) / 2, (priceBottom + top) / 2);
      this.tooltip.hidden = true;
      return;
    }

    const anchor = this.keyboardSelection
      ? { x: x(lastMatch), y: y(visible[lastMatch].close) }
      : this.hover;
    if (!anchor || anchor.x < left || anchor.x >= right || anchor.y < top || anchor.y > bottom) {
      this.tooltip.hidden = true;
      return;
    }

    const index = Math.min(count - 1, Math.floor((anchor.x - left) / step));
    if (!matches[index]) {
      this.tooltip.hidden = true;
      return;
    }
    ctx.strokeStyle = "#0058d880";
    ctx.setLineDash([4, 4]);
    line(x(index), top, x(index), bottom);
    if (anchor.y <= priceBottom) line(left, anchor.y, right, anchor.y);
    ctx.setLineDash([]);
    this.showTooltip(visible[index], anchor.x, anchor.y);
  }
}
