import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'UI Components — Sidak Dhingra',
  description: 'Interactive UI widgets crafted by Sidak Dhingra.',
}

const widgets = [
  {
    slug: 'sign-in',
    name: 'Sign-in Sheet Morph',
    description:
      'A sign-in sheet that resizes smoothly between an email step, a one-time code step with dropping digits, and a success state.',
  },
  {
    slug: 'crumpled-paper',
    name: 'Discard Sketch',
    description:
      'A tactile sketchpad where your live drawing crumples into a 3D paper ball on discard and uncrumples back with crease memory.',
  },
  {
    slug: 'tab-history-swipe',
    name: 'Tab History Swipe',
    description:
      'Swipe right to navigate back, or swipe and hold to scrub through multi-step tab history.',
  },
]

export default function UiComponentsPage() {
  return (
    <main className="portfolio-shell">
      <div className="portfolio-frame">
        <div className="mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[13px] text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
          >
            Back to home
          </Link>
        </div>

        <h1 className="name text-xl mb-1">UI Components</h1>
        <p className="text-[12.5px] text-[var(--muted)] mb-8">
          Interactive UI widgets and micro-interactions.
        </p>

        <div className="project-list">
          {widgets.map((widget) => (
            <Link
              key={widget.slug}
              href={`/ui-components/${widget.slug}`}
              className="project-card-list"
              style={{ textDecoration: 'none' }}
            >
              <div className="project-meta-list">
                <strong className="project-title-list">{widget.name}</strong>
                <span className="project-desc-list">{widget.description}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </main>
  )
}
