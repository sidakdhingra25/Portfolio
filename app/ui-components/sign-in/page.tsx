import type { Metadata } from 'next'
import { SignInMorph } from './SignInMorph'
import styles from './SignInMorph.module.css'

export const metadata: Metadata = {
  title: 'Sign-in Sheet Morph — Sidak Dhingra',
  description:
    'A sign-in sheet that resizes smoothly between an email step, a one-time code step with dropping digits, and a success state.',
}

export default function SignInWidgetPage() {
  return (
    <main className={styles.stage}>
      <SignInMorph />
    </main>
  )
}
