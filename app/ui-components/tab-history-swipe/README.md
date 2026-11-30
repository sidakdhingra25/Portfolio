# SwipeBackHistory

A gesture-driven "back" control for React: **swipe right to go back, or swipe and hold to open a history menu** and jump several pages back at once. The motion is modelled on the swipe-and-hold back gesture in the Dia browser, rebuilt from scratch with React and Framer Motion.

- **One file:** `SwipeBackHistory.tsx`. Copy it into your project.
- **No CSS framework needed.** Styles are injected once and themed with CSS variables.
- **Works with** mouse, touch, pen, keyboard, mouse wheel and two-finger trackpad scrolling.
- **Router-agnostic.** You give it the entries and it tells you how many steps back to go.

| File | What it is |
|---|---|
| `SwipeBackHistory.tsx` | **The reusable component**: gesture, back button, history menu, styles |
| `TabHistorySwipe.tsx` | Demo screen: sidebar rail + page panel that uses the component |
| `pages.ts` | Demo history data |
| `index.ts` | Registers the demo in this repo's widget gallery |

---

## Contents

1. [Quick start](#1-quick-start)
2. [Requirements](#2-requirements)
3. [API](#3-api)
4. [Integration recipes](#4-integration-recipes)
5. [Theming](#5-theming)
6. [Interaction spec](#6-interaction-spec)
7. [How it works](#7-how-it-works)
8. [Accessibility](#8-accessibility)
9. [Tuning reference](#9-tuning-reference)
10. [Limitations](#10-limitations)
11. [The demo](#11-the-demo)
12. [Design history](#12-design-history)

---

## 1. Quick start

```tsx
import { SwipeBackHistory } from "./SwipeBackHistory";

export function Page() {
  const entries = [
    { id: "home", title: "Home" },
    { id: "docs", title: "Docs" },
    { id: "pricing", title: "Pricing" }, // most recent page behind the current one
  ];

  return (
    <SwipeBackHistory
      entries={entries}
      onNavigate={(steps) => window.history.go(-steps)}
      style={{ height: 480 }}
    >
      <main>…your page…</main>
    </SwipeBackHistory>
  );
}
```

The component renders a `<div>` that **is** the gesture surface: your `children` go inside it, and the back button and menu float over them on the left edge. Give it a size with `className` or `style`.

---

## 2. Requirements

| Dependency | Version | Why |
|---|---|---|
| `react` / `react-dom` | **≥ 19.2** | `useEffectEvent` (stable since 19.2) and hoisted `<style precedence>` (19.0) |
| `framer-motion` | ≥ 11 | Animations. With the newer `motion` package, change the import to `motion/react`. |

It's a client component (`"use client"`), so it works in Next.js App Router, Vite, Remix and similar setups. No Tailwind or other CSS setup is required.

> **React 18 or 19.0/19.1?** Replace `useEffectEvent` with a ref holding the latest callback, and render the `CSS` string into a stylesheet yourself instead of the hoisted `<style href precedence>` tag.

---

## 3. API

### Props

| Prop | Type | Default | Description |
|---|---|---|---|
| `entries` | `HistoryEntry[]` | **required** | Pages **behind** the current one, oldest first, most recent last |
| `onNavigate` | `(steps, entry) => void` | **required** | Called with how many steps back to go (`1` = previous page) and the chosen entry |
| `children` | `ReactNode` | | Content of the gesture surface |
| `className` / `style` | | | Applied to the root `<div>` (size it here) |
| `theme` | `"system" \| "light" \| "dark"` | `"system"` | `system` follows `prefers-color-scheme` |
| `disabled` | `boolean` | `false` | Turns the gesture off |
| `holdMs` | `number` | `350` | Hold-still time before the menu opens (also the ring duration) |
| `armDistance` | `number` | `90` | Swipe distance (px) that arms the button |
| `cancelDistance` | `number` | `50` | Leftward drag (px) that collapses the menu while holding |
| `rowStep` | `number` | `30` | Vertical finger travel (px) per row while holding |
| `maxEntries` | `number` | `8` | Rows shown (the most recent N entries) |
| `menuWidth` | `number` | `228` | Menu width (px) |
| `showHint` | `boolean` | `true` | Keyboard-hint footer when the menu is pinned |
| `label` | `string` | `"History"` | Accessible name of the menu |
| `haptics` | `boolean` | `true` | Short vibrations on supported devices |
| `renderEntry` | `(entry, { active }) => ReactNode` | icon + title | Custom row content |
| `onOpenChange` | `(open) => void` | | Menu opened or closed |
| `handleRef` | `Ref<SwipeBackHistoryHandle>` | | Imperative `open()` / `close()` |

### Types

```ts
type HistoryEntry = {
  id: string;        // unique, stable key
  title: string;     // row text (truncated with an ellipsis)
  icon?: ReactNode;  // optional favicon, rendered in an 18×18 box
};

type SwipeBackHistoryHandle = {
  open: () => void;  // open the menu pinned (no gesture)
  close: () => void; // close without navigating
};
```

### The `steps` contract

The component never navigates by itself. It reports **steps back**, which maps directly onto every history API:

| Environment | `onNavigate` |
|---|---|
| Browser history | `(steps) => window.history.go(-steps)` |
| React Router | `const navigate = useNavigate()` → `(steps) => navigate(-steps)` |
| Next.js App Router | `(steps) => (steps === 1 ? router.back() : window.history.go(-steps))` |
| Your own stack | `(steps) => setIndex((i) => i - steps)` |
| Electron | `(steps) => wc.navigationHistory.goToOffset(-steps)` |

---

## 4. Integration recipes

### Open the menu from a back button (long-press / right-click)

Browsers open their history list from the back button. Use the handle:

```tsx
const historyRef = useRef<SwipeBackHistoryHandle>(null);

<button
  onClick={() => history.back()}
  onContextMenu={(e) => { e.preventDefault(); historyRef.current?.open(); }}
>
  Back
</button>

<SwipeBackHistory handleRef={historyRef} entries={entries} onNavigate={go}>
  …
</SwipeBackHistory>
```

The demo's rail button does this, plus a 450ms long-press. See `RailButton` in `TabHistorySwipe.tsx`.

### Where do entries come from?

Web pages **cannot read the browser's history list** (for privacy). Feed `entries` from something you control:

- **In a web app:** keep your own stack of visited routes, for example in a context that pushes on each navigation, and pass the entries behind the current route.
- **In a browser shell (Electron, Tauri, an extension's own UI):** use the host's navigation history API, which does expose titles, URLs and favicons.

### Custom rows

```tsx
<SwipeBackHistory
  entries={entries}
  onNavigate={go}
  renderEntry={(entry, { active }) => (
    <>
      <img src={faviconFor(entry.id)} width={16} height={16} alt="" />
      <span className="shb-row-title" style={{ fontWeight: active ? 600 : 400 }}>{entry.title}</span>
    </>
  )}
/>
```

Use the built-in `shb-row-title` class to keep the ellipsis truncation.

---

## 5. Theming

All colours are CSS variables on `.shb-root`. They have light and dark defaults, and `theme="light" | "dark"` forces one. Override any of them:

```css
.my-surface {
  --shb-surface: #ffffff;
  --shb-highlight: rgba(99, 102, 241, 0.12);
  --shb-text-active: #4338ca;
}
```

| Variable | Used for |
|---|---|
| `--shb-surface` | Button and menu background |
| `--shb-shadow` | Button and menu shadow |
| `--shb-text` / `--shb-text-active` | Row text / highlighted row text |
| `--shb-highlight` | Highlight pill |
| `--shb-muted` / `--shb-kbd` | Hint text / hint key background |
| `--shb-icon` / `--shb-icon-armed` | Chevron before / after arming |
| `--shb-ring` | Hold-progress ring |

The defaults are declared with `:where(.shb-root)`, which has **zero specificity**, so any rule of yours wins regardless of stylesheet order. That covers a class, a Tailwind utility or an inline `style={{ "--shb-surface": "#fff" }}`. The same goes for the root's layout defaults (`position: relative`, `overflow: hidden`): override them freely.

The menu inherits `font-family` from your page. All class names are prefixed `shb-` to avoid collisions.

---

## 6. Interaction spec

| Step | User does | What happens |
|---|---|---|
| 1 | Presses **anywhere** on the surface and drags **right** | A round back button (48px) slides in from the **left edge at the vertical centre**, fading in as it travels |
| 2 | Drags past `armDistance` (90px) | The button is **armed**: the chevron turns dark and scales to 1.08× |
| 3a | Releases while armed | `onNavigate(1, …)`, back one page. The button springs away. |
| 3b | Releases before arming | Nothing happens. The button springs away. |
| 4 | Holds still while armed | A thin **progress ring** draws around the chevron over `holdMs` |
| 5 | Ring completes | The button **morphs into the menu**. The most recent page (bottom row) is highlighted. |
| 6 | Moves up or down (still holding) | The highlight moves one row per `rowStep`. The menu slides so the highlighted row stays at the centre. |
| 7 | Drags back left by `cancelDistance` | The menu collapses back into the button. Releasing then cancels. |
| 8 | Releases | The menu **stays open** (pinned) and shows the keyboard hint |
| 9 | ↑/↓, W/S, Home/End, wheel, two-finger scroll, or mouse | Moves the highlight (see [§7.4](#74-menu-positioning-slide-vs-freeze)) |
| 10 | Enter / Space / clicks a row | `onNavigate(steps, entry)`. The menu blurs out. |
| 11 | Esc / Tab / presses anywhere outside the menu | Closes without navigating |

Vertical drags are ignored, so the page still scrolls normally on touch devices.

---

## 7. How it works

### 7.1 Phase state machine

```
              drag right > 8px
   ┌──────┐ ─────────────────────▶ ┌──────────┐
   │ idle │                        │ swiping  │◀──────────────┐
   └──────┘ ◀─── spring done ───── └──────────┘               │
      ▲            ┌────────┐        │      │                 │ drag left
      │            │ hiding │◀───────┘      │ armed + still   │ ≥ cancelDistance
      │            └────────┘ release       │ for holdMs      │
      │                                     ▼                 │
      │  Enter / click row /           ┌──────────┐ ──────────┘
      │  Esc / outside press           │   menu   │ (pointer down)
      │                                └──────────┘
      │         ┌──────────┐  release       │
      └──────── │ picking  │ ◀──────────────┘
                └──────────┘ (pointer up) ◀── handle.open()
```

`phase` lives in React state (for rendering) **and** in `phaseRef` (for handlers). Pointer events arrive faster than re-renders, so handlers always read the ref. A new swipe can start while the button is still `hiding`: the spring is stopped and the gesture begins immediately.

### 7.2 Gesture

- **Pointer Events** handle mouse, touch and pen with one code path.
- **Direction lock:** the gesture starts only once rightward movement exceeds 8px and dominates. Vertical-dominant movement abandons it. The root has `touch-action: pan-y`, so the browser keeps native vertical scrolling.
- **Pointer capture** is taken only *after* that 8px threshold, so clicks on links and buttons inside `children` keep working.
- **Button position** is a Framer Motion value (`x`) set on every move, which never re-renders React. It travels at 0.55× the finger, then rubber-bands at 0.15× past its rest position (24px from the edge). Its opacity is derived from `x`.
- **Hold detection:** while armed, a `holdMs` timer runs. Moving more than 6px restarts it, so "hold" means *stay still*. The timer callback reads the entry count from a ref, so it never acts on stale props.
- **Finger selection** (still holding): `round((clientY − holdStartY) / rowStep)` rows from the bottom, clamped.

### 7.3 The button ⇄ menu morph

The button and the menu are **one element** whose `width`, `height`, `y` and `borderRadius` spring between the circle (48×48, radius 24) and the panel (`menuWidth` × rows, radius 16). That's why it reads as the button *becoming* the menu.

- An **outer layer** carries the motion-value `x` and the exit animation (fade, scale 0.92, blur 6px). The **inner surface** carries the declarative size animation, so the two never fight.
- Inside, the chevron and the list swap with a **blur cross-fade** (`blur(8px)` ↔ `blur(0)`, 200ms). The list has a fixed width, so text never reflows while the container grows.
- The **highlight pill** is one element springing to `y = row × 40`, so it glides between rows instead of jumping.
- `SPRING = { stiffness: 520, damping: 40, mass: 0.9 }`: snappy and nearly critically damped.

### 7.4 Menu positioning: slide vs. freeze

**Whichever input the user used last** decides how the menu moves:

- **Slide** (finger, keyboard, wheel, trackpad): `y = anchorY − (PAD + row × 40 + 20)`. The highlighted row's centre stays at the anchor and the list moves under it, like a picker wheel.
- **Freeze** (the mouse moving over a pinned menu): the current position is stored and the menu stays put. Only the highlight follows the cursor, like a normal dropdown.

Any key or wheel step switches back to slide mode. Rows and the container react to `pointermove`, not `pointerenter`. Otherwise the menu sliding *under a still cursor* would fire enter events and change the selection by itself. Touch input never freezes the menu.

### 7.5 Wheel and trackpad

```
dy = deltaY, normalised to px (line × 40, page × 400)
|dy| ≥ 50  → mouse-wheel notch: one row, at most one per 70ms (absorbs flicks and momentum)
|dy| <  50 → trackpad: accumulate, one row per 30px, reset on direction change
```

While the menu is open, the listener is non-passive and calls `preventDefault()`, so the page behind doesn't scroll.

### 7.6 Pinned-menu listeners

Keyboard, wheel and outside-press listeners are attached to `window`/`document` **only while the menu is pinned**, and removed when it closes. Their handlers use `useEffectEvent`, so they always see the latest props and state without re-subscribing. The outside-press listener runs in the capture phase on `document`, so a press **anywhere on the page** closes the menu, not just inside the surface.

### 7.7 Hold-progress ring

An SVG circle (`r = 22.25`, stroke 1.5) inside the button, rotated to start at 12 o'clock. Its `pathLength` animates 0 → 1 linearly over exactly `holdMs`, the same value as the timer, so **it completes the instant the menu opens**. It shows only while a hold timer runs, and every restart remounts it from zero. During a continuous drag it effectively never appears.

### 7.8 Styles

The stylesheet is a string rendered as `<style href="swipe-back-history" precedence="default">`. React 19 hoists it into `<head>` and **dedupes it by `href`**, so many instances share one stylesheet, and it works with server rendering. Root defaults use `:where()`, so where the hoisted tag lands relative to your CSS doesn't matter (see [§5](#5-theming)).

---

## 8. Accessibility

- The menu is a `role="listbox"` with `aria-label`. Rows are `role="option"` with `aria-selected`, and `aria-activedescendant` tracks the highlight.
- When the menu pins, focus moves into it. On close, focus returns to the element that had it, such as the back button that opened it.
- Full keyboard control: ↑/↓ (or W/S), Home/End, Enter/Space, Esc, and Tab to close.
- `MotionConfig reducedMotion="user"` respects the OS reduced-motion setting.
- The floating button is decorative (`aria-hidden`). For keyboard and screen-reader users, provide a real back button that calls `handleRef.open()`, as the demo's rail does.

---

## 9. Tuning reference

Props (see [§3](#3-api)): `holdMs`, `armDistance`, `cancelDistance`, `rowStep`, `maxEntries`, `menuWidth`.

Internal constants at the top of the file:

| Constant | Default | Effect |
|---|---|---|
| `SLOP` | 8px | Movement before a drag counts as a swipe |
| `HOLD_JITTER_PX` | 6px | Movement tolerated during a hold |
| `CIRCLE` | 48px | Button diameter |
| `REST_X` | 24px | Button rest position from the edge (rubber band beyond) |
| `ROW_H` / `PAD` | 40px / 6px | Row height / menu padding |
| `FOOTER_H` | 28px | Hint footer height |
| `WHEEL_STEP` / `WHEEL_NOTCH` / `WHEEL_MIN_MS` | 30px / 50px / 70ms | Wheel and trackpad mapping |
| `SPRING` | 520 / 40 / 0.9 | Morph, highlight and positioning spring |

---

## 10. Limitations

- **Two-finger trackpad *swipe* to open:** browsers deliver horizontal two-finger swipes as `wheel` events, with no signal that the fingers are resting, so *holding* can't be detected. The gesture starts with a click-drag (mouse) or a finger (touch). Opening from a back button covers trackpad users. Two-finger scrolling **does** navigate an open menu.
- **Left-to-right only:** the button emerges from the left edge. RTL layouts would need the direction mirrored.
- **Browser edge-swipe conflicts:** on iOS Safari and some Android browsers, a swipe from the very edge of the screen triggers the browser's own back navigation before page code sees it. Keep the surface away from the screen edge, or start the drag further in.
- **Global keys while open:** while the menu is pinned, it handles ↑/↓/W/S/Enter/Space/Esc page-wide (it behaves like a modal popup).

---

## 11. The demo

`TabHistorySwipe.tsx` shows the component in a minimal browser-like frame:

- A **sidebar rail** with a ✦ and back/forward buttons. **Long-press (450ms) or right-click the back button** to open the history menu without the gesture.
- A **420px page panel** (the `SwipeBackHistory` root), showing the current page's address and title. Titles blur and slide in the direction of travel.
- History is a fixed stack in `pages.ts` (`home → notes → pasta → forecast → docs`). Going back keeps forward entries, like a browser. When no history is left, a **reset** button appears.

The demo uses Tailwind for its own frame. The component itself doesn't.

---

## 12. Design history

1. **First pass (before seeing the reference):** a zoomed-out carousel of page cards. Once frames were extracted from the reference video, it showed a different interaction, so it was rewritten.
2. **Matching the reference:** the page stays still, a round button slides in and *morphs* into a compact list, and the selection follows the finger picker-style.
3. **Pinned on release:** in the reference, releasing commits. Here, releasing keeps the menu open, which allows deliberate selection with keyboard, wheel or mouse.
4. **Slide vs. freeze:** picker-style sliding suits finger, keyboard and scroll input but is disorienting under a cursor, so the mouse freezes the menu ("last input wins").
5. **Fixed anchor:** pull from anywhere, but the button always appears at the vertical centre on the left edge.
6. **Hold ring:** makes the hold visible, and shows how long it takes, without adding noise to a normal swipe.
7. **Made reusable:** extracted into one framework-free file with a props API (`entries`, `onNavigate(steps)`), CSS-variable theming, an imperative `open()`, outside-press handling, focus management and reduced-motion support.
