import type { Metadata } from 'next'
import TabHistorySwipe from './TabHistorySwipe'

export const metadata: Metadata = {
  title: 'Tab History Swipe — Sidak Dhingra',
  description:
    'Swipe right to navigate back, or swipe and hold to scrub through multi-step browser tab history with rubber-band physics.',
  openGraph: {
    title: 'Tab History Swipe — Sidak Dhingra',
    description:
      'Swipe right to navigate back, or swipe and hold to scrub through multi-step browser tab history with rubber-band physics.',
    images: [
      {
        url: '/ui-components/tab-history-swipe/opengraph-image',
        width: 1200,
        height: 630,
        alt: 'Tab History Swipe — Interactive Gesture Navigation',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Tab History Swipe — Sidak Dhingra',
    description:
      'Swipe right to navigate back, or swipe and hold to scrub through browser tab history.',
    images: ['/ui-components/tab-history-swipe/opengraph-image'],
  },
}

export default function TabHistorySwipePage() {
  return (
    <main>
      <TabHistorySwipe />
    </main>
  )
}
