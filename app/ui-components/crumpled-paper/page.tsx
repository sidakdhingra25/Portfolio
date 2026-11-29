import type { Metadata } from 'next'
import { CrumpledPaperStage } from './CrumpledPaperStage'

export const metadata: Metadata = {
  title: 'Discard Sketch — Sidak Dhingra',
  description:
    'Interactive whiteboard sketchpad that bakes your live drawing into a 3D sheet, crumples it with paper audio on discard, and restores it with crease memory.',
  openGraph: {
    title: 'Discard Sketch — Sidak Dhingra',
    description:
      'Interactive whiteboard sketchpad that bakes your live drawing into a 3D sheet, crumples it with paper audio on discard, and restores it with crease memory.',
    images: [
      {
        url: '/ui-components/crumpled-paper/opengraph-image',
        width: 1200,
        height: 630,
        alt: 'Discard Sketch — Interactive 3D Crumpled Paper Sketchpad',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Discard Sketch — Sidak Dhingra',
    description:
      'Interactive whiteboard sketchpad that crumples your live drawing into 3D paper on discard.',
    images: ['/ui-components/crumpled-paper/opengraph-image'],
  },
}

export default function CrumpledPaperPage() {
  return (
    <main>
      <CrumpledPaperStage />
    </main>
  )
}
