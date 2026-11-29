'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import * as THREE from 'three'
import {
  Eraser,
  FilePlus2,
  Highlighter,
  PenTool,
  RotateCcw,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { paperAudio } from './paperAudio'
import { createCrumpledPaperMeshData, PAPER_H, PAPER_W, type PaperMorphData } from './paperGeometry'
import {
  composePaperSheet,
  createPaperBackTexture,
  INK_COLORS,
  SKETCH_H,
  SKETCH_W,
  type InkTool,
} from './paperTextures'
import styles from './CrumpledPaper.module.css'

type StagePhase = 'sketch' | 'discarding' | 'discarded' | 'restoring'

interface Point {
  x: number
  y: number
}

interface SheetRect {
  cx: number
  cy: number
  w: number
  h: number
}

interface BallHitRect {
  cx: number
  cy: number
  size: number
}

const MAX_UNDO = 10

const TOOL_WIDTH: Record<InkTool, number> = {
  pen: 5.5,
  highlighter: 30,
  eraser: 34,
}

function computeSheetRectFromSize(w: number, h: number): SheetRect {
  const safeW = Math.max(w, 1)
  const safeH = Math.max(h, 1)
  const aspect = safeW / safeH
  const halfFov = THREE.MathUtils.degToRad(16)
  const distY = (PAPER_H * 1.48) / 2 / Math.tan(halfFov)
  const distX = (PAPER_W * 1.22) / 2 / (Math.max(aspect, 0.45) * Math.tan(halfFov))
  const camZ = Math.max(distY, distX)
  const visibleH = 2 * (camZ - 0.01) * Math.tan(halfFov)
  const pxH = (PAPER_H / visibleH) * safeH
  const pxW = pxH * (PAPER_W / PAPER_H)
  return {
    cx: safeW * 0.5,
    cy: safeH * 0.5,
    w: Math.max(120, pxW),
    h: Math.max(150, pxH),
  }
}

function drawSmoothStroke(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  tool: InkTool,
  color: string
) {
  if (points.length === 0) return

  const width = TOOL_WIDTH[tool]
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = width

  if (tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out'
    ctx.strokeStyle = 'rgba(0,0,0,1)'
    ctx.fillStyle = 'rgba(0,0,0,1)'
  } else if (tool === 'highlighter') {
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 0.28
    ctx.strokeStyle = color
    ctx.fillStyle = color
  } else {
    ctx.globalCompositeOperation = 'source-over'
    ctx.strokeStyle = color
    ctx.fillStyle = color
  }

  if (points.length === 1) {
    ctx.beginPath()
    ctx.arc(points[0].x, points[0].y, width * 0.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }

  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) * 0.5
    const midY = (points[i].y + points[i + 1].y) * 0.5
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY)
  }
  const last = points[points.length - 1]
  ctx.lineTo(last.x, last.y)
  ctx.stroke()
  ctx.restore()
}

export function CrumpledPaperStage() {
  const hostRef = useRef<HTMLDivElement>(null)
  const displayCanvasRef = useRef<HTMLCanvasElement>(null)

  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const texCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const paperCacheRef = useRef<{
    canvas: HTMLCanvasElement
    blank: HTMLCanvasElement
    key: string
  } | null>(null)
  const undoStackRef = useRef<HTMLCanvasElement[]>([])
  const undoPoolRef = useRef<HTMLCanvasElement[]>([])
  const strokeRafRef = useRef<number | null>(null)
  const activeStrokeRef = useRef<{
    pointerId: number
    points: Point[]
    tool: InkTool
    color: string
  } | null>(null)

  const [phase, setPhase] = useState<StagePhase>('sketch')
  const [tool, setTool] = useState<InkTool>('pen')
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].hex)
  const [muted, setMuted] = useState(false)
  const [canUndo, setCanUndo] = useState(false)
  const [hasDrawn, setHasDrawn] = useState(false)
  const [isCoarsePointer, setIsCoarsePointer] = useState(false)
  const [discardedCount, setDiscardedCount] = useState(0)
  const [sheetKey, setSheetKey] = useState(0)
  const [sheetEntrance, setSheetEntrance] = useState<'initial' | 'fresh' | 'restored'>('initial')
  const [sheetRect, setSheetRect] = useState<SheetRect | null>(null)
  const [ballHit, setBallHit] = useState<BallHitRect>({ cx: 0, cy: 0, size: 180 })
  const [dockWidth, setDockWidth] = useState<number | null>(null)
  const dockMeasureRef = useRef<HTMLDivElement>(null)

  const phaseRef = useRef<StagePhase>('sketch')
  const toolRef = useRef<InkTool>('pen')
  const inkColorRef = useRef<string>(INK_COLORS[0].hex)
  const seedRef = useRef<number>(1042)
  const creaseCountRef = useRef<number>(0)
  const reducedMotionRef = useRef(false)
  const restoreFadeTimerRef = useRef<number | null>(null)

  const webglRef = useRef<{
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    renderer: THREE.WebGLRenderer
    group: THREE.Group
    frontMesh: THREE.Mesh
    backMesh: THREE.Mesh
    frontMat: THREE.MeshStandardMaterial
    morph: PaperMorphData
    texture: THREE.CanvasTexture
    progress: number
    velocity: number
    target: number
    isCrumpling: boolean
    dragRotX: number
    dragRotY: number
    tossRotX: number
    tossRotY: number
    tossRotZ: number
    syncNow: () => void
    startLoop: () => void
  } | null>(null)

  useEffect(() => {
    phaseRef.current = phase
  }, [phase])

  useEffect(() => {
    toolRef.current = tool
  }, [tool])

  useEffect(() => {
    inkColorRef.current = inkColor
  }, [inkColor])

  useEffect(() => {
    paperAudio.setMuted(muted)
  }, [muted])

  const ensurePaperCache = useCallback((): HTMLCanvasElement => {
    let cache = paperCacheRef.current
    if (!cache) {
      const canvas = document.createElement('canvas')
      canvas.width = SKETCH_W
      canvas.height = SKETCH_H
      const blank = document.createElement('canvas')
      blank.width = SKETCH_W
      blank.height = SKETCH_H
      cache = { canvas, blank, key: '' }
      paperCacheRef.current = cache
    }
    const nextKey = `${seedRef.current}:${creaseCountRef.current}`
    if (cache.key !== nextKey) {
      const cacheCtx = cache.canvas.getContext('2d')
      if (cacheCtx) {
        composePaperSheet(cacheCtx, cache.blank, seedRef.current, creaseCountRef.current)
        cache.key = nextKey
      }
    }
    return cache.canvas
  }, [])

  const renderDisplayCanvas = useCallback(() => {
    const display = displayCanvasRef.current
    const ink = inkCanvasRef.current
    if (!display || !ink) return
    const ctx = display.getContext('2d')
    if (!ctx) return
    const cachedPaper = ensurePaperCache()
    ctx.clearRect(0, 0, SKETCH_W, SKETCH_H)
    ctx.drawImage(cachedPaper, 0, 0)
    ctx.drawImage(ink, 0, 0)
  }, [ensurePaperCache])

  const syncTextureToWebGL = useCallback(() => {
    const texCanvas = texCanvasRef.current
    const ink = inkCanvasRef.current
    const gl = webglRef.current
    if (!texCanvas || !ink || !gl) return
    const ctx = texCanvas.getContext('2d')
    if (!ctx) return
    composePaperSheet(ctx, ink, seedRef.current, creaseCountRef.current)
    gl.texture.needsUpdate = true
  }, [])

  const pushUndoSnapshot = useCallback(() => {
    const ink = inkCanvasRef.current
    if (!ink) return
    let snap = undoPoolRef.current.pop()
    if (!snap) {
      snap = document.createElement('canvas')
      snap.width = SKETCH_W
      snap.height = SKETCH_H
    }
    const snapCtx = snap.getContext('2d')
    if (!snapCtx) return
    snapCtx.clearRect(0, 0, SKETCH_W, SKETCH_H)
    snapCtx.drawImage(ink, 0, 0)

    undoStackRef.current.push(snap)
    if (undoStackRef.current.length > MAX_UNDO) {
      const evicted = undoStackRef.current.shift()
      if (evicted) undoPoolRef.current.push(evicted)
    }
    setCanUndo(true)
  }, [])

  const handleUndo = useCallback(() => {
    const ink = inkCanvasRef.current
    if (!ink) return
    const snap = undoStackRef.current.pop()
    if (!snap) return
    const ctx = ink.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, SKETCH_W, SKETCH_H)
      ctx.drawImage(snap, 0, 0)
    }
    undoPoolRef.current.push(snap)
    const remaining = undoStackRef.current.length > 0
    setCanUndo(remaining)
    setHasDrawn(remaining)
    renderDisplayCanvas()
  }, [renderDisplayCanvas])

  const handleClearMarks = useCallback(() => {
    const ink = inkCanvasRef.current
    if (!ink) return
    pushUndoSnapshot()
    const ctx = ink.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, SKETCH_W, SKETCH_H)
    setHasDrawn(false)
    renderDisplayCanvas()
  }, [pushUndoSnapshot, renderDisplayCanvas])

  const handleDiscard = useCallback(() => {
    if (phaseRef.current !== 'sketch') return
    const gl = webglRef.current
    if (!gl) {
      // 2D fallback when WebGL is unavailable or lost: push undo snapshot and clear ink
      const ink = inkCanvasRef.current
      if (!ink) return
      pushUndoSnapshot()
      ink.getContext('2d')?.clearRect(0, 0, SKETCH_W, SKETCH_H)
      setHasDrawn(false)
      renderDisplayCanvas()
      return
    }

    if (restoreFadeTimerRef.current !== null) {
      window.clearTimeout(restoreFadeTimerRef.current)
      restoreFadeTimerRef.current = null
    }

    // Bake the user's current drawing + paper grid onto the 3D sheet texture
    syncTextureToWebGL()
    gl.progress = 1
    gl.velocity = 0
    gl.target = 0
    gl.isCrumpling = true
    gl.dragRotX = 0
    gl.dragRotY = 0
    gl.tossRotX = -0.14
    gl.tossRotY = (seedRef.current % 2 === 0 ? 1 : -1) * 0.24
    gl.tossRotZ = ((seedRef.current % 3) - 1) * 0.16
    gl.frontMat.emissiveIntensity = 0.56

    gl.group.visible = true
    gl.group.position.set(0, 0, 0)
    gl.group.rotation.set(0, 0, 0)

    if (reducedMotionRef.current) {
      gl.progress = 0
      gl.frontMat.emissiveIntensity = 0.36
      gl.morph.updateMorph(0, true)
      gl.group.rotation.set(gl.tossRotX, gl.tossRotY, gl.tossRotZ)
      gl.syncNow()
      phaseRef.current = 'discarded'
      setPhase('discarded')
      return
    }

    gl.morph.updateMorph(1, true)
    gl.syncNow()
    paperAudio.playRustle()
    phaseRef.current = 'discarding'
    setPhase('discarding')
    gl.startLoop()
  }, [pushUndoSnapshot, renderDisplayCanvas, syncTextureToWebGL])

  const handleRestore = useCallback(() => {
    if (phaseRef.current !== 'discarded') return
    const gl = webglRef.current
    if (!gl) return

    if (restoreFadeTimerRef.current !== null) {
      window.clearTimeout(restoreFadeTimerRef.current)
      restoreFadeTimerRef.current = null
    }

    // Uncrumpling leaves faint crease marks baked onto the restored sheet
    creaseCountRef.current += 1
    syncTextureToWebGL()

    gl.target = 1
    gl.isCrumpling = false
    gl.velocity = 0

    if (reducedMotionRef.current) {
      gl.progress = 1
      gl.dragRotX = 0
      gl.dragRotY = 0
      gl.frontMat.emissiveIntensity = 0.56
      gl.morph.updateMorph(1, false)
      gl.group.visible = false
      gl.syncNow()
      setSheetEntrance('restored')
      phaseRef.current = 'sketch'
      setPhase('sketch')
      renderDisplayCanvas()
      return
    }

    paperAudio.playRustle()
    setSheetEntrance('restored')
    phaseRef.current = 'restoring'
    setPhase('restoring')
    gl.startLoop()
  }, [renderDisplayCanvas, syncTextureToWebGL])

  const handleNewSheet = useCallback(() => {
    if (phaseRef.current !== 'discarded') return
    const gl = webglRef.current
    const ink = inkCanvasRef.current
    if (!gl || !ink) return

    if (restoreFadeTimerRef.current !== null) {
      window.clearTimeout(restoreFadeTimerRef.current)
      restoreFadeTimerRef.current = null
    }

    seedRef.current += 137
    creaseCountRef.current = 0
    if (undoStackRef.current.length > 0) {
      undoPoolRef.current.push(...undoStackRef.current)
      undoStackRef.current = []
    }
    setCanUndo(false)
    setHasDrawn(false)
    setDiscardedCount((c) => c + 1)

    const inkCtx = ink.getContext('2d')
    inkCtx?.clearRect(0, 0, SKETCH_W, SKETCH_H)

    // Regenerate unique Voronoi crease pattern for the next sheet
    const nextMorph = createCrumpledPaperMeshData(seedRef.current)
    gl.frontMesh.geometry = nextMorph.geometry
    gl.backMesh.geometry = nextMorph.geometry
    gl.morph.dispose()
    gl.morph = nextMorph

    gl.progress = 1
    gl.velocity = 0
    gl.target = 1
    gl.isCrumpling = false
    gl.dragRotX = 0
    gl.dragRotY = 0
    gl.group.visible = false
    gl.syncNow()

    if (!reducedMotionRef.current) {
      paperAudio.playFreshSheet()
    }

    setSheetEntrance('fresh')
    phaseRef.current = 'sketch'
    setPhase('sketch')
    setSheetKey((k) => k + 1)
  }, [])

  const hasSheetRect = sheetRect !== null

  // Paint visible 2D canvas whenever phase settles back to 'sketch', a new sheet mounts, or sheetRect first resolves
  useEffect(() => {
    if (phase === 'sketch' && hasSheetRect) {
      renderDisplayCanvas()
    }
  }, [phase, sheetKey, hasSheetRect, renderDisplayCanvas])

  // Track touch-primary input to adjust discarded interaction hint
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)')
    const syncCoarse = () => setIsCoarsePointer(mq.matches)
    syncCoarse()
    mq.addEventListener('change', syncCoarse)
    return () => mq.removeEventListener('change', syncCoarse)
  }, [])

  // Keyboard Ctrl/Cmd+Z undo while sketching (ignored when focused in form fields)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'sketch') return
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return
      if (e.key.toLowerCase() !== 'z') return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (undoStackRef.current.length === 0) return
      e.preventDefault()
      handleUndo()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleUndo])

  // Keep the bottom dock pill width smoothly measured across mode swaps
  useLayoutEffect(() => {
    const el = dockMeasureRef.current
    if (!el) return
    const sync = () => {
      const next = Math.ceil(el.getBoundingClientRect().width)
      if (next > 0) setDockWidth(next)
    }
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Initialize offscreen drawing buffers as a clean sheet
  useEffect(() => {
    const ink = document.createElement('canvas')
    ink.width = SKETCH_W
    ink.height = SKETCH_H
    inkCanvasRef.current = ink

    const base = document.createElement('canvas')
    base.width = SKETCH_W
    base.height = SKETCH_H
    baseCanvasRef.current = base

    const texCanvas = document.createElement('canvas')
    texCanvas.width = SKETCH_W
    texCanvas.height = SKETCH_H
    texCanvasRef.current = texCanvas

    renderDisplayCanvas()
  }, [renderDisplayCanvas])

  // Three.js studio desk & spring crumple/restore renderer (with graceful 2D fallback)
  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedMotionRef.current = mq.matches
    const onMqChange = (ev: MediaQueryListEvent) => {
      reducedMotionRef.current = ev.matches
    }
    mq.addEventListener('change', onMqChange)

    const width = Math.max(host.clientWidth, 1)
    const height = Math.max(host.clientHeight, 1)

    let disposed = false
    let glLost = false
    let cleanupWebGL: (() => void) | null = null
    let onHostResize = (w: number, h: number) => {
      setSheetRect(computeSheetRectFromSize(w, h))
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (!rect || rect.width <= 0 || rect.height <= 0) return
      onHostResize(rect.width, rect.height)
    })
    resizeObserver.observe(host)

    try {
      const scene = new THREE.Scene()
      scene.background = new THREE.Color('#ffffff')

      const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 60)

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(width, height)
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.04
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFShadowMap

      renderer.domElement.style.display = 'block'
      renderer.domElement.style.width = '100%'
      renderer.domElement.style.height = '100%'
      host.appendChild(renderer.domElement)

      // Crisp white studio lighting so crumpled paper stays bright white with soft silver crease shadows
      const hemi = new THREE.HemisphereLight('#ffffff', '#f4f4f5', 1.82)
      scene.add(hemi)

      const keyLight = new THREE.DirectionalLight('#ffffff', 1.75)
      keyLight.position.set(-4.2, 5.0, 9.5)
      keyLight.castShadow = true
      keyLight.shadow.mapSize.set(2048, 2048)
      keyLight.shadow.camera.near = 1
      keyLight.shadow.camera.far = 24
      keyLight.shadow.camera.left = -4
      keyLight.shadow.camera.right = 4
      keyLight.shadow.camera.top = 4
      keyLight.shadow.camera.bottom = -4
      keyLight.shadow.radius = 6
      keyLight.shadow.bias = -0.0004
      keyLight.shadow.normalBias = 0.015
      scene.add(keyLight)

      const fillLight = new THREE.DirectionalLight('#ffffff', 0.48)
      fillLight.position.set(4.5, -3.0, 6.0)
      scene.add(fillLight)

      const tableGeo = new THREE.PlaneGeometry(36, 36)
      const tableMat = new THREE.ShadowMaterial({ color: '#18181b', opacity: 0.095 })
      const tableMesh = new THREE.Mesh(tableGeo, tableMat)
      tableMesh.receiveShadow = true
      scene.add(tableMesh)

      const texCanvas = texCanvasRef.current || document.createElement('canvas')
      texCanvas.width = SKETCH_W
      texCanvas.height = SKETCH_H
      texCanvasRef.current = texCanvas

      const texture = new THREE.CanvasTexture(texCanvas)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = 4

      const frontMat = new THREE.MeshStandardMaterial({
        map: texture,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: texture,
        emissiveIntensity: 0.56,
        roughness: 0.84,
        metalness: 0.01,
        side: THREE.FrontSide,
        flatShading: true,
      })

      const backTex = createPaperBackTexture()
      const backMat = new THREE.MeshStandardMaterial({
        map: backTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: backTex,
        emissiveIntensity: 0.38,
        roughness: 0.86,
        metalness: 0.01,
        side: THREE.BackSide,
        flatShading: true,
      })

      const morph = createCrumpledPaperMeshData(seedRef.current)
      morph.updateMorph(1, false)

      const group = new THREE.Group()
      group.visible = false
      const frontMesh = new THREE.Mesh(morph.geometry, frontMat)
      frontMesh.castShadow = true
      frontMesh.receiveShadow = true

      const backMesh = new THREE.Mesh(morph.geometry, backMat)
      backMesh.castShadow = true
      backMesh.receiveShadow = true

      group.add(frontMesh, backMesh)
      scene.add(group)

      let rafId = 0
      let lastTime = performance.now()
      let draggingBall = false

      const cancelLoop = () => {
        if (rafId !== 0) {
          cancelAnimationFrame(rafId)
          rafId = 0
        }
      }

      const animate = (now: number) => {
        rafId = 0
        if (disposed || glLost) return

        const dt = Math.min((now - lastTime) / 1000, 0.05)
        lastTime = now

        const currentPhase = phaseRef.current
        let needsNextFrame = false

        if (
          currentPhase === 'discarding' ||
          currentPhase === 'restoring' ||
          currentPhase === 'discarded'
        ) {
          const diff = glState.target - glState.progress
          if (Math.abs(diff) > 0.0006 || Math.abs(glState.velocity) > 0.0006) {
            const stiffness = 34
            const damping = 10
            const accel = diff * stiffness - glState.velocity * damping
            glState.velocity += accel * dt
            glState.progress = Math.max(0, Math.min(1, glState.progress + glState.velocity * dt))
            glState.morph.updateMorph(glState.progress, glState.isCrumpling)
            needsNextFrame = true
          } else if (glState.progress !== glState.target) {
            glState.progress = glState.target
            glState.velocity = 0
            glState.morph.updateMorph(glState.progress, glState.isCrumpling)
          }

          if (!draggingBall) {
            if (Math.abs(glState.dragRotX) > 0.0004 || Math.abs(glState.dragRotY) > 0.0004) {
              glState.dragRotX += (0 - glState.dragRotX) * Math.min(1, dt * 5)
              glState.dragRotY += (0 - glState.dragRotY) * Math.min(1, dt * 5)
              needsNextFrame = true
            } else {
              glState.dragRotX = 0
              glState.dragRotY = 0
            }
          } else {
            needsNextFrame = true
          }

          const crumpleFactor = 1 - glState.progress
          const liftZ = Math.sin(glState.progress * Math.PI) * 0.34
          const flatGlow = THREE.MathUtils.smoothstep(glState.progress, 0.4, 1.0)
          glState.frontMat.emissiveIntensity = 0.36 + flatGlow * 0.2
          glState.group.position.z = liftZ
          glState.group.rotation.x = glState.tossRotX * crumpleFactor + glState.dragRotX
          glState.group.rotation.y = glState.tossRotY * crumpleFactor + glState.dragRotY
          glState.group.rotation.z = glState.tossRotZ * crumpleFactor

          if (
            currentPhase === 'discarding' &&
            glState.progress <= 0.015 &&
            Math.abs(glState.velocity) < 0.045
          ) {
            glState.progress = 0
            glState.velocity = 0
            glState.frontMat.emissiveIntensity = 0.36
            glState.morph.updateMorph(0, true)
            phaseRef.current = 'discarded'
            setPhase('discarded')
          } else if (
            currentPhase === 'restoring' &&
            glState.progress >= 0.992 &&
            Math.abs(glState.velocity) < 0.045
          ) {
            glState.progress = 1
            glState.velocity = 0
            glState.dragRotX = 0
            glState.dragRotY = 0
            glState.frontMat.emissiveIntensity = 0.56
            glState.morph.updateMorph(1, false)
            glState.group.rotation.set(0, 0, 0)
            glState.group.position.set(0, 0, 0)
            phaseRef.current = 'sketch'
            setPhase('sketch')
            needsNextFrame = false
            // Keep the aligned flat 3D mesh visible underneath while the editable sheet fades smoothly in
            restoreFadeTimerRef.current = window.setTimeout(() => {
              if (phaseRef.current === 'sketch' && webglRef.current && !glLost) {
                webglRef.current.group.visible = false
                webglRef.current.syncNow()
              }
              restoreFadeTimerRef.current = null
            }, 360)
          }

          if (currentPhase === 'discarding' || currentPhase === 'restoring') {
            needsNextFrame = true
          }

          renderer.render(scene, camera)
        }

        if (needsNextFrame) {
          rafId = requestAnimationFrame(animate)
        }
      }

      const startLoop = () => {
        if (disposed || glLost || rafId !== 0) return
        lastTime = performance.now()
        rafId = requestAnimationFrame(animate)
      }

      const glState = {
        scene,
        camera,
        renderer,
        group,
        frontMesh,
        backMesh,
        frontMat,
        morph,
        texture,
        progress: 1,
        velocity: 0,
        target: 1,
        isCrumpling: false,
        dragRotX: 0,
        dragRotY: 0,
        tossRotX: 0,
        tossRotY: 0,
        tossRotZ: 0,
        syncNow: () => {
          if (!glLost && !disposed) {
            renderer.render(scene, camera)
          }
        },
        startLoop,
      }
      webglRef.current = glState

      const updateProjectedBounds = (w: number, h: number) => {
        const aspect = w / Math.max(h, 1)
        camera.aspect = aspect
        camera.updateProjectionMatrix()

        const halfFov = THREE.MathUtils.degToRad(camera.fov / 2)
        const distY = (PAPER_H * 1.48) / 2 / Math.tan(halfFov)
        const distX = (PAPER_W * 1.22) / 2 / (Math.max(aspect, 0.45) * Math.tan(halfFov))
        const camZ = Math.max(distY, distX)

        camera.position.set(0, 0, camZ)
        camera.lookAt(0, 0, 0)
        camera.updateMatrixWorld()

        const topLeft = new THREE.Vector3(-PAPER_W * 0.5, PAPER_H * 0.5, 0.01).project(camera)
        const bottomRight = new THREE.Vector3(PAPER_W * 0.5, -PAPER_H * 0.5, 0.01).project(camera)

        const x1 = (topLeft.x * 0.5 + 0.5) * w
        const y1 = (-topLeft.y * 0.5 + 0.5) * h
        const x2 = (bottomRight.x * 0.5 + 0.5) * w
        const y2 = (-bottomRight.y * 0.5 + 0.5) * h

        setSheetRect({
          cx: (x1 + x2) * 0.5,
          cy: (y1 + y2) * 0.5,
          w: Math.max(120, Math.abs(x2 - x1)),
          h: Math.max(150, Math.abs(y2 - y1)),
        })

        const centerProj = new THREE.Vector3(0, 0, 0.36).project(camera)
        const edgeProj = new THREE.Vector3(0.62, 0, 0.36).project(camera)
        setBallHit({
          cx: (centerProj.x * 0.5 + 0.5) * w,
          cy: (-centerProj.y * 0.5 + 0.5) * h,
          size: Math.max(120, Math.abs((edgeProj.x - centerProj.x) * w) * 1.85),
        })
      }

      updateProjectedBounds(width, height)
      renderer.render(scene, camera)

      onHostResize = (w: number, h: number) => {
        if (glLost || disposed) {
          setSheetRect(computeSheetRectFromSize(w, h))
          return
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(w, h)
        updateProjectedBounds(w, h)
        renderer.render(scene, camera)
      }

      // Drag-to-tumble & click-to-restore interaction on the discarded 3D ball
      const raycaster = new THREE.Raycaster()
      const pointer = new THREE.Vector2()
      let dragStartX = 0
      let dragStartY = 0
      let lastDragX = 0
      let lastDragY = 0
      let dragMoved = false
      let lastPointerHandledAt = -Infinity

      const hitsPaperBall = (clientX: number, clientY: number): boolean => {
        if (phaseRef.current !== 'discarded' || glLost) return false
        const rect = renderer.domElement.getBoundingClientRect()
        pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
        pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
        raycaster.setFromCamera(pointer, camera)
        return raycaster.intersectObject(glState.group, true).length > 0
      }

      const onPointerDown = (e: PointerEvent) => {
        if (e.pointerType === 'touch' || phaseRef.current !== 'discarded' || glLost) return
        if (!hitsPaperBall(e.clientX, e.clientY)) return
        draggingBall = true
        dragStartX = e.clientX
        dragStartY = e.clientY
        lastDragX = e.clientX
        lastDragY = e.clientY
        dragMoved = false
      }

      const onPointerMove = (e: PointerEvent) => {
        if (draggingBall) {
          if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 6) {
            dragMoved = true
          }
          if (dragMoved) {
            glState.dragRotY += (e.clientX - lastDragX) * 0.01
            glState.dragRotX += (e.clientY - lastDragY) * 0.01
            glState.dragRotX = THREE.MathUtils.clamp(glState.dragRotX, -1.1, 1.1)
            glState.dragRotY = THREE.MathUtils.clamp(glState.dragRotY, -1.25, 1.25)
            startLoop()
          }
          lastDragX = e.clientX
          lastDragY = e.clientY
          renderer.domElement.style.cursor = 'grabbing'
          return
        }

        if (e.pointerType === 'touch' || phaseRef.current !== 'discarded' || glLost) {
          renderer.domElement.style.cursor = 'default'
          return
        }
        renderer.domElement.style.cursor = hitsPaperBall(e.clientX, e.clientY) ? 'pointer' : 'default'
      }

      const onPointerUp = (e: PointerEvent) => {
        if (!draggingBall) return
        const wasDrag = dragMoved
        draggingBall = false
        dragMoved = false
        lastPointerHandledAt = performance.now()
        renderer.domElement.style.cursor = hitsPaperBall(e.clientX, e.clientY) ? 'pointer' : 'default'
        if (!wasDrag && phaseRef.current === 'discarded') {
          handleRestore()
        } else if (wasDrag) {
          startLoop()
        }
      }

      const onPointerCancel = () => {
        if (!draggingBall) return
        draggingBall = false
        dragMoved = false
        renderer.domElement.style.cursor = 'default'
        if (Math.abs(glState.dragRotX) > 0.0004 || Math.abs(glState.dragRotY) > 0.0004) {
          startLoop()
        }
      }

      const onClick = (e: MouseEvent) => {
        if (performance.now() - lastPointerHandledAt < 120) return
        if (hitsPaperBall(e.clientX, e.clientY)) {
          handleRestore()
        }
      }

      const onContextLost = (e: Event) => {
        e.preventDefault()
        glLost = true
        cancelLoop()
        draggingBall = false
        dragMoved = false
        webglRef.current = null
        if (phaseRef.current !== 'sketch') {
          phaseRef.current = 'sketch'
          setPhase('sketch')
        }
      }

      const onContextRestored = () => {
        if (disposed) return
        glLost = false
        const rw = Math.max(host.clientWidth, 1)
        const rh = Math.max(host.clientHeight, 1)
        renderer.setSize(rw, rh)
        texture.needsUpdate = true
        backTex.needsUpdate = true
        glState.progress = 1
        glState.velocity = 0
        glState.target = 1
        glState.dragRotX = 0
        glState.dragRotY = 0
        glState.morph.updateMorph(1, false)
        glState.group.visible = false
        webglRef.current = glState
        phaseRef.current = 'sketch'
        setPhase('sketch')
        updateProjectedBounds(rw, rh)
        renderer.render(scene, camera)
      }

      renderer.domElement.addEventListener('pointerdown', onPointerDown)
      window.addEventListener('pointermove', onPointerMove)
      window.addEventListener('pointerup', onPointerUp)
      window.addEventListener('pointercancel', onPointerCancel)
      renderer.domElement.addEventListener('click', onClick)
      renderer.domElement.addEventListener('webglcontextlost', onContextLost)
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored)

      cleanupWebGL = () => {
        cancelLoop()
        renderer.domElement.removeEventListener('pointerdown', onPointerDown)
        window.removeEventListener('pointermove', onPointerMove)
        window.removeEventListener('pointerup', onPointerUp)
        window.removeEventListener('pointercancel', onPointerCancel)
        renderer.domElement.removeEventListener('click', onClick)
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored)

        glState.morph.dispose()
        frontMat.dispose()
        backMat.dispose()
        texture.dispose()
        backTex.dispose()
        tableGeo.dispose()
        tableMat.dispose()
        renderer.dispose()
        renderer.forceContextLoss()
        if (renderer.domElement.parentNode === host) {
          host.removeChild(renderer.domElement)
        }
        webglRef.current = null
      }
    } catch {
      webglRef.current = null
      setSheetRect(computeSheetRectFromSize(width, height))
    }

    return () => {
      disposed = true
      if (restoreFadeTimerRef.current !== null) {
        window.clearTimeout(restoreFadeTimerRef.current)
        restoreFadeTimerRef.current = null
      }
      if (strokeRafRef.current !== null) {
        cancelAnimationFrame(strokeRafRef.current)
        strokeRafRef.current = null
      }
      resizeObserver.disconnect()
      mq.removeEventListener('change', onMqChange)
      cleanupWebGL?.()
    }
  }, [handleRestore])

  // Pointer drawing handlers on the 2D artboard
  const toCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = displayCanvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / Math.max(rect.width, 1)) * SKETCH_W,
      y: ((e.clientY - rect.top) / Math.max(rect.height, 1)) * SKETCH_H,
    }
  }

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'sketch') return
    if (e.button !== 0 && e.pointerType === 'mouse') return

    const ink = inkCanvasRef.current
    const base = baseCanvasRef.current
    if (!ink || !base) return

    e.currentTarget.setPointerCapture(e.pointerId)
    pushUndoSnapshot()
    setHasDrawn(true)

    const baseCtx = base.getContext('2d')
    if (baseCtx) {
      baseCtx.clearRect(0, 0, SKETCH_W, SKETCH_H)
      baseCtx.drawImage(ink, 0, 0)
    }

    const pt = toCanvasPoint(e)
    const activeTool = toolRef.current
    const activeColor = inkColorRef.current
    activeStrokeRef.current = {
      pointerId: e.pointerId,
      points: [pt],
      tool: activeTool,
      color: activeColor,
    }

    const inkCtx = ink.getContext('2d')
    if (inkCtx) {
      drawSmoothStroke(inkCtx, [pt], activeTool, activeColor)
      renderDisplayCanvas()
    }
  }

  const flushActiveStroke = useCallback(() => {
    const stroke = activeStrokeRef.current
    const ink = inkCanvasRef.current
    const base = baseCanvasRef.current
    if (!stroke || !ink || !base) return
    const inkCtx = ink.getContext('2d')
    if (!inkCtx) return
    inkCtx.clearRect(0, 0, SKETCH_W, SKETCH_H)
    inkCtx.drawImage(base, 0, 0)
    drawSmoothStroke(inkCtx, stroke.points, stroke.tool, stroke.color)
    renderDisplayCanvas()
  }, [renderDisplayCanvas])

  const onCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const stroke = activeStrokeRef.current
    if (!stroke || stroke.pointerId !== e.pointerId) return

    const pt = toCanvasPoint(e)
    const prev = stroke.points[stroke.points.length - 1]
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 1.5) return
    stroke.points.push(pt)

    if (strokeRafRef.current === null) {
      strokeRafRef.current = requestAnimationFrame(() => {
        strokeRafRef.current = null
        flushActiveStroke()
      })
    }
  }

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const stroke = activeStrokeRef.current
    if (!stroke || stroke.pointerId !== e.pointerId) return
    if (strokeRafRef.current !== null) {
      cancelAnimationFrame(strokeRafRef.current)
      strokeRafRef.current = null
      flushActiveStroke()
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    activeStrokeRef.current = null
  }

  const showSketchSheet = phase === 'sketch' && sheetRect !== null
  const isDiscardedDock = phase === 'discarding' || phase === 'discarded'
  const overlayAnimationClass =
    sheetEntrance === 'fresh'
      ? styles.sketchEntering
      : sheetEntrance === 'restored'
        ? styles.sketchRestoring
        : ''

  return (
    <MotionConfig reducedMotion="user">
      <div className={styles.stage}>
        <div ref={hostRef} className={styles.canvasHost} aria-hidden="true" />

        {showSketchSheet && (
          <div
            key={`${sheetKey}-${sheetEntrance}`}
            className={`${styles.sketchOverlay} ${overlayAnimationClass}`}
            style={{
              left: `${sheetRect.cx}px`,
              top: `${sheetRect.cy}px`,
              width: `${sheetRect.w}px`,
              height: `${sheetRect.h}px`,
            }}
          >
            <canvas
              ref={displayCanvasRef}
              width={SKETCH_W}
              height={SKETCH_H}
              className={styles.sketchCanvas}
              aria-label="Sketchpad canvas. Draw with mouse or touch, then click Discard sketch to crumple."
              onPointerDown={onCanvasPointerDown}
              onPointerMove={onCanvasPointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
            />
            <AnimatePresence>
              {!hasDrawn && (
                <motion.span
                  key="empty-hint"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className={styles.emptyHint}
                  aria-hidden="true"
                >
                  Draw here
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        )}

        {phase === 'discarded' && (
          <button
            type="button"
            onClick={handleRestore}
            className={styles.paperHitBtn}
            aria-label="Restore discarded sketch"
            style={{
              left: `${ballHit.cx}px`,
              top: `${ballHit.cy}px`,
              width: `${ballHit.size}px`,
              height: `${ballHit.size}px`,
            }}
          >
            Restore discarded sketch
          </button>
        )}

        <header className={styles.topBar}>
          <Link href="/ui-components" className={styles.topLink}>
            &larr; UI Components
          </Link>

          <div className={styles.topActions}>
            <AnimatePresence initial={false}>
              {discardedCount > 0 && (
                <motion.span
                  key="discard-count"
                  initial={{ opacity: 0, scale: 0.9, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: -4 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className={styles.discardCounter}
                >
                  {discardedCount} discarded
                </motion.span>
              )}
            </AnimatePresence>
            <a
              href="https://github.com/sidakdhingra25/Portfolio/tree/main/app/ui-components/crumpled-paper"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View source on GitHub"
              className={styles.topBtn}
            >
              <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.91c.58.11.79-.25.79-.55v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
              </svg>
              <span>Code</span>
            </a>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-pressed={muted}
              className={styles.topBtn}
            >
              {muted ? (
                <VolumeX size={13.5} aria-hidden="true" />
              ) : (
                <Volume2 size={13.5} aria-hidden="true" />
              )}
              <span>{muted ? 'Muted' : 'Sound'}</span>
            </button>
          </div>
        </header>

        <div className={styles.dockWrap}>
          <motion.div
            animate={dockWidth !== null ? { width: dockWidth } : undefined}
            transition={{ type: 'spring', stiffness: 360, damping: 30, mass: 0.78 }}
            className={styles.dock}
            role="toolbar"
            aria-label={isDiscardedDock ? 'Discarded sketch actions' : 'Sketch tools'}
          >
            <div ref={dockMeasureRef} className={styles.dockMeasure}>
              <AnimatePresence mode="wait" initial={false}>
                {isDiscardedDock ? (
                  <motion.div
                    key="discarded-dock"
                    className={styles.dockInner}
                    initial={{ opacity: 0, y: 4, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <button
                      type="button"
                      disabled={phase !== 'discarded'}
                      onClick={handleRestore}
                      className={styles.restoreBtn}
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      <span>Restore sketch</span>
                    </button>
                    <button
                      type="button"
                      disabled={phase !== 'discarded'}
                      onClick={handleNewSheet}
                      className={styles.newSheetBtn}
                    >
                      <FilePlus2 size={14} aria-hidden="true" />
                      <span>New sheet</span>
                    </button>
                  </motion.div>
                ) : (
                  <motion.div
                    key="sketch-dock"
                    className={styles.dockInner}
                    initial={{ opacity: 0, y: 4, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <div className={styles.toolGroup}>
                      {(
                        [
                          { id: 'pen', label: 'Pen tool', icon: <PenTool size={15} aria-hidden="true" /> },
                          {
                            id: 'highlighter',
                            label: 'Highlighter tool',
                            icon: <Highlighter size={15} aria-hidden="true" />,
                          },
                          {
                            id: 'eraser',
                            label: 'Eraser tool',
                            icon: <Eraser size={15} aria-hidden="true" />,
                          },
                        ] as const
                      ).map((item) => {
                        const active = tool === item.id
                        return (
                          <button
                            key={item.id}
                            type="button"
                            aria-label={item.label}
                            aria-pressed={active}
                            onClick={() => setTool(item.id)}
                            className={`${styles.toolBtn} ${active ? styles.toolBtnActive : ''}`}
                          >
                            {active && (
                              <motion.span
                                layoutId="activeToolPill"
                                className={styles.toolBtnPill}
                                transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                              />
                            )}
                            <span className={styles.toolBtnIcon}>{item.icon}</span>
                          </button>
                        )
                      })}
                    </div>

                    <span className={styles.divider} aria-hidden="true" />

                    <div className={styles.swatchGroup} role="radiogroup" aria-label="Ink color">
                      {INK_COLORS.map((swatch) => {
                        const isSelected = inkColor === swatch.hex && tool !== 'eraser'
                        return (
                          <button
                            key={swatch.id}
                            type="button"
                            aria-label={swatch.label}
                            aria-checked={isSelected}
                            role="radio"
                            onClick={() => {
                              setInkColor(swatch.hex)
                              if (tool === 'eraser') setTool('pen')
                            }}
                            className={`${styles.swatchBtn} ${isSelected ? styles.swatchBtnActive : ''}`}
                            style={{ backgroundColor: swatch.hex }}
                          />
                        )
                      })}
                    </div>

                    <span className={styles.divider} aria-hidden="true" />

                    <div className={styles.toolGroup}>
                      <button
                        type="button"
                        aria-label="Undo last stroke"
                        disabled={!canUndo || phase !== 'sketch'}
                        onClick={handleUndo}
                        className={styles.toolBtn}
                      >
                        <Undo2 size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Clear ink marks"
                        disabled={phase !== 'sketch'}
                        onClick={handleClearMarks}
                        className={`${styles.toolBtn} ${styles.clearMarksBtn}`}
                        title="Clear marks"
                      >
                        <RotateCcw size={14.5} aria-hidden="true" />
                      </button>
                    </div>

                    <span className={styles.divider} aria-hidden="true" />

                    <button
                      type="button"
                      aria-label="Discard sketch"
                      disabled={phase !== 'sketch'}
                      onClick={handleDiscard}
                      className={styles.discardBtn}
                    >
                      <Trash2 size={13.5} aria-hidden="true" />
                      <span className={styles.discardLabel}>Discard sketch</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={`${isDiscardedDock ? 'hint-discarded' : 'hint-sketch'}-${isCoarsePointer ? 'touch' : 'fine'}`}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className={styles.dockHint}
            >
              {isDiscardedDock
                ? isCoarsePointer
                  ? 'Tap the sketch or Restore to uncrumple'
                  : 'Drag to turn the crumpled sketch · click it or Restore to uncrumple'
                : 'Draw anywhere on the sheet · hit Discard sketch to crumple it'}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  )
}
