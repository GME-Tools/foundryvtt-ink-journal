export class InkPageSheet extends foundry.appv1.sheets.JournalPageSheet {
  get template() {
    const mode = this.isEditable ? "edit" : "view";
    return `modules/foundryvtt-ink-journal/templates/journal/page-${this.document.type}-${mode}.html`;
  }

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["ink-journal", "journal-page"],
      width: 900,
      height: 700,
      resizable: true
    });
  }

  #tool = null;
  #redoStack = [];

  activateListeners(html) {
    super.activateListeners(html);

    const canvas = html[0].querySelector("canvas.ink-canvas");
    if (!canvas) return;

    this.#setupCanvas(canvas);

    const t = this.document.system.tool ?? {};
    this.#tool = {
      mode: t.mode ?? "pen",
      eraserMode: t.eraserMode ?? "pixel",
      color: t.color ?? "#111111",
      baseSize: Number(t.baseSize ?? 2.5),
      alpha: Number(t.alpha ?? 1.0)
    };

    this.#redrawAll(canvas);

    if (!this.isEditable) return;

    this.#bindToolbar(html, canvas);
    this.#bindDrawing(canvas);
  }

  #setupCanvas(canvas) {
    const w = this.document.system.width ?? 1400;
    const h = this.document.system.height ?? 900;

    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }

  #getStrokes() {
    return Array.isArray(this.document.system.strokes) ? this.document.system.strokes : [];
  }

  #redrawAll(canvas) {
    const ctx = canvas.getContext("2d");
    const w = this.document.system.width ?? 1400;
    const h = this.document.system.height ?? 900;

    ctx.clearRect(0, 0, w, h);

    for (const stroke of this.#getStrokes()) {
      this.#drawStroke(ctx, stroke);
    }
  }

  #dist2(x1, y1, x2, y2) {
    const dx = x1 - x2;
    const dy = y1 - y2;
    return dx * dx + dy * dy;
  }

  #strokeHitTest(stroke, x, y, radius) {
    const pts = stroke?.points ?? [];
    if (!pts.length) return false;
    const r2 = radius * radius;

    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      if (this.#dist2(p.x, p.y, x, y) <= r2) return true;
    }
    return false;
  }

  #drawStroke(ctx, stroke) {
    const isEraser = stroke.tool === "eraser";
    const pts = stroke?.points ?? [];
    if (pts.length < 2) return;

    ctx.strokeStyle = stroke.color ?? "#111111";
    ctx.globalAlpha = stroke.alpha ?? 1.0;

    const base = stroke.baseSize ?? 2.5;

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);

    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      const pressure = (typeof p.p === "number" ? p.p : 0.5);

      if (isEraser) {
        ctx.save();
        ctx.globalCompositeOperation = "destination-out";
        ctx.globalAlpha = 1.0;
        ctx.lineWidth = Math.max(2, base * (0.8 + pressure) * 2.0);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.restore();

        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
      } else {
        ctx.lineWidth = Math.max(0.5, base * (0.5 + pressure));
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
      }
    }

    ctx.globalAlpha = 1.0;
  }

  #bindToolbar(html, canvas) {
    const root = html[0];

    const colorInput = root.querySelector('input[name="ink-color"]');
    const sizeInput = root.querySelector('input[name="ink-size"]');
    const sizeValue = root.querySelector(".ink-size-value");
    const modeBtn = root.querySelector('[data-action="toggle-mode"]');
    const modeLabel = root.querySelector(".ink-mode-label");
    const alphaInput = root.querySelector('input[name="ink-alpha"]');
    const alphaValue = root.querySelector(".ink-alpha-value");
    const eraserModeSelect = root.querySelector('select[name="ink-eraser-mode"]');

    const refreshModeUI = () => {
      const isEraser = this.#tool.mode === "eraser";
      if (modeLabel) modeLabel.textContent = isEraser ? "Gomme" : "Stylo";
      if (modeBtn) modeBtn.classList.toggle("is-eraser", isEraser);

      if (colorInput) colorInput.disabled = isEraser;
    };

    if (modeBtn) {
      refreshModeUI();
      modeBtn.addEventListener("click", () => {
        this.#tool.mode = (this.#tool.mode === "eraser") ? "pen" : "eraser";
        refreshModeUI();
        this.document.update({ "system.tool.mode": this.#tool.mode }, { render: false });
      });
    }

    if (eraserModeSelect) {
      eraserModeSelect.value = this.#tool.eraserMode ?? "pixel";

      eraserModeSelect.addEventListener("change", () => {
        this.#tool.eraserMode = eraserModeSelect.value === "stroke" ? "stroke" : "pixel";
        this.document.update({ "system.tool.eraserMode": this.#tool.eraserMode }, { render: false });
      });
    }

    if (colorInput) {
      colorInput.value = this.#tool.color;
      colorInput.addEventListener("input", () => {
        this.#tool.color = colorInput.value;
      });

      colorInput.addEventListener("change", () => {
        this.document.update(
          { "system.tool.color": this.#tool.color },
          { render: false }
        );
      });
    }

    if (sizeInput) {
      const setLocal = () => {
        const v = Number(sizeInput.value);
        if (!Number.isFinite(v)) return;
        this.#tool.baseSize = v;
        if (sizeValue) sizeValue.textContent = String(v);
      };

      sizeInput.value = String(this.#tool.baseSize);
      if (sizeValue) sizeValue.textContent = String(this.#tool.baseSize);

      sizeInput.addEventListener("input", setLocal);

      sizeInput.addEventListener("change", () => {
        setLocal();
        this.document.update(
          { "system.tool.baseSize": this.#tool.baseSize },
          { render: false }
        );
      });
    }

    if (alphaInput) {
      alphaInput.value = String(this.#tool.alpha);
      if (alphaValue) alphaValue.textContent = String(this.#tool.alpha);

      const setLocal = () => {
        const v = Number(alphaInput.value);
        if (!Number.isFinite(v)) return;      
        this.#tool.alpha = Math.max(0, Math.min(1, v));
        if (alphaValue) alphaValue.textContent = String(this.#tool.alpha);
      };

      alphaInput.addEventListener("input", setLocal);
      alphaInput.addEventListener("change", () => {
        setLocal();
        this.document.update({ "system.tool.alpha": this.#tool.alpha }, { render: false });
      });
    }

    root.querySelector('[data-action="undo"]')?.addEventListener("click", async () => {
      const strokes = this.#getStrokes();
      if (!strokes.length) return;

      const last = strokes.pop();
      this.#redoStack.push(last);

      await this.document.update({ "system.strokes": strokes });
      this.#redrawAll(canvas);
    });

    root.querySelector('[data-action="redo"]')?.addEventListener("click", async () => {
      if (!this.#redoStack.length) return;

      const strokes = this.#getStrokes();
      strokes.push(this.#redoStack.pop());

      await this.document.update({ "system.strokes": strokes });
      this.#redrawAll(canvas);
    });

    root.querySelector('[data-action="clear"]')?.addEventListener("click", async () => {
      this.#redoStack = [];
      await this.document.update({ "system.strokes": [] });
      this.#redrawAll(canvas);
    });
  }

  #bindDrawing(canvas) {
    const ctx = canvas.getContext("2d");

    let drawing = false;
    let current = null;
    let pendingDelete = new Set();
    let lastStrokeEraseCommit = 0;

    const getPos = (ev) => {
      const rect = canvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    };

    const onDown = (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;

      canvas.setPointerCapture(ev.pointerId);
      ev.preventDefault();

      drawing = true;

      this.#redoStack = [];

      const pos = getPos(ev);
      const pressure = (ev.pointerType === "pen" ? (ev.pressure || 0.5) : 0.5);

      current = {
        tool: this.#tool.mode,
        color: this.#tool.color,
        alpha: this.#tool.alpha,
        baseSize: this.#tool.baseSize,
        points: [{ x: pos.x, y: pos.y, p: pressure, t: Date.now() }]
      };
    };

    const onMove = (ev) => {
      if (!drawing || !current) return;
      ev.preventDefault();

      const events = typeof ev.getCoalescedEvents === "function"
        ? ev.getCoalescedEvents()
        : [ev];

      for (const e of events) {
        const pos = getPos(e);
        const pressure = (e.pointerType === "pen" ? (e.pressure || 0.5) : 0.5);

        const last = current.points[current.points.length - 1];
        const dx = pos.x - last.x;
        const dy = pos.y - last.y;
        if ((dx * dx + dy * dy) < 1.0) continue;

        if (current.tool === "eraser" && this.#tool.eraserMode === "stroke") {
          const radius = Math.max(6, this.#tool.baseSize * 2.5);
          const strokes = this.#getStrokes();

          for (let i = 0; i < strokes.length; i++) {
            const s = strokes[i];
            if (s.tool === "eraser") continue;
            if (this.#strokeHitTest(s, pos.x, pos.y, radius)) pendingDelete.add(i);
          }

          const now = Date.now();
          if (now - lastStrokeEraseCommit > 120) {
            const ctx = canvas.getContext("2d");

            const w = this.document.system.width ?? 1400;
            const h = this.document.system.height ?? 900;

            ctx.save();
            ctx.globalCompositeOperation = "source-over";
            ctx.globalAlpha = 1.0;
            ctx.clearRect(0, 0, w, h);
            ctx.restore();

            for (let i = 0; i < strokes.length; i++) {
              if (pendingDelete.has(i)) continue;
              this.#drawStroke(ctx, strokes[i]);
            }
            lastStrokeEraseCommit = now;
          }
          continue;
        }

        current.points.push({ x: pos.x, y: pos.y, p: pressure, t: Date.now() });

        if (current.tool === "eraser") {
          ctx.save();
          ctx.globalCompositeOperation = "destination-out";
          ctx.globalAlpha = 1.0;
          ctx.lineWidth = Math.max(2, current.baseSize * (0.8 + pressure) * 2.0);
          ctx.beginPath();
          ctx.moveTo(last.x, last.y);
          ctx.lineTo(pos.x, pos.y);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalCompositeOperation = "source-over";
          ctx.strokeStyle = current.color;
          ctx.globalAlpha = current.alpha;
          ctx.lineWidth = Math.max(0.5, current.baseSize * (0.5 + pressure));
          ctx.beginPath();
          ctx.moveTo(last.x, last.y);
          ctx.lineTo(pos.x, pos.y);
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    const onUp = async (ev) => {
      if (!drawing) return;
      ev.preventDefault();

      drawing = false;

      if (current?.tool === "eraser" && this.#tool.eraserMode === "stroke") {
        if (pendingDelete.size) {
          const strokes = this.#getStrokes();
          const toDelete = Array.from(pendingDelete).sort((a, b) => b - a);
          for (const idx of toDelete) strokes.splice(idx, 1);

          pendingDelete = new Set();
          await this.document.update({ "system.strokes": strokes });
          this.#redrawAll(canvas);
        }
        current = null;
        return;
      }

      try { canvas.releasePointerCapture(ev.pointerId); } catch (_) {}

      if (!current || current.points.length < 2) {
        current = null;
        return;
      }

      const strokes = this.#getStrokes();
      strokes.push(current);

      await this.document.update({ "system.strokes": strokes });
      this.#redrawAll(canvas);

      current = null;
    };

    canvas.addEventListener("pointerdown", onDown);
    const moveEvent = ("onpointerrawupdate" in canvas) ? "pointerrawupdate" : "pointermove";
    canvas.addEventListener(moveEvent, onMove, { passive: false });
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", (ev) => {
      if (drawing) onUp(ev);
    });
  }

}
