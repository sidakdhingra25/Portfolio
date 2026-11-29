'use client'

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  KeyRound,
  LogIn,
  Mail,
  RotateCcw,
} from 'lucide-react'
import styles from './SignInMorph.module.css'

type Step = 0 | 1 | 2
type CellState = 'idle' | 'error' | 'success'

const CODE_LENGTH = 6
const STEPS = ['Email', 'Verify', 'Done'] as const

const HEIGHT_SPRING = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 29,
  mass: 0.85,
}

const STEP_EASE = [0.22, 1, 0.36, 1] as const

const stepVariants = {
  enter: ({ dir, reduced }: { dir: number; reduced: boolean }) =>
    reduced
      ? { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }
      : { opacity: 0, y: dir >= 0 ? 10 : -10, scale: 0.985, filter: 'blur(4px)' },
  center: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: 'blur(0px)',
    transition: {
      delay: 0.12,
      duration: 0.28,
      ease: STEP_EASE,
      opacity: { delay: 0.12, duration: 0.22, ease: 'easeOut' as const },
    },
  },
  exit: ({ dir, reduced }: { dir: number; reduced: boolean }) =>
    reduced
      ? { opacity: 0 }
      : {
          opacity: 0,
          y: dir >= 0 ? -8 : 8,
          scale: 0.985,
          filter: 'blur(3px)',
          transition: {
            duration: 0.12,
            ease: 'easeIn' as const,
          },
        },
}

export function SignInMorph() {
  const shouldReduceMotion = Boolean(useReducedMotion())
  const [step, setStep] = useState<Step>(0)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [email, setEmail] = useState('')
  const [submittedEmail, setSubmittedEmail] = useState('')
  const [emailError, setEmailError] = useState('')
  const [code, setCode] = useState('')
  const [otpError, setOtpError] = useState('')
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(false)
  const [otpFocused, setOtpFocused] = useState(false)
  const [isShaking, setIsShaking] = useState(false)
  const [cellStates, setCellStates] = useState<CellState[]>(() =>
    Array.from({ length: CODE_LENGTH }, () => 'idle')
  )
  const [sheetHeight, setSheetHeight] = useState<number | 'auto'>('auto')

  const activePanelRef = useRef<HTMLDivElement | null>(null)
  const emailInputRef = useRef<HTMLInputElement>(null)
  const otpInputRef = useRef<HTMLInputElement>(null)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])

  const trimmedEmail = email.trim()
  const isEmailValid =
    trimmedEmail.indexOf('@') > 0 && trimmedEmail.split('@')[1]?.length > 0

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id))
    timersRef.current = []
  }, [])

  const scheduleTimer = useCallback((fn: () => void, delay: number) => {
    const id = setTimeout(fn, delay)
    timersRef.current.push(id)
    return id
  }, [])

  useEffect(() => {
    return () => clearTimers()
  }, [clearTimers])

  const measurePanel = useCallback(() => {
    const el = activePanelRef.current
    if (!el) return
    const nextHeight = el.offsetHeight
    if (nextHeight > 0) {
      setSheetHeight(nextHeight)
    }
  }, [])

  useLayoutEffect(() => {
    measurePanel()
  }, [step, emailError, otpError, submittedEmail, measurePanel])

  useEffect(() => {
    const el = activePanelRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => measurePanel())
    observer.observe(el)
    return () => observer.disconnect()
  }, [step, measurePanel])

  const setActiveRef = useCallback(
    (node: HTMLDivElement | null) => {
      activePanelRef.current = node
      if (node) {
        const nextHeight = node.offsetHeight
        if (nextHeight > 0) {
          setSheetHeight(nextHeight)
        }
      }
    },
    []
  )

  const handleEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!isEmailValid) {
      setEmailError('Enter a valid email address.')
      emailInputRef.current?.focus()
      return
    }
    clearTimers()
    setEmailError('')
    setSubmittedEmail(trimmedEmail)
    setCode('')
    setOtpError('')
    setBusy(false)
    setChecking(false)
    setIsShaking(false)
    setCellStates(Array.from({ length: CODE_LENGTH }, () => 'idle'))
    setDirection(1)
    setStep(1)
    scheduleTimer(() => {
      otpInputRef.current?.focus()
    }, 320)
  }

  const handleOtpChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (busy) return
    const digits = e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH)
    setCode(digits)
    setOtpError('')

    if (digits.length === CODE_LENGTH) {
      setBusy(true)
      setChecking(true)
      scheduleTimer(() => {
        setChecking(false)
        if (digits === '000000') {
          setCellStates(Array.from({ length: CODE_LENGTH }, () => 'error'))
          setIsShaking(true)
          setOtpError("That code didn't work. Try again.")
          scheduleTimer(() => {
            setCellStates(Array.from({ length: CODE_LENGTH }, () => 'idle'))
            setIsShaking(false)
            setCode('')
            setBusy(false)
            otpInputRef.current?.focus()
          }, 700)
        } else {
          for (let i = 0; i < CODE_LENGTH; i++) {
            scheduleTimer(() => {
              setCellStates((prev) => {
                const next = [...prev]
                next[i] = 'success'
                return next
              })
            }, i * 60)
          }
          scheduleTimer(() => {
            setDirection(1)
            setStep(2)
          }, 620)
        }
      }, 250)
    }
  }

  const handleBackToEmail = () => {
    clearTimers()
    setBusy(false)
    setChecking(false)
    setIsShaking(false)
    setOtpError('')
    setCellStates(Array.from({ length: CODE_LENGTH }, () => 'idle'))
    setDirection(-1)
    setStep(0)
    scheduleTimer(() => {
      emailInputRef.current?.focus()
    }, 320)
  }

  const handleReset = () => {
    clearTimers()
    setBusy(false)
    setChecking(false)
    setEmail('')
    setSubmittedEmail('')
    setEmailError('')
    setCode('')
    setOtpError('')
    setIsShaking(false)
    setCellStates(Array.from({ length: CODE_LENGTH }, () => 'idle'))
    setDirection(-1)
    setStep(0)
    scheduleTimer(() => {
      emailInputRef.current?.focus()
    }, 120)
  }

  return (
    <>
      <div className={styles.rings} aria-hidden="true">
        <span className={`${styles.ring} ${styles.ring1}`} />
        <span className={`${styles.ring} ${styles.ring2}`} />
        <span className={`${styles.ring} ${styles.ring3}`} />
      </div>

      <div className={styles.wrapper}>
        <LayoutGroup>
          <nav className={styles.stepper} aria-label="Sign-in progress">
            {STEPS.map((label, idx) => {
              const isDone = idx < step || (step === 2 && idx === 2)
              const isActive = idx === step && !(step === 2 && idx === 2)
              const isPillTarget = idx === step
              const itemClass = [
                styles.stepperItem,
                isActive ? styles.stepperItemActive : '',
                isDone ? styles.stepperItemDone : '',
              ]
                .filter(Boolean)
                .join(' ')

              return (
                <Fragment key={label}>
                  <div className={itemClass} aria-current={isPillTarget ? 'step' : undefined}>
                    {isPillTarget && (
                      <motion.span
                        layoutId="sign-in-stepper-active-pill"
                        className={styles.stepperActivePill}
                        transition={
                          shouldReduceMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 420, damping: 34 }
                        }
                      />
                    )}
                    <span className={styles.stepperContent}>
                      <span className={styles.stepperNum}>
                        {isDone ? <Check size={11} strokeWidth={2.6} aria-hidden="true" /> : idx + 1}
                      </span>
                      <span>{label}</span>
                    </span>
                  </div>
                  {idx < STEPS.length - 1 && (
                    <ChevronRight
                      size={13}
                      strokeWidth={2}
                      className={styles.stepperChevron}
                      aria-hidden="true"
                    />
                  )}
                </Fragment>
              )
            })}
          </nav>
        </LayoutGroup>

        <motion.div
          className={styles.sheet}
          initial={false}
          animate={{ height: sheetHeight }}
          transition={shouldReduceMotion ? { duration: 0 } : HEIGHT_SPRING}
        >
          <AnimatePresence
            mode="popLayout"
            initial={false}
            custom={{ dir: direction, reduced: shouldReduceMotion }}
          >
            {step === 0 && (
              <motion.div
                key="step-email"
                ref={setActiveRef}
                custom={{ dir: direction, reduced: shouldReduceMotion }}
                variants={stepVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className={styles.step}
              >
                <form onSubmit={handleEmailSubmit} noValidate>
                  <div
                    className={`${styles.squircle} ${isEmailValid ? styles.squircleReady : ''}`}
                    aria-hidden="true"
                  >
                    <LogIn size={20} strokeWidth={1.85} />
                  </div>
                  <h1 className={styles.title}>Sign in with email</h1>
                  <p className={styles.sub}>Use your work email to receive a one-time code.</p>

                  <div className={styles.inputWrap}>
                    <Mail
                      size={15}
                      strokeWidth={1.8}
                      className={styles.inputIcon}
                      aria-hidden="true"
                    />
                    <input
                      ref={emailInputRef}
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder="name@company.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        if (emailError) setEmailError('')
                      }}
                      aria-label="Work email"
                      aria-invalid={Boolean(emailError)}
                      className={styles.input}
                    />
                    <span
                      className={`${styles.inputReadyDot} ${isEmailValid ? styles.inputReadyDotVisible : ''}`}
                      aria-hidden="true"
                    >
                      <Check size={11} strokeWidth={2.5} />
                    </span>
                  </div>

                  <div className={`${styles.error} ${styles.errorEmail}`} role="alert">
                    {emailError}
                  </div>
                  <button type="submit" className={styles.primaryBtn}>
                    <span>Continue</span>
                    <ArrowRight
                      size={15}
                      strokeWidth={2}
                      className={styles.primaryBtnArrow}
                      aria-hidden="true"
                    />
                  </button>
                </form>
              </motion.div>
            )}

            {step === 1 && (
              <motion.div
                key="step-otp"
                ref={setActiveRef}
                custom={{ dir: direction, reduced: shouldReduceMotion }}
                variants={stepVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className={styles.step}
              >
                <div className={`${styles.squircle} ${styles.squircleReady}`} aria-hidden="true">
                  <KeyRound size={20} strokeWidth={1.85} />
                </div>
                <h2 className={styles.title}>Check your email</h2>
                <p className={styles.sub}>
                  We sent a 6-digit code to{' '}
                  <span className={styles.subEmail}>{submittedEmail}</span>
                </p>
                <div
                  className={`${styles.cells} ${isShaking ? styles.shake : ''}`}
                  onClick={() => otpInputRef.current?.focus()}
                >
                  {Array.from({ length: CODE_LENGTH }).map((_, i) => {
                    const digit = code[i] ?? ''
                    const isActive = i === code.length && !busy && otpFocused
                    const cellState = cellStates[i]
                    const cellClasses = [
                      styles.cell,
                      digit ? styles.cellFilled : '',
                      isActive ? styles.cellActive : '',
                      checking ? styles.cellChecking : '',
                      cellState === 'error' ? styles.cellError : '',
                      cellState === 'success' ? styles.cellSuccess : '',
                    ]
                      .filter(Boolean)
                      .join(' ')

                    return (
                      <div key={i} className={cellClasses} aria-hidden="true">
                        {digit ? (
                          <span key={`${i}-${digit}`} className={styles.digit}>
                            {digit}
                          </span>
                        ) : isActive ? (
                          <span className={styles.cellCaret} />
                        ) : null}
                      </div>
                    )
                  })}
                  <input
                    ref={otpInputRef}
                    type="text"
                    inputMode="numeric"
                    maxLength={CODE_LENGTH}
                    autoComplete="one-time-code"
                    aria-label="Verification code"
                    value={code}
                    onChange={handleOtpChange}
                    onFocus={() => setOtpFocused(true)}
                    onBlur={() => setOtpFocused(false)}
                    className={styles.hiddenOtpInput}
                  />
                </div>
                <div className={`${styles.error} ${styles.errorOtp}`} role="alert">
                  {otpError}
                </div>
                <button
                  type="button"
                  onClick={handleBackToEmail}
                  className={styles.backBtn}
                >
                  <ArrowLeft size={13} strokeWidth={2} aria-hidden="true" />
                  Use a different email
                </button>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step-success"
                ref={setActiveRef}
                custom={{ dir: direction, reduced: shouldReduceMotion }}
                variants={stepVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className={`${styles.step} ${styles.stepSuccess}`}
              >
                <div className={styles.successIconWrap} aria-hidden="true">
                  <span className={styles.successPulse} />
                  <div className={styles.successIcon}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M5 12.5L9.5 17L19 7.5"
                        stroke="currentColor"
                        strokeWidth="2.3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={styles.successCheckPath}
                      />
                    </svg>
                  </div>
                </div>
                <h2 className={styles.title}>You&apos;re in</h2>
                <p className={`${styles.sub} ${styles.subSuccess}`}>
                  Redirecting to your dashboard.
                </p>
                <div className={styles.redirectBar} aria-hidden="true">
                  <div className={styles.redirectFill} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <div className={styles.actions}>
          <button type="button" onClick={handleReset} className={styles.resetBtn}>
            <RotateCcw
              size={12.5}
              strokeWidth={2}
              className={styles.resetIcon}
              aria-hidden="true"
            />
            Reset
          </button>
          <a
            href="https://github.com/sidakdhingra25/Portfolio/tree/main/app/ui-components/sign-in"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View source on GitHub"
            className={styles.sourceLink}
          >
            <svg width="12.5" height="12.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.91c.58.11.79-.25.79-.55v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
            </svg>
            Code
          </a>
        </div>
      </div>
    </>
  )
}
