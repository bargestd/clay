import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import "./ScrubbySlider.css";

export interface ScrubbySliderProps {
  /** Controlled value. Omit to use `defaultValue` (uncontrolled). */
  value?: number;
  defaultValue?: number;
  /** Fires continuously while scrubbing, typing-commit, or keyboard stepping. */
  onChange?: (value: number) => void;
  /** Fires once when an interaction ends (pointer up, Enter, blur). */
  onCommit?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Accessible name. Shown as a tooltip, or as a visible label (see `labelPosition`). */
  label?: string;
  /**
   * Where the label shows:
   * - "tooltip" (default): on hover, above the field
   * - "inline": to the left of the field
   * - "overline": above the field
   * - "inset": inside the field, after the icon; the value moves to the right
   * Inline and overline labels are scrubbable: press on the label and drag.
   */
  labelPosition?: "tooltip" | "inline" | "overline" | "inset";
  /** Value change per pixel when dragging the label. Defaults to `step`. */
  labelSensitivity?: number;
  /** Show − / + buttons on the right. Click steps by `step` (Shift ×10); hold to repeat. */
  stepper?: boolean;
  /**
   * Where the stepper buttons go:
   * - "end" (default): both buttons after the field
   * - "sides": decrease on the left, increase on the right; the value is centered
   */
  stepperPosition?: "end" | "sides";
  /** Button glyphs: "plusminus" (− / +, default) or "chevrons" (‹ / ›). */
  stepperIcons?: "plusminus" | "chevrons";
  /**
   * Custom content for the decrease and increase buttons, in place of the glyphs (e.g. ["F", "M"]): a text label
   * names the end each button steps toward. (Adam override: Kobina, 20 Nov 2026, Sex's F / M stepper)
   */
  stepperLabels?: [React.ReactNode, React.ReactNode];
  /** The buttons' accessible names and tooltips (default "Decrease <label>" / "Increase <label>"). */
  stepperTitles?: [string, string];
  /** Leading icon (hidden while scrubbing). */
  icon?: React.ReactNode;
  /** Trailing adornment inside the field (hidden while scrubbing). */
  trailing?: React.ReactNode;
  /** Unit rendered after the number, e.g. "%" or "px". */
  suffix?: string;
  /** Decimal places shown. Defaults to the number of decimals in `step`. */
  precision?: number;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  /** Pixels the pointer must travel before a press becomes a scrub. */
  dragThreshold?: number;
  /** Tooltip delay in ms. */
  tooltipDelay?: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

const decimalsOf = (n: number) => {
  const s = String(n);
  const i = s.indexOf(".");
  return i === -1 ? 0 : s.length - i - 1;
};

/** Evaluate a tiny arithmetic expression like "12*2" or "50 - 8" safely. */
function parseExpression(input: string): number | null {
  const src = input.replace(/,/g, ".").replace(/[^0-9+\-*/().\s]/g, "");
  if (!src.trim()) return null;
  let i = 0;
  const peek = () => src[i];
  const skip = () => {
    while (src[i] === " ") i++;
  };
  const num = (): number => {
    skip();
    if (peek() === "(") {
      i++;
      const v = expr();
      skip();
      if (peek() === ")") i++;
      return v;
    }
    if (peek() === "-") {
      i++;
      return -num();
    }
    if (peek() === "+") {
      i++;
      return num();
    }
    const start = i;
    while (/[0-9.]/.test(src[i] ?? "")) i++;
    const v = parseFloat(src.slice(start, i));
    if (Number.isNaN(v)) throw new Error("NaN");
    return v;
  };
  const term = (): number => {
    let v = num();
    for (;;) {
      skip();
      if (peek() === "*") { i++; v *= num(); }
      else if (peek() === "/") { i++; v /= num(); }
      else return v;
    }
  };
  const expr = (): number => {
    let v = term();
    for (;;) {
      skip();
      if (peek() === "+") { i++; v += term(); }
      else if (peek() === "-") { i++; v -= term(); }
      else return v;
    }
  };
  try {
    const v = expr();
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

export function ScrubbySlider({
  value: controlled,
  defaultValue = 0,
  onChange,
  onCommit,
  min = 0,
  max = 100,
  step = 1,
  label,
  icon,
  trailing,
  suffix = "",
  precision,
  disabled = false,
  className = "",
  style,
  dragThreshold = 3,
  tooltipDelay = 500,
  labelPosition = "tooltip",
  labelSensitivity,
  stepper = false,
  stepperPosition = "end",
  stepperIcons = "plusminus",
    stepperLabels,
    stepperTitles,
}: ScrubbySliderProps) {
  const isControlled = controlled !== undefined;
  const [inner, setInner] = useState(defaultValue);
  const value = clamp(isControlled ? controlled! : inner, min, max);

  const digits = precision ?? decimalsOf(step);
  const format = (n: number) => n.toFixed(digits);

  const [mode, setMode] = useState<"idle" | "pressing" | "scrubbing" | "editing">("idle");
  const [hovered, setHovered] = useState(false);
  const [showTip, setShowTip] = useState(false);
  const [draft, setDraft] = useState("");

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const press = useRef<{ x: number; id: number } | null>(null);
  const labelPress = useRef<{
    id: number;
    startX: number;
    lastX: number;
    acc: number;
    moved: boolean;
  } | null>(null);
  const labelId = useId();
  /** Label rendered outside the field (inline / overline). */
  const hasVisibleLabel = !!label && (labelPosition === "inline" || labelPosition === "overline");
  const isInset = !!label && labelPosition === "inset";
  /** Whether the field is wrapped by another element that should carry className/style. */
  const isWrapped = hasVisibleLabel || stepper;
  const latest = useRef(value);
  latest.current = value;
  const tipTimer = useRef<number>(undefined); // ACCRA: React 19's types want useRef's argument
  const tipId = useId();

  const ratio = max === min ? 0 : (value - min) / (max - min);

  const emit = useCallback(
    (next: number) => {
      const snapped = clamp(Math.round((next - min) / step) * step + min, min, max);
      const fixed = Number(snapped.toFixed(Math.max(digits, decimalsOf(step))));
      if (fixed === latest.current) return;
      latest.current = fixed;
      if (!isControlled) setInner(fixed);
      onChange?.(fixed);
    },
    [min, max, step, digits, isControlled, onChange]
  );

  const valueFromClientX = (clientX: number) => {
    const rect = rootRef.current!.getBoundingClientRect();
    const r = clamp((clientX - rect.left) / rect.width, 0, 1);
    return min + r * (max - min);
  };

  /* ---------- tooltip ---------- */
  useEffect(() => {
    window.clearTimeout(tipTimer.current);
    if (hovered && label && labelPosition === "tooltip" && mode === "idle") {
      tipTimer.current = window.setTimeout(() => setShowTip(true), tooltipDelay);
    } else {
      setShowTip(false);
    }
    return () => window.clearTimeout(tipTimer.current);
  }, [hovered, label, labelPosition, mode, tooltipDelay]);

  /* ---------- pointer: press → scrub or click-to-edit ---------- */
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || mode === "editing" || e.button !== 0) return;
    e.preventDefault();
    rootRef.current?.setAttribute("data-pointer-focus", "");
    rootRef.current?.focus({ preventScroll: true });
    rootRef.current?.setPointerCapture(e.pointerId);
    press.current = { x: e.clientX, id: e.pointerId };
    setMode("pressing");
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!press.current || press.current.id !== e.pointerId) return;
    if (mode === "pressing") {
      if (Math.abs(e.clientX - press.current.x) < dragThreshold) return;
      setMode("scrubbing");
      document.body.classList.add("scrubby-is-scrubbing");
    }
    emit(valueFromClientX(e.clientX));
  };

  const endPress = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (!press.current || press.current.id !== e.pointerId) return;
    rootRef.current?.releasePointerCapture?.(e.pointerId);
    press.current = null;
    document.body.classList.remove("scrubby-is-scrubbing");
    if (mode === "pressing" && !cancelled) {
      startEditing();
    } else {
      setMode("idle");
      if (mode === "scrubbing") onCommit?.(latest.current);
    }
  };

  useEffect(
    () => () => document.body.classList.remove("scrubby-is-scrubbing", "scrubby-is-label-scrubbing"),
    []
  );

  /* ---------- label: press + drag changes the value by the x delta ---------- */
  const onLabelPointerDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    if (mode === "editing") commitDraft();
    e.currentTarget.setPointerCapture(e.pointerId);
    labelPress.current = {
      id: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      acc: latest.current,
      moved: false,
    };
  };

  const onLabelPointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    const lp = labelPress.current;
    if (!lp || lp.id !== e.pointerId) return;
    if (!lp.moved) {
      if (Math.abs(e.clientX - lp.startX) < dragThreshold) return;
      lp.moved = true;
      lp.lastX = e.clientX;
      setMode("scrubbing");
      document.body.classList.add("scrubby-is-label-scrubbing");
      return;
    }
    const dx = e.clientX - lp.lastX;
    lp.lastX = e.clientX;
    // Shift = 10× faster, Alt/Option = 10× finer.
    const mod = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    lp.acc = clamp(lp.acc + dx * (labelSensitivity ?? step) * mod, min, max);
    emit(lp.acc);
  };

  const onLabelPointerUp = (e: React.PointerEvent<HTMLSpanElement>) => {
    const lp = labelPress.current;
    if (!lp || lp.id !== e.pointerId) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    labelPress.current = null;
    document.body.classList.remove("scrubby-is-label-scrubbing");
    if (lp.moved) {
      setMode("idle");
      onCommit?.(latest.current);
    }
    // A plain click on the label focuses the field, like a native <label>.
    rootRef.current?.setAttribute("data-pointer-focus", "");
    rootRef.current?.focus({ preventScroll: true });
  };

  /* ---------- text editing ---------- */
  const startEditing = () => {
    setDraft(format(latest.current));
    setMode("editing");
  };

  useLayoutEffect(() => {
    if (mode === "editing" && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [mode]);

  const commitDraft = () => {
    const parsed = parseExpression(draft);
    if (parsed !== null) emit(parsed);
    setMode("idle");
    onCommit?.(latest.current);
  };

  const cancelEditing = () => {
    setMode("idle");
    rootRef.current?.focus({ preventScroll: true });
  };

  /* ---------- keyboard on the field ---------- */
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || mode === "editing") return;
    rootRef.current?.removeAttribute("data-pointer-focus");
    const big = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    let next: number | null = null;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowUp":
        next = latest.current + step * big;
        break;
      case "ArrowLeft":
      case "ArrowDown":
        next = latest.current - step * big;
        break;
      case "PageUp":
        next = latest.current + step * 10;
        break;
      case "PageDown":
        next = latest.current - step * 10;
        break;
      case "Home":
        next = min;
        break;
      case "End":
        next = max;
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        startEditing();
        return;
      default:
        if (/^[0-9.\-]$/.test(e.key)) {
          // Start typing straight away, replacing the value.
          e.preventDefault();
          setDraft(e.key);
          setMode("editing");
          requestAnimationFrame(() => {
            const el = inputRef.current;
            if (el) el.setSelectionRange(el.value.length, el.value.length);
          });
        }
        return;
    }
    e.preventDefault();
    emit(next);
    onCommit?.(latest.current);
  };

  /* ---------- − / + stepper (click, or press and hold to repeat) ---------- */
  const repeatTimer = useRef<number>(undefined); // ACCRA: React 19's types want useRef's argument
  const repeating = useRef(false);

  const stepBy = (dir: 1 | -1, fast: boolean, boost = 1) => {
    emit(latest.current + dir * step * (fast ? 10 : 1) * boost);
  };

  const stopRepeat = () => {
    window.clearTimeout(repeatTimer.current);
    if (repeating.current) {
      repeating.current = false;
      onCommit?.(latest.current);
    }
  };

  const startRepeat = (e: React.PointerEvent<HTMLButtonElement>, dir: 1 | -1) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault(); // keep focus where it is
    if (mode === "editing") commitDraft();
    repeating.current = true;
    const fast = e.shiftKey;
    stepBy(dir, fast);
    let delay = 380;
    let ticks = 0;
    const tick = () => {
      const before = latest.current;
      ticks++;
      // Accelerate while held: shorter delays first, then bigger steps.
      const boost = ticks > 60 ? 10 : ticks > 25 ? 3 : 1;
      stepBy(dir, fast, boost);
      if (latest.current === before) return stopRepeat(); // hit min/max
      delay = Math.max(35, delay * 0.8);
      repeatTimer.current = window.setTimeout(tick, delay);
    };
    repeatTimer.current = window.setTimeout(tick, delay);
  };

  useEffect(() => () => window.clearTimeout(repeatTimer.current), []);

  const scrubbing = mode === "scrubbing";
  const editing = mode === "editing";
  const showHandle = !disabled && !editing && (hovered || scrubbing);

  const labelScrubbing = scrubbing && labelPress.current?.moved === true;

  const classes = [
    "scrubby",
    hovered && "scrubby--hover",
    scrubbing && "scrubby--scrubbing",
    editing && "scrubby--editing",
    disabled && "scrubby--disabled",
    isInset && "scrubby--inset",
    stepper && "scrubby--has-stepper",
    stepper && stepperPosition === "sides" && "scrubby--stepper-sides",
    !isWrapped && className,
  ]
    .filter(Boolean)
    .join(" ");

  const field = (
    <div
      ref={rootRef}
      className={classes}
      style={{ ...(isWrapped ? null : style), ["--scrubby-ratio" as string]: ratio }}
      role="slider"
      tabIndex={disabled || editing ? -1 : 0}
      aria-label={hasVisibleLabel ? undefined : label}
      aria-labelledby={hasVisibleLabel ? labelId : undefined}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${format(value)}${suffix}`}
      aria-disabled={disabled || undefined}
      aria-describedby={showTip ? tipId : undefined}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endPress(e)}
      onPointerCancel={(e) => endPress(e, true)}
      onKeyDown={onKeyDown}
      onBlur={() => rootRef.current?.removeAttribute("data-pointer-focus")}
    >
      <div className="scrubby__fill" aria-hidden />

      {icon && <span className="scrubby__icon" aria-hidden>{icon}</span>}

      {isInset && <span className="scrubby__inset-label" aria-hidden>{label}</span>}

      <span className="scrubby__value">
        {editing ? (
          <input
            ref={inputRef}
            className="scrubby__input"
            value={draft}
            inputMode="decimal"
            aria-label={label}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitDraft();
                rootRef.current?.focus({ preventScroll: true });
              } else if (e.key === "Escape") {
                e.preventDefault();
                cancelEditing();
              }
              e.stopPropagation();
            }}
            style={{ width: `calc(${Math.max(draft.length, 1)}ch + 2px)` }}
          />
        ) : (
          <span className="scrubby__number">{format(value)}</span>
        )}
        {suffix && <span className="scrubby__suffix">{suffix}</span>}
      </span>

      {trailing && <span className="scrubby__trailing" aria-hidden>{trailing}</span>}

      <span className={`scrubby__handle${showHandle ? " is-visible" : ""}`} aria-hidden />

      {label && labelPosition === "tooltip" && (
        <span id={tipId} role="tooltip" className={`scrubby__tooltip${showTip ? " is-visible" : ""}`}>
          {label}
        </span>
      )}
    </div>
  );

  const atMin = value <= min;
  const atMax = value >= max;

  const glyph = (dir: 1 | -1) =>
    stepperLabels ? (
      <span className="scrubby-stepper__label">{stepperLabels[dir < 0 ? 0 : 1]}</span>
    ) : stepperIcons === "chevrons" ? (
      <svg viewBox="0 0 16 16" aria-hidden>
        <path d={dir < 0 ? "M9.75 3.75 5.5 8l4.25 4.25" : "M6.25 3.75 10.5 8l-4.25 4.25"} />
      </svg>
    ) : (
      <svg viewBox="0 0 16 16" aria-hidden>
        <path d={dir < 0 ? "M3.5 8h9" : "M3.5 8h9M8 3.5v9"} />
      </svg>
    );

  const stepButton = (dir: 1 | -1) => (
    <button
      type="button"
      className="scrubby-stepper__btn"
      tabIndex={-1}
      aria-label={stepperTitles?.[dir < 0 ? 0 : 1] ?? `${dir < 0 ? "Decrease" : "Increase"}${label ? ` ${label}` : ""}`}
      title={stepperTitles?.[dir < 0 ? 0 : 1]}
      disabled={disabled || (dir < 0 ? atMin : atMax)}
      onPointerDown={(e) => startRepeat(e, dir)}
      onPointerUp={stopRepeat}
      onPointerLeave={stopRepeat}
      onPointerCancel={stopRepeat}
      onClick={(e) => e.detail === 0 && stepBy(dir, e.shiftKey)}
    >
      {glyph(dir)}
    </button>
  );

  const sides = stepperPosition === "sides";

  const control = stepper ? (
    <div
      className={[
        "scrubby-group",
        `scrubby-group--${sides ? "sides" : "end"}`,
        disabled && "scrubby-group--disabled",
        !hasVisibleLabel && className,
      ]
        .filter(Boolean)
        .join(" ")}
      style={hasVisibleLabel ? undefined : style}
    >
      {sides ? (
        <>
          <div className="scrubby-stepper scrubby-stepper--start">{stepButton(-1)}</div>
          {field}
          <div className="scrubby-stepper scrubby-stepper--end">{stepButton(1)}</div>
        </>
      ) : (
        <>
          {field}
          <div className="scrubby-stepper scrubby-stepper--end">
            {stepButton(-1)}
            {stepButton(1)}
          </div>
        </>
      )}
    </div>
  ) : (
    field
  );

  if (!hasVisibleLabel) return control;

  return (
    <div
      className={[
        "scrubby-field",
        `scrubby-field--${labelPosition}`,
        labelScrubbing && "scrubby-field--label-scrubbing",
        disabled && "scrubby-field--disabled",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      style={style}
    >
      <span
        id={labelId}
        className="scrubby-label"
        onPointerDown={onLabelPointerDown}
        onPointerMove={onLabelPointerMove}
        onPointerUp={onLabelPointerUp}
        onPointerCancel={onLabelPointerUp}
      >
        {label}
      </span>
      {control}
    </div>
  );
}

export default ScrubbySlider;
