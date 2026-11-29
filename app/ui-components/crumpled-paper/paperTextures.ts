import * as THREE from 'three'

// Matches PAPER_W / PAPER_H = 1.68 / 2.2 exactly
export const SKETCH_W = 840
export const SKETCH_H = 1100

export type InkTool = 'pen' | 'highlighter' | 'eraser'

export interface InkColorOption {
  id: string
  label: string
  hex: string
}

export const INK_COLORS: readonly InkColorOption[] = [
  { id: 'charcoal', label: 'Charcoal', hex: '#18181b' },
  { id: 'cobalt', label: 'Cobalt', hex: '#2563eb' },
  { id: 'vermilion', label: 'Vermilion', hex: '#dc2626' },
  { id: 'forest', label: 'Forest', hex: '#15803d' },
]

/**
 * Draws a subtle paper base, dot grid, and optional restored-sheet crease lines
 * underneath the user's transparent ink layer.
 */
export function composePaperSheet(
  ctx: CanvasRenderingContext2D,
  inkCanvas: HTMLCanvasElement,
  seed: number,
  creaseCount: number
) {
  ctx.clearRect(0, 0, SKETCH_W, SKETCH_H)

  // Crisp white studio paper fill
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, SKETCH_W, SKETCH_H)

  let s = (seed + 101) >>> 0
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }

  // Ultra-subtle white paper grain
  for (let i = 0; i < 1600; i++) {
    const x = rand() * SKETCH_W
    const y = rand() * SKETCH_H
    const alpha = 0.006 + rand() * 0.008
    ctx.fillStyle = `rgba(24,24,27,${alpha})`
    ctx.fillRect(x, y, 2, 2)
  }

  // Crisp architectural dot grid
  ctx.fillStyle = 'rgba(24, 24, 27, 0.11)'
  const step = 36
  for (let y = 44; y <= SKETCH_H - 44; y += step) {
    for (let x = 42; x <= SKETCH_W - 42; x += step) {
      ctx.beginPath()
      ctx.arc(x, y, 1.35, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Memory creases appear faintly after a sheet has been crumpled and restored
  if (creaseCount > 0) {
    const lines = Math.min(28, 12 + creaseCount * 6)
    const intensity = Math.min(1, 0.55 + creaseCount * 0.25)
    ctx.save()
    for (let i = 0; i < lines; i++) {
      const x1 = rand() * SKETCH_W
      const y1 = rand() * SKETCH_H
      const angle = rand() * Math.PI * 2
      const len = 180 + rand() * 440
      const x2 = x1 + Math.cos(angle) * len
      const y2 = y1 + Math.sin(angle) * len

      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.strokeStyle = `rgba(24, 24, 27, ${(0.045 * intensity).toFixed(3)})`
      ctx.lineWidth = 1.4
      ctx.stroke()

      ctx.beginPath()
      ctx.moveTo(x1 + 1.5, y1 + 1.5)
      ctx.lineTo(x2 + 1.5, y2 + 1.5)
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.45 * intensity).toFixed(3)})`
      ctx.lineWidth = 1.4
      ctx.stroke()
    }
    ctx.restore()
  }

  // Composite user strokes cleanly over the paper surface
  ctx.drawImage(inkCanvas, 0, 0)
}

/**
 * Generates an unprinted paper-fiber back texture for the underside folds of the 3D sheet.
 */
export function createPaperBackTexture(): THREE.CanvasTexture {
  const w = 512
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)

  let s = 918273
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }

  for (let i = 0; i < 2200; i++) {
    const x = rand() * w
    const y = rand() * h
    const a = 0.006 + rand() * 0.01
    ctx.fillStyle = `rgba(24,24,27,${a})`
    ctx.fillRect(x, y, 2, 2)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}
