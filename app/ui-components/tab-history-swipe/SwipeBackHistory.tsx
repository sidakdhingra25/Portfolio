"use client";

/**
 * SwipeBackHistory
 * ----------------
 * Swipe right to go back. Swipe and hold to open a history menu and jump
 * several steps back at once.
 *
 * Self-contained: one file, no CSS framework required. Peer deps: react >= 19 (for <style href precedence>),
 * framer-motion (or `motion`) >= 11. Styles are injected once via React 19's
 * <style precedence> and themed with CSS variables (see THEMING at the bottom).
 *
 *   <SwipeBackHistory
 *     entries={[{ id: "a", title: "Home" }, { id: "b", title: "Docs" }]}   // oldest → newest
 *     onNavigate={(steps) => history.go(-steps)}
 *   >
 *     <YourPage />
 *   </SwipeBackHistory>
 */

import {
  animate,
  AnimatePresence,
  motion,
  MotionConfig,
  useMotionValue,
  useTransform,
} from "framer-motion";
import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";

/* ================================ types ================================ */

export type HistoryEntry = {
  /** Unique, stable key. */
  id: string;
  /** Text shown in the menu row (truncated with an ellipsis). */
  title: string;
  /** Optional leading icon / favicon (rendered in an 18×18 box). */
  icon?: ReactNode;
};

export type SwipeBackHistoryHandle = {
  /** Open the menu pinned (e.g. from a long-press or right-click on a back button). */
  open: () => void;
  /** Close the menu without navigating. */
  close: () => void;
};

export type SwipeBackHistoryProps = {
  /** Pages *behind* the current one, oldest first, most recent last. */
  entries: HistoryEntry[];
  /** Called with how many steps back to go (1 = previous page) and the chosen entry. */
  onNavigate: (steps: number, entry: HistoryEntry) => void;
  /** The gesture surface content. The whole element is the swipe area. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** "system" follows prefers-color-scheme. */
  theme?: "system" | "light" | "dark";
  disabled?: boolean;

  /** Hold-still time (ms) before the menu opens. Default 350. */
  holdMs?: number;
  /** Swipe distance (px) that arms the back button. Default 90. */
  armDistance?: number;
  /** Leftward drag (px) that collapses the menu while still holding. Default 50. */
  cancelDistance?: number;
  /** Vertical finger travel (px) per row while holding. Default 30. */
  rowStep?: number;
  /** Max rows shown (most recent N). Default 8. */
  maxEntries?: number;
  /** Menu width (px). Default 228. */
  menuWidth?: number;

  /** Show the keyboard hint footer when the menu is pinned. Default true. */
  showHint?: boolean;
  /** Accessible label for the menu. Default "History". */
  label?: string;
  /** Vibrate on supported devices when the menu opens / selection changes. Default true. */
  haptics?: boolean;
  /** Custom row content. Defaults to icon + title. */
  renderEntry?: (entry: HistoryEntry, state: { active: boolean }) => ReactNode;
  onOpenChange?: (open: boolean) => void;
  /** Imperative handle: open() / close(). */
  handleRef?: Ref<SwipeBackHistoryHandle>;
};

/* ============================== constants ============================== */

const SLOP = 8; // px before a horizontal drag counts as a swipe
const HOLD_JITTER_PX = 6; // movement tolerated while holding still with pointer
const WHEEL_HOLD_JITTER = 18; // movement tolerated while holding 2 fingers still on a trackpad
const CIRCLE = 48; // back button diameter
const HIDDEN_X = -CIRCLE - 8; // fully off the left edge
const REST_X = 24; // resting distance from the left edge
const MAX_OVERSHOOT = 39; // hard asymptotic cap past REST_X (56px max)
const ROW_H = 40;
const PAD = 6;
const FOOTER_H = 28;
const WHEEL_STEP = 30; // accumulated trackpad scroll (px) per row
const WHEEL_NOTCH = 50; // single events this large = one mouse-wheel notch
const WHEEL_MIN_MS = 70; // throttle for notch-sized events (fast flicks / momentum)

const SPRING = { type: "spring", stiffness: 520, damping: 40, mass: 0.9 } as const;
const BLUR_IN = { opacity: 1, filter: "blur(0px)" };
const BLUR_OUT = { opacity: 0, filter: "blur(8px)" };

type Phase =
  | "idle"
  | "swiping" // pointer down, button follows the drag
  | "hiding" // released without opening the menu; button springs out
  | "menu" // hold completed, pointer still down (finger-driven selection)
  | "picking"; // pointer released, menu pinned open (keyboard / wheel / mouse)

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Drag distance -> button x. Moves at 0.55x drag and asymptotically caps near REST_X. */
const buttonX = (dx: number) => {
  const raw = HIDDEN_X + dx * 0.55;
  if (raw <= REST_X) return raw;
  return REST_X + MAX_OVERSHOOT * (1 - Math.exp(-(raw - REST_X) / 45));
};

/** Stable function identity that always calls the latest `fn`. */
function useStableCallback<A extends unknown[], R>(fn: (...a: A) => R) {
  const ref = useRef(fn);
  useLayoutEffect(() => {
    ref.current = fn;
  });
  return useCallback((...a: A) => ref.current(...a), []);
}

/* ============================== component ============================== */

export function SwipeBackHistory({
  entries,
  onNavigate,
  children,
  className,
  style,
  theme = "system",
  disabled = false,
  holdMs = 350,
  armDistance = 90,
  cancelDistance = 50,
  rowStep = 30,
  maxEntries = 8,
  menuWidth = 228,
  showHint = true,
  label = "History",
  haptics = true,
  renderEntry = defaultRenderEntry,
  onOpenChange,
  handleRef,
}: SwipeBackHistoryProps) {
  const uid = useId();
  const visible = entries.slice(-Math.max(1, maxEntries));
  const count = visible.length;

  const [phase, setPhaseState] = useState<Phase>("idle");
  const [armed, setArmed] = useState(false);
  const [anchorY, setAnchorY] = useState(0); // where the button/menu emerges (vertical centre)
  const [selected, setSelected] = useState(0); // highlighted row (index into `visible`)
  const [hovering, setHovering] = useState(false); // mouse is driving → menu frozen
  const [pinnedY, setPinnedY] = useState(0); // frozen menu y while hovering
  const [holding, setHolding] = useState(false); // hold timer running → progress ring
  const [holdKey, setHoldKey] = useState(0); // remounts the ring when the hold restarts

  const rootRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const phaseRef = useRef<Phase>("idle"); // sync mirror of `phase` for event handlers
  const countRef = useRef(count); // latest count for timer callbacks
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const wheelRef = useRef({ acc: 0, last: 0 });
  const wheelSwipe = useRef({
    active: false,
    dx: 0,
    holdDx: 0,
    peakStep: 0,
    lastStep: 0,
    startTime: 0,
    lastTime: 0,
    decayStreak: 0,
    isFlick: false,
    drainingInertia: false,
    endTimer: undefined as ReturnType<typeof setTimeout> | undefined,
    holdTimer: undefined as ReturnType<typeof setTimeout> | undefined,
    inertiaTimer: undefined as ReturnType<typeof setTimeout> | undefined,
  });
  const gesture = useRef({
    pointerId: -1,
    startX: 0,
    startY: 0,
    dx: 0,
    holdDx: 0, // dx where the current hold started
    menuY: 0, // clientY where the current hold started (row 0 of finger selection)
    menuDx: 0, // dx when the menu opened (for cancel)
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  });

  useLayoutEffect(() => {
    countRef.current = count;
  }, [count]);

  // Button x is a motion value: updated on every pointer move without re-rendering.
  const x = useMotionValue(HIDDEN_X);
  const opacity = useTransform(x, [HIDDEN_X, HIDDEN_X + 40], [0, 1]);

  /* ---------- small helpers ---------- */

  const setPhase = (p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  };

  const vibrate = (ms: number) => {
    if (haptics && typeof navigator !== "undefined") navigator.vibrate?.(ms);
  };

  const clearHold = () => {
    clearTimeout(gesture.current.timer);
    gesture.current.timer = undefined;
    clearTimeout(wheelSwipe.current.holdTimer);
    wheelSwipe.current.holdTimer = undefined;
  };

  const stopHold = () => {
    clearHold();
    setHolding(false);
  };

  useEffect(() => clearHold, []);

  const resetWheelSwipe = () => {
    const w = wheelSwipe.current;
    w.active = false;
    w.dx = 0;
    w.holdDx = 0;
    w.peakStep = 0;
    w.lastStep = 0;
    w.decayStreak = 0;
    w.isFlick = false;
    clearTimeout(w.endTimer);
    w.endTimer = undefined;
    clearTimeout(w.holdTimer);
    w.holdTimer = undefined;
  };

  const openFromWheelHold = useStableCallback(() => {
    stopHold();
    resetWheelSwipe();
    if (phaseRef.current !== "swiping" || countRef.current === 0) return;
    x.set(REST_X);
    setSelected(countRef.current - 1);
    setHovering(false);
    setPhase("picking");
    vibrate(8);
  });

  const finishWheelSwipe = useStableCallback(() => {
    const w = wheelSwipe.current;
    const finalDx = w.dx;
    const shouldNavigate = finalDx >= armDistance && w.isFlick;
    stopHold();
    resetWheelSwipe();

    if (phaseRef.current !== "swiping") return;
    if (shouldNavigate) {
      navigate(countRef.current - 1);
      w.drainingInertia = true;
      clearTimeout(w.inertiaTimer);
      w.inertiaTimer = setTimeout(() => {
        wheelSwipe.current.drainingInertia = false;
        wheelSwipe.current.inertiaTimer = undefined;
      }, 160);
    }
    hideButton();
  });

  const handleRootWheel = useStableCallback((e: WheelEvent) => {
    if (e.ctrlKey) return;
    const isHorizontal = Math.abs(e.deltaX) >= Math.abs(e.deltaY) * 0.75 && Math.abs(e.deltaX) > 0;
    if (!isHorizontal) return;

    // Always block browser native back/forward overscroll inside the gesture area.
    e.preventDefault();

    const w = wheelSwipe.current;
    if (w.drainingInertia) {
      clearTimeout(w.inertiaTimer);
      w.inertiaTimer = setTimeout(() => {
        wheelSwipe.current.drainingInertia = false;
        wheelSwipe.current.inertiaTimer = undefined;
      }, 150);
      return;
    }

    if (disabled || countRef.current === 0) return;
    if (phaseRef.current === "menu" || phaseRef.current === "picking") return;

    const unit = e.deltaMode === 1 ? 16 : 1;
    // Two fingers moving right on a trackpad scroll left (deltaX < 0).
    const stepX = -e.deltaX * unit;
    const now = e.timeStamp || performance.now();

    if (!w.active) {
      if (stepX <= 0) return;
      if (phaseRef.current === "hiding") {
        x.stop();
        setPhase("idle");
      }
      if (phaseRef.current !== "idle") return;
      w.active = true;
      w.dx = 0;
      w.holdDx = 0;
      w.peakStep = 0;
      w.lastStep = 0;
      w.startTime = now;
      w.lastTime = now;
      w.decayStreak = 0;
      w.isFlick = false;
      setAnchorY((rootRef.current?.clientHeight ?? 0) / 2);
    }

    const dt = now - w.lastTime;
    const elapsed = now - w.startTime;
    w.lastTime = now;

    // Decaying inertia tail or abrupt high-velocity cutoff indicates released swipe.
    if (stepX > 0 && stepX <= w.lastStep && stepX <= 6 && w.peakStep >= 24 && dt < 45) {
      w.decayStreak += 1;
    } else if (stepX > 6) {
      w.decayStreak = 0;
    }
    if (stepX > w.peakStep) w.peakStep = stepX;
    w.lastStep = stepX;

    // Cap accumulated wheel travel past armDistance so overshoot reaches the cushion cleanly.
    w.dx = clamp(w.dx + stepX * 1.15, 0, armDistance + 120);

    if (phaseRef.current === "idle" && w.dx >= SLOP) {
      setPhase("swiping");
    }

    if (phaseRef.current === "swiping") {
      x.set(buttonX(w.dx));
      const isArmed = w.dx >= armDistance;
      setArmed(isArmed);

      const flickedAtCutoff =
        w.lastStep >= 10 ||
        w.decayStreak >= 5 ||
        (elapsed < 170 && w.peakStep >= 24);
      w.isFlick = isArmed && flickedAtCutoff;

      if (!isArmed) {
        if (w.holdTimer) stopHold();
      } else if (!w.holdTimer || Math.abs(w.dx - w.holdDx) > WHEEL_HOLD_JITTER) {
        clearTimeout(w.holdTimer);
        w.holdDx = w.dx;
        w.holdTimer = setTimeout(openFromWheelHold, holdMs);
        setHolding(true);
        setHoldKey((k) => k + 1);
      }

      clearTimeout(w.endTimer);
      // Unarmed swipes or fast/abrupt flicks resolve on release silence; smooth stops let hold open the menu.
      if (!isArmed || w.isFlick) {
        w.endTimer = setTimeout(finishWheelSwipe, 120);
      } else {
        w.endTimer = undefined;
      }
    }
  });

  // Attach drag + two-finger swipe detection inside the browser screen card.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const w = wheelSwipe.current;

    const handlePointerDown = (e: PointerEvent) => onPointerDown(e, el);
    const handlePointerMove = (e: PointerEvent) => onPointerMove(e, el);
    const handlePointerEnd = (e: PointerEvent) => onPointerEnd(e);

    el.addEventListener("wheel", handleRootWheel, { passive: false });
    el.addEventListener("pointerdown", handlePointerDown);
    el.addEventListener("pointermove", handlePointerMove);
    el.addEventListener("pointerup", handlePointerEnd);
    el.addEventListener("pointercancel", handlePointerEnd);
    return () => {
      el.removeEventListener("wheel", handleRootWheel);
      el.removeEventListener("pointerdown", handlePointerDown);
      el.removeEventListener("pointermove", handlePointerMove);
      el.removeEventListener("pointerup", handlePointerEnd);
      el.removeEventListener("pointercancel", handlePointerEnd);
      clearTimeout(w.endTimer);
      clearTimeout(w.inertiaTimer);
    };
  }, []);

  /* ---------- navigation & open/close ---------- */

  const navigate = (row: number) => {
    const entry = visible[row];
    if (entry) onNavigate(visible.length - row, entry);
  };

  const hideButton = () => {
    setPhase("hiding");
    setArmed(false);
    animate(x, HIDDEN_X, { type: "spring", stiffness: 400, damping: 36 }).then(() => {
      if (phaseRef.current === "hiding") setPhase("idle");
    });
  };

  const closeMenu = () => {
    if (phaseRef.current === "idle") return;
    stopHold();
    setArmed(false);
    setHovering(false);
    setPhase("idle"); // overlay blurs out via AnimatePresence exit

    const el = restoreFocusRef.current;
    restoreFocusRef.current = null;
    if (el && el !== document.body && el.isConnected) el.focus({ preventScroll: true });
  };

  const pick = (row: number) => {
    navigate(row);
    closeMenu();
  };

  // Fired by the hold timer. Reads countRef so it never sees stale props.
  const openFromHold = () => {
    stopHold();
    gesture.current.menuDx = gesture.current.dx;
    setSelected(countRef.current - 1); // most recent page = bottom row
    setPhase("menu");
    vibrate(8);
  };

  const openPinned = () => {
    if (disabled || countRef.current === 0) return;
    stopHold();
    setAnchorY((rootRef.current?.clientHeight ?? 0) / 2);
    x.set(REST_X);
    setSelected(countRef.current - 1);
    setHovering(false);
    setPhase("picking");
  };

  useImperativeHandle(handleRef, () => ({ open: openPinned, close: closeMenu }));

  const menuOpen = phase === "menu" || phase === "picking";
  const pinned = phase === "picking";

  const notifyOpen = useStableCallback((open: boolean) => onOpenChange?.(open));
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current === menuOpen) return;
    wasOpen.current = menuOpen;
    notifyOpen(menuOpen);
  }, [menuOpen]);

  /* ---------- pinned menu: keyboard, wheel, outside click, focus ---------- */

  // Keyboard and scroll "step" the highlight and make the menu slide
  // (un-freezing it if the mouse had pinned it). Last input wins.
  const step = (dir: number) => {
    setHovering(false);
    setSelected((s) => clamp(s + dir, 0, countRef.current - 1));
  };

  const onKey = useStableCallback((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === "ArrowUp" || key === "w") {
      e.preventDefault();
      step(-1);
    } else if (key === "ArrowDown" || key === "s") {
      e.preventDefault();
      step(1);
    } else if (key === "Home") {
      e.preventDefault();
      step(-Infinity);
    } else if (key === "End") {
      e.preventDefault();
      step(Infinity);
    } else if (key === "Enter" || key === " ") {
      e.preventDefault();
      pick(clamp(selected, 0, count - 1));
    } else if (key === "Escape" || key === "Tab") {
      if (key === "Escape") e.preventDefault();
      closeMenu();
    }
  });

  // Mouse wheel (discrete notches) and two-finger trackpad scroll (many small deltas).
  const onWheel = useStableCallback((e: WheelEvent) => {
    if (e.ctrlKey) return; // let Ctrl+wheel zoom the page
    e.preventDefault(); // don't scroll the page behind the open menu
    const dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
    if (dy === 0) return;
    const w = wheelRef.current;
    if (Math.abs(dy) >= WHEEL_NOTCH) {
      w.acc = 0;
      if (e.timeStamp - w.last < WHEEL_MIN_MS) return;
      w.last = e.timeStamp;
      step(Math.sign(dy));
      return;
    }
    if (Math.sign(dy) !== Math.sign(w.acc)) w.acc = 0; // direction change resets
    w.acc += dy;
    if (Math.abs(w.acc) >= WHEEL_STEP) {
      step(Math.sign(w.acc));
      w.acc = 0;
    }
  });

  // Any press outside the menu (anywhere on the page) closes it.
  const onDocPointerDown = useStableCallback((e: PointerEvent) => {
    if (overlayRef.current?.contains(e.target as Node)) return;
    closeMenu();
  });

  useEffect(() => {
    if (phase !== "picking") return;
    wheelRef.current = { acc: 0, last: 0 };
    const active = document.activeElement;
    restoreFocusRef.current = active instanceof HTMLElement ? active : null;
    menuRef.current?.focus({ preventScroll: true });

    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("pointerdown", onDocPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onWheel);
      document.removeEventListener("pointerdown", onDocPointerDown, true);
    };
  }, [phase]);

  /* ---------- gesture ---------- */

  const onPointerDown = useStableCallback((e: PointerEvent, captureEl: HTMLElement) => {
    const target = e.target as Element | null;
    if (target?.closest('a, button, input, select, textarea, [role="option"]')) return;
    if (phaseRef.current === "hiding") {
      x.stop(); // allow a new swipe while the button is still springing away
      setPhase("idle");
    }
    if (phaseRef.current !== "idle" || disabled || count === 0 || e.button !== 0) return;
    const g = gesture.current;
    g.pointerId = e.pointerId;
    g.startX = e.clientX;
    g.startY = e.clientY;
    g.dx = 0;
    // Pull from anywhere; the button always emerges at the vertical centre of the card.
    setAnchorY((rootRef.current?.clientHeight ?? captureEl.clientHeight) / 2);
  });

  const onPointerMove = useStableCallback((e: PointerEvent, captureEl: HTMLElement) => {
    const g = gesture.current;
    if (g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (phaseRef.current === "idle") {
      if (Math.abs(dy) > SLOP && Math.abs(dy) > Math.abs(dx) * 1.25) {
        g.pointerId = -1; // vertical scroll, not ours
        return;
      }
      if (dx < SLOP || dx < Math.abs(dy) * 0.75) return;
      // Capture only after the slop so ordinary clicks on children still work.
      captureEl.setPointerCapture(e.pointerId);
      setPhase("swiping");
    }
    g.dx = dx;

    if (phaseRef.current === "swiping") {
      x.set(buttonX(dx));
      const isArmed = dx >= armDistance;
      setArmed(isArmed);
      if (!isArmed) {
        if (g.timer) stopHold();
      } else if (!g.timer || Math.abs(dx - g.holdDx) > HOLD_JITTER_PX) {
        // (Re)start the hold: "hold" means staying still, not just staying pressed.
        clearHold();
        g.holdDx = dx;
        g.menuY = e.clientY;
        g.timer = setTimeout(openFromHold, holdMs);
        setHolding(true);
        setHoldKey((k) => k + 1);
      }
    } else if (phaseRef.current === "menu") {
      if (dx < g.menuDx - cancelDistance) {
        setPhase("swiping"); // dragged back left: collapse into the button
        x.set(buttonX(dx));
        setArmed(dx >= armDistance);
        return;
      }
      // Up = older, down = more recent, relative to where the hold started.
      const rows = Math.round((e.clientY - g.menuY) / rowStep);
      const next = clamp(count - 1 + rows, 0, count - 1);
      if (next !== selected) vibrate(4);
      setSelected(next);
    }
  });

  const onPointerEnd = useStableCallback((e: PointerEvent) => {
    const g = gesture.current;
    if (g.pointerId !== e.pointerId) return;
    g.pointerId = -1;
    stopHold();
    const released = e.type === "pointerup";

    if (phaseRef.current === "swiping") {
      if (released && g.dx >= armDistance) navigate(count - 1);
      hideButton();
    } else if (phaseRef.current === "menu") {
      if (released) setPhase("picking"); // stays open for keyboard / wheel / mouse
      else closeMenu();
    }
  });

  /* ---------- layout ---------- */

  const sel = clamp(selected, 0, Math.max(0, count - 1));
  const menuH = PAD * 2 + count * ROW_H + (pinned && showHint ? FOOTER_H : 0);
  // Slide mode: the highlighted row's centre sits at anchorY (picker-style).
  const slideY = anchorY - (PAD + sel * ROW_H + ROW_H / 2);
  // Freeze mode: while the mouse drives a pinned menu, it stays put.
  const morphY = !menuOpen ? anchorY - CIRCLE / 2 : pinned && hovering ? pinnedY : slideY;

  return (
    <div
      ref={rootRef}
      className={className ? `shb-root ${className}` : "shb-root"}
      style={style}
      data-theme={theme === "system" ? undefined : theme}
      data-active-swipe={phase === "swiping" || phase === "menu" ? "true" : undefined}
      onDragStart={(e) => e.preventDefault()}
    >
      <style href="swipe-back-history" precedence="default">
        {CSS}
      </style>

      {children}

      <MotionConfig reducedMotion="user">
        <AnimatePresence
          onExitComplete={() => {
            if (phaseRef.current === "idle") x.set(HIDDEN_X);
          }}
        >
          {phase !== "idle" && (
            <motion.div
              key="overlay"
              ref={overlayRef}
              className="shb-overlay"
              data-interactive={pinned}
              style={{ x }}
              exit={{
                opacity: 0,
                scale: 0.92,
                filter: "blur(6px)",
                transition: { duration: 0.1, ease: "easeIn" },
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerMove={(e) => {
                // Real mouse movement over a pinned menu freezes it (normal-menu mode).
                if (!pinned || hovering || e.pointerType === "touch") return;
                setPinnedY(slideY);
                setHovering(true);
              }}
              onPointerLeave={() => setHovering(false)}
            >
              <motion.div
                className="shb-surface"
                style={{ opacity }}
                initial={false}
                animate={{
                  width: menuOpen ? menuWidth : CIRCLE,
                  height: menuOpen ? menuH : CIRCLE,
                  y: morphY,
                  borderRadius: menuOpen ? 16 : CIRCLE / 2,
                }}
                transition={SPRING}
              >
                <AnimatePresence initial={false} mode="popLayout">
                  {menuOpen ? (
                    <motion.div
                      key="menu"
                      ref={menuRef}
                      className="shb-menu"
                      role="listbox"
                      aria-label={label}
                      aria-activedescendant={`${uid}-row-${sel}`}
                      tabIndex={-1}
                      style={{ width: menuWidth, padding: PAD }}
                      initial={BLUR_OUT}
                      animate={BLUR_IN}
                      exit={BLUR_OUT}
                      transition={{ duration: 0.2 }}
                    >
                      <motion.div
                        className="shb-highlight"
                        style={{ top: PAD, height: ROW_H }}
                        initial={false}
                        animate={{ y: sel * ROW_H }}
                        transition={SPRING}
                      />
                      {visible.map((entry, i) => (
                        <div
                          key={`${i}-${entry.id}`}
                          id={`${uid}-row-${i}`}
                          role="option"
                          aria-selected={i === sel}
                          className="shb-row"
                          data-interactive={pinned}
                          style={{ height: ROW_H }}
                          // Movement only: the menu sliding under a still cursor won't change selection.
                          onPointerMove={pinned ? () => setSelected(i) : undefined}
                          onClick={pinned ? () => pick(i) : undefined}
                        >
                          {renderEntry(entry, { active: i === sel })}
                        </div>
                      ))}
                      <AnimatePresence>
                        {pinned && showHint && (
                          <motion.div
                            key="hint"
                            className="shb-hint"
                            style={{ height: FOOTER_H }}
                            aria-hidden
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                          >
                            <kbd className="shb-kbd">↑↓</kbd> choose <kbd className="shb-kbd">↵</kbd>{" "}
                            open <kbd className="shb-kbd">esc</kbd>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="button"
                      className="shb-button"
                      style={{ width: CIRCLE, height: CIRCLE }}
                      aria-hidden
                      initial={BLUR_OUT}
                      animate={BLUR_IN}
                      exit={BLUR_OUT}
                      transition={{ duration: 0.2 }}
                    >
                      {/* Hold-progress ring: only while holding still; completes as the menu opens. */}
                      <svg viewBox="0 0 48 48" className="shb-ring">
                        <AnimatePresence>
                          {holding && (
                            <motion.circle
                              key={holdKey}
                              cx="24"
                              cy="24"
                              r="22.25"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              initial={{ pathLength: 0, opacity: 1 }}
                              animate={{ pathLength: 1 }}
                              exit={{ opacity: 0, transition: { duration: 0.12 } }}
                              transition={{ duration: holdMs / 1000, ease: "linear" }}
                            />
                          )}
                        </AnimatePresence>
                      </svg>
                      <motion.svg
                        viewBox="0 0 24 24"
                        className="shb-chevron"
                        data-armed={armed}
                        animate={{ scale: armed ? 1.08 : 1 }}
                        transition={{ duration: 0.15 }}
                      >
                        <path
                          d="M15 5l-7 7 7 7"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </motion.svg>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </MotionConfig>
    </div>
  );
}

export default SwipeBackHistory;

function defaultRenderEntry(entry: HistoryEntry) {
  return (
    <>
      {entry.icon != null && <span className="shb-row-icon">{entry.icon}</span>}
      <span className="shb-row-title">{entry.title}</span>
    </>
  );
}

/* =============================== THEMING ===============================
 * Override any of these on `.shb-root` (or via the `style` / `className` props):
 *   --shb-surface      menu / button background
 *   --shb-shadow       menu / button shadow
 *   --shb-text         row text
 *   --shb-text-active  highlighted row text
 *   --shb-highlight    highlight pill
 *   --shb-muted        hint text
 *   --shb-kbd          hint key background
 *   --shb-icon         chevron (not armed)
 *   --shb-icon-armed   chevron (armed)
 *   --shb-ring         hold-progress ring
 * ======================================================================= */

const LIGHT = `
  --shb-surface: #f5f5f3;
  --shb-shadow: 0 0 0 1px rgba(0,0,0,.06), 0 6px 20px rgba(0,0,0,.10);
  --shb-text: #52525b;
  --shb-text-active: #111111;
  --shb-highlight: rgba(0,0,0,.07);
  --shb-muted: #71717a;
  --shb-kbd: rgba(0,0,0,.06);
  --shb-icon: #71717a;
  --shb-icon-armed: #111111;
  --shb-ring: rgba(17,17,17,.45);
`;

const DARK = `
  --shb-surface: #1c1c1a;
  --shb-shadow: 0 0 0 1px rgba(255,255,255,.08), 0 10px 26px rgba(0,0,0,.55);
  --shb-text: #c8c8c3;
  --shb-text-active: #ededea;
  --shb-highlight: rgba(255,255,255,.1);
  --shb-muted: #8a8a85;
  --shb-kbd: rgba(255,255,255,.1);
  --shb-icon: #8a8a85;
  --shb-icon-armed: #ededea;
  --shb-ring: rgba(237,237,234,.5);
`;

// Root rules use :where() (zero specificity) so any consumer rule — a class,
// Tailwind utility or inline style — overrides them regardless of stylesheet order.
const CSS = `
:where(.shb-root){${LIGHT}position:relative;overflow:hidden;overscroll-behavior:none;touch-action:pan-y;user-select:none;-webkit-user-select:none}
:where(.shb-root[data-active-swipe=true]){touch-action:none}
@media (prefers-color-scheme:dark){:where(.shb-root){${DARK}}}
:where(.dark .shb-root){${DARK}}
:where(.shb-root[data-theme=light]){${LIGHT}}
:where(.shb-root[data-theme=dark]){${DARK}}
.shb-overlay{position:absolute;top:0;left:0;z-index:20;transform-origin:left center;cursor:default}
.shb-overlay[data-interactive=false]{pointer-events:none}
.shb-surface{overflow:hidden;background:var(--shb-surface);box-shadow:var(--shb-shadow)}
.shb-button{position:relative;display:grid;place-items:center}
.shb-ring{position:absolute;inset:0;transform:rotate(-90deg);color:var(--shb-ring)}
.shb-chevron{width:20px;height:20px;color:var(--shb-icon);transition:color .15s}
.shb-chevron[data-armed=true]{color:var(--shb-icon-armed)}
.shb-menu{position:relative;outline:none}
.shb-highlight{position:absolute;left:${PAD}px;right:${PAD}px;border-radius:10px;background:var(--shb-highlight)}
.shb-row{position:relative;display:flex;align-items:center;gap:10px;padding:0 10px;font-size:13px;color:var(--shb-text);transition:color .15s}
.shb-row[data-interactive=true]{cursor:pointer}
.shb-row[aria-selected=true]{color:var(--shb-text-active)}
.shb-row-icon{flex-shrink:0;display:grid;place-items:center;width:18px;height:18px}
.shb-row-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.shb-hint{display:flex;align-items:center;justify-content:center;gap:6px;font-size:11px;color:var(--shb-muted)}
.shb-kbd{border-radius:4px;background:var(--shb-kbd);padding:1px 4px;font:inherit;font-size:10px}
`;
