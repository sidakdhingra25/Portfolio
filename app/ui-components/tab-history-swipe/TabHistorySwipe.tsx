'use client'

/**
 * Portfolio showcase for <SwipeBackHistory>: a minimal browser frame styled
 * with the site's light/dark tokens, live navigable mock tabs, and top-bar
 * links matching the rest of /ui-components.
 */

import { AnimatePresence, motion } from 'framer-motion'
import { Moon, RotateCcw, Sun } from 'lucide-react'
import Link from 'next/link'
import { useTheme } from 'next-themes'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { INITIAL_STACK, PAGES, type Page } from './pages'
import {
  SwipeBackHistory,
  type HistoryEntry,
  type SwipeBackHistoryHandle,
} from './SwipeBackHistory'

const LONG_PRESS_MS = 450
const accent = (p: Page) => `linear-gradient(135deg, ${p.accent[0]}, ${p.accent[1]})`

export default function TabHistorySwipe() {
  const stack = INITIAL_STACK
  const [index, setIndex] = useState(INITIAL_STACK.length - 1)
  const [direction, setDirection] = useState<1 | -1>(-1)
  const [mounted, setMounted] = useState(false)
  const historyRef = useRef<SwipeBackHistoryHandle>(null)
  const { resolvedTheme, setTheme } = useTheme()

  useEffect(() => {
    setMounted(true)

    const html = document.documentElement
    const body = document.body
    const prevHtmlOverscroll = html.style.overscrollBehaviorX
    const prevBodyOverscroll = body.style.overscrollBehaviorX
    html.style.overscrollBehaviorX = 'none'
    body.style.overscrollBehaviorX = 'none'

    return () => {
      html.style.overscrollBehaviorX = prevHtmlOverscroll
      body.style.overscrollBehaviorX = prevBodyOverscroll
    }
  }, [])

  const goTo = (target: number) => {
    if (target === index || target < 0 || target >= stack.length) return
    setDirection(target < index ? -1 : 1)
    setIndex(target)
  }

  const resetDemo = () => {
    setDirection(-1)
    setIndex(INITIAL_STACK.length - 1)
  }

  // Pages behind the current one, oldest -> newest.
  const entries: HistoryEntry[] = stack.slice(0, index).map((id, i) => ({
    id: `${i}:${id}`,
    title: `${PAGES[id].title} · ${PAGES[id].kicker}`,
    icon: <Favicon page={PAGES[id]} />,
  }))

  const current = PAGES[stack[index]]
  const isModified = index !== INITIAL_STACK.length - 1

  const swipeTheme = mounted
    ? resolvedTheme === 'dark'
      ? 'dark'
      : 'light'
    : 'system'

  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[var(--background)] px-4 py-20 text-[var(--foreground)] select-none">
      <header className="pointer-events-none fixed inset-x-4 top-[18px] z-20 flex items-center justify-between gap-3 sm:inset-x-[22px]">
        <Link
          href="/ui-components"
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)]/85 px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--muted)] no-underline backdrop-blur-md transition-colors hover:text-[var(--foreground)]"
        >
          &larr; UI Components
        </Link>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {isModified && (
            <button
              type="button"
              onClick={resetDemo}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--surface)]/85 px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--muted)] backdrop-blur-md transition-colors hover:text-[var(--foreground)]"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
          <a
            href="https://github.com/sidakdhingra25/Portfolio/tree/main/app/ui-components/tab-history-swipe"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View source on GitHub"
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)]/85 px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--muted)] no-underline backdrop-blur-md transition-colors hover:text-[var(--foreground)]"
          >
            <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.91c.58.11.79-.25.79-.55v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
            </svg>
            <span>Code</span>
          </a>
          <button
            type="button"
            aria-label="Toggle theme"
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            className="grid size-7 cursor-pointer place-items-center rounded-full bg-[var(--surface)]/85 text-[var(--muted)] backdrop-blur-md transition-colors hover:text-[var(--foreground)]"
          >
            {mounted && resolvedTheme === 'dark' ? (
              <Sun className="size-3.5" aria-hidden="true" />
            ) : (
              <Moon className="size-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      <div className="flex h-[min(560px,calc(100dvh-128px))] min-h-[460px] max-w-full rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-1.5 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.18)]">
        {/* Sidebar rail */}
        <div className="flex w-11 shrink-0 flex-col items-center justify-between py-3 text-[var(--muted)]">
          <div className="flex flex-col items-center gap-4">
            <svg viewBox="0 0 24 24" className="size-4 text-[var(--foreground)] opacity-75" aria-hidden="true">
              <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" fill="currentColor" />
            </svg>
            <div className="flex flex-col gap-0.5">
              <RailButton
                label="Back (long-press or right-click for history)"
                disabled={index === 0}
                onClick={() => goTo(index - 1)}
                onLongPress={() => historyRef.current?.open()}
              >
                <path d="M15 5l-7 7 7 7" />
              </RailButton>
              <RailButton
                label="Forward"
                disabled={index >= stack.length - 1}
                onClick={() => goTo(index + 1)}
              >
                <path d="M9 5l7 7-7 7" />
              </RailButton>
            </div>
          </div>

          <span className="font-mono text-[10px] tabular-nums text-[var(--muted)] opacity-75">
            {index + 1}/{stack.length}
          </span>
        </div>

        {/* Page panel = gesture surface */}
        <SwipeBackHistory
          handleRef={historyRef}
          theme={swipeTheme}
          entries={entries}
          onNavigate={(steps) => goTo(index - steps)}
          label="Tab history"
          className="w-[min(640px,calc(100vw-5.5rem))] cursor-default rounded-xl border border-[var(--line)] bg-[var(--panel)] shadow-[0_4px_20px_rgba(0,0,0,0.06)]"
        >
          <CurrentPage
            page={current}
            pageKey={`${index}:${current.id}`}
            direction={direction}
          />

          <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center text-[11.5px] text-[var(--muted)]">
            {index > 0 ? (
              <span>
                Drag right to go back <span className="mx-1 opacity-50">&middot;</span> hold for history
              </span>
            ) : (
              <button
                type="button"
                className="pointer-events-auto cursor-pointer rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 text-[var(--muted)] transition-colors hover:text-[var(--foreground)]"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={resetDemo}
              >
                No more history &middot; reset
              </button>
            )}
          </div>
        </SwipeBackHistory>
      </div>
    </div>
  )
}

function CurrentPage({
  page,
  pageKey,
  direction,
}: {
  page: Page
  pageKey: string
  direction: 1 | -1
}) {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center px-8">
      <AnimatePresence initial={false} mode="popLayout" custom={direction}>
        <motion.div
          key={pageKey}
          className="flex flex-col items-center text-center"
          custom={direction}
          variants={{
            enter: (d: number) => ({ opacity: 0, x: d * 24, filter: 'blur(4px)' }),
            center: { opacity: 1, x: 0, filter: 'blur(0px)' },
            exit: (d: number) => ({ opacity: 0, x: d * -24, filter: 'blur(4px)' }),
          }}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.25, ease: [0.25, 0.1, 0.25, 1] }}
        >
          <div className="flex items-center gap-2 text-[11.5px] text-[var(--muted)]">
            <span className="size-2 rounded-full" style={{ background: accent(page) }} />
            <span className="font-mono tracking-tight">{page.url}</span>
          </div>
          <h1 className="mt-2.5 text-2xl font-medium tracking-tight text-[var(--foreground)] sm:text-[26px]">
            {page.title}
          </h1>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

function Favicon({ page }: { page: Page }) {
  return (
    <span
      style={{ display: 'block', width: 18, height: 18, borderRadius: 5, background: accent(page) }}
    />
  )
}

function RailButton({
  label,
  disabled,
  onClick,
  onLongPress,
  children,
}: {
  label: string
  disabled: boolean
  onClick: () => void
  /** Long-press or right-click (like a browser back button). */
  onLongPress?: () => void
  children: ReactNode
}) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const longPressed = useRef(false)
  const cancel = () => clearTimeout(timer.current)

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onPointerDown={(e) => {
        if (!onLongPress || e.button !== 0) return
        longPressed.current = false
        timer.current = setTimeout(() => {
          longPressed.current = true
          onLongPress()
        }, LONG_PRESS_MS)
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onClick={() => {
        if (longPressed.current) {
          longPressed.current = false
          return
        }
        onClick()
      }}
      onContextMenu={
        onLongPress
          ? (e) => {
              e.preventDefault()
              onLongPress()
            }
          : undefined
      }
      className="grid size-7 cursor-pointer place-items-center rounded-md transition-colors hover:bg-[var(--background)] hover:text-[var(--foreground)] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
    >
      <svg
        viewBox="0 0 24 24"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </button>
  )
}
