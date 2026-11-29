import * as THREE from 'three'

export const PAPER_W = 1.68
export const PAPER_H = 2.2
const SEGS_X = 36
const SEGS_Y = 46

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface VoronoiSite {
  x: number
  y: number
  height: number
  tiltX: number
  tiltY: number
}

export interface PaperMorphData {
  geometry: THREE.BufferGeometry
  updateMorph: (progress: number, isCrumpling?: boolean) => void
  dispose: () => void
}

/**
 * Builds a non-indexed (flat-faceted) subdivided paper mesh with deterministic
 * Voronoi crease relief, wadded multi-flap crumpled positions, and subtle
 * permanent memory creases when smoothed flat.
 */
export function createCrumpledPaperMeshData(seed: number): PaperMorphData {
  const rand = mulberry32(seed)

  // Generate Voronoi crease sites across the normalized sheet [-0.55, 0.55]
  const siteCount = 34
  const sites: VoronoiSite[] = []
  for (let i = 0; i < siteCount; i++) {
    sites.push({
      x: (rand() - 0.5) * 1.15,
      y: (rand() - 0.5) * 1.15,
      height: (rand() - 0.5) * 2,
      tiltX: (rand() - 0.5) * 2.2,
      tiltY: (rand() - 0.5) * 2.2,
    })
  }

  // Randomize outer wad orientation & flap curl phases per sheet
  const angleOffset = (rand() - 0.5) * Math.PI * 0.65
  const cosA = Math.cos(angleOffset)
  const sinA = Math.sin(angleOffset)
  const flapPhaseA = rand() * Math.PI * 2
  const flapPhaseB = rand() * Math.PI * 2
  const ovalX = 0.86 + rand() * 0.16
  const ovalY = 1.02 + rand() * 0.18

  const cols = SEGS_X + 1
  const rows = SEGS_Y + 1
  const gridCount = cols * rows

  const flatGrid = new Float32Array(gridCount * 3)
  const midGrid = new Float32Array(gridCount * 3)
  const crumpleGrid = new Float32Array(gridCount * 3)
  const vertexDelays = new Float32Array(gridCount)
  const crumpleDelays = new Float32Array(gridCount)
  const uvs = new Float32Array(gridCount * 2)

  for (let row = 0; row < rows; row++) {
    const v = row / SEGS_Y // 0 bottom .. 1 top
    const ny = v - 0.5

    for (let col = 0; col < cols; col++) {
      const u = col / SEGS_X // 0 left .. 1 right
      const nx = u - 0.5
      const idx = row * cols + col
      const p3 = idx * 3
      const p2 = idx * 2

      uvs[p2] = u
      uvs[p2 + 1] = v

      // Evaluate nearest & second-nearest Voronoi sites for crisp polygonal paper creases
      let d1 = Infinity
      let d2 = Infinity
      let bestSite = sites[0]

      for (let s = 0; s < siteCount; s++) {
        const site = sites[s]
        const dx = nx - site.x
        const dy = ny - site.y
        const dist = Math.hypot(dx, dy)
        if (dist < d1) {
          d2 = d1
          d1 = dist
          bestSite = site
        } else if (dist < d2) {
          d2 = dist
        }
      }

      // Sharp crease valley/ridge along Voronoi cell boundaries
      const edgeDist = d2 - d1
      const creaseSharp = Math.max(0, 1 - edgeDist / 0.055)
      const facetTilt =
        bestSite.height * 0.45 +
        (nx - bestSite.x) * bestSite.tiltX +
        (ny - bestSite.y) * bestSite.tiltY
      const microNoise = (rand() - 0.5) * 0.16

      // Flat resting state matches the 2D artboard rectangle cleanly so the DOM-to-WebGL handoff is seamless
      const edgeFactor = Math.max(Math.abs(nx), Math.abs(ny)) * 2
      flatGrid[p3] = nx * PAPER_W
      flatGrid[p3 + 1] = ny * PAPER_H
      flatGrid[p3 + 2] = 0.01 + Math.max(0, creaseSharp * 0.008 + microNoise * 0.004)

      // Crumpled paper ball target: fold corners/edges inward around a compact crinkly shell
      const rnx = nx * cosA - ny * sinA
      const rny = nx * sinA + ny * cosA
      const rad = Math.hypot(rnx, rny) // 0 .. ~0.707
      const theta = Math.atan2(rny, rnx)

      // Multi-flap curl wraps outer sheet edges inward & forward/backward around the core
      const curlAngle = Math.min(rad / 0.52, 1.35) * Math.PI * 0.92
      const foldWave =
        Math.sin(theta * 3 + flapPhaseA) * 0.14 +
        Math.cos(theta * 5 + flapPhaseB) * 0.09

      const shellR = 0.42 + foldWave * 0.17 + facetTilt * 0.1 + microNoise * 0.11
      const radialCompact = Math.sin(Math.min(curlAngle, Math.PI * 0.85)) * shellR

      const cx =
        Math.cos(theta) * radialCompact * ovalX +
        Math.sin(rny * 12 + flapPhaseA) * 0.07 +
        creaseSharp * (rnx > 0 ? 0.04 : -0.04)
      const cy =
        Math.sin(theta) * radialCompact * ovalY +
        Math.cos(rnx * 12 + flapPhaseB) * 0.07 +
        creaseSharp * (rny > 0 ? 0.04 : -0.04)
      const cz =
        0.36 +
        Math.cos(curlAngle) * 0.27 +
        facetTilt * 0.12 +
        creaseSharp * 0.085 +
        microNoise * 0.11

      crumpleGrid[p3] = cx
      crumpleGrid[p3 + 1] = cy
      crumpleGrid[p3 + 2] = Math.max(0.04, cz)

      // Mid-unfold flutter offset gives organic spring expansion
      const angle = Math.atan2(ny, nx)
      midGrid[p3] = Math.cos(angle) * 0.1 * edgeFactor
      midGrid[p3 + 1] = Math.sin(angle) * 0.1 * edgeFactor
      midGrid[p3 + 2] = 0.2 + Math.sin(rad * 8 + flapPhaseA) * 0.09

      // Stagger outer flaps slightly behind inner folds when unfolding
      vertexDelays[idx] = Math.min(1, rad * 1.15 + rand() * 0.18)

      // Corner-by-corner diagonal curl stagger when re-crumpling back into a wad
      const diagWave = (0.5 - nx) * 0.42 + (0.5 - ny) * 0.36 + (1 - rad / 0.72) * 0.22
      crumpleDelays[idx] = Math.max(0, Math.min(1, diagWave + (rand() - 0.5) * 0.08))
    }
  }

  // Build indexed triangles first, then expand to non-indexed for crisp faceted normals
  const triCount = SEGS_X * SEGS_Y * 2
  const vertPerTri = 3
  const totalVerts = triCount * vertPerTri
  const triVertexIndices = new Uint32Array(totalVerts)

  let ptr = 0
  for (let row = 0; row < SEGS_Y; row++) {
    for (let col = 0; col < SEGS_X; col++) {
      const a = row * cols + col
      const b = a + 1
      const c = a + cols
      const d = c + 1

      // Alternate diagonal split per quad for organic crumpled paper triangles
      if ((row + col) % 2 === 0) {
        triVertexIndices[ptr++] = a
        triVertexIndices[ptr++] = b
        triVertexIndices[ptr++] = d
        triVertexIndices[ptr++] = a
        triVertexIndices[ptr++] = d
        triVertexIndices[ptr++] = c
      } else {
        triVertexIndices[ptr++] = a
        triVertexIndices[ptr++] = b
        triVertexIndices[ptr++] = c
        triVertexIndices[ptr++] = b
        triVertexIndices[ptr++] = d
        triVertexIndices[ptr++] = c
      }
    }
  }

  const positions = new Float32Array(totalVerts * 3)
  const normals = new Float32Array(totalVerts * 3)
  const flatUvs = new Float32Array(totalVerts * 2)

  for (let i = 0; i < totalVerts; i++) {
    const src = triVertexIndices[i]
    flatUvs[i * 2] = uvs[src * 2]
    flatUvs[i * 2 + 1] = uvs[src * 2 + 1]
  }

  const geometry = new THREE.BufferGeometry()
  const posAttr = new THREE.BufferAttribute(positions, 3)
  posAttr.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', posAttr)
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(flatUvs, 2))

  // Reusable scratch buffer so per-frame morph updates do zero GC allocations
  const morphedGrid = new Float32Array(gridCount * 3)

  const updateMorph = (progress: number, isCrumpling = false) => {
    const t = Math.max(0, Math.min(1, progress))

    for (let idx = 0; idx < gridCount; idx++) {
      let localT: number
      if (isCrumpling) {
        // When progress moves 1 -> 0, corners curl inward first while center follows slowly
        const foldT = 1 - t
        const delay = crumpleDelays[idx] * 0.34
        const localFold = Math.max(0, Math.min(1, (foldT - delay) / (1 - 0.34)))
        localT = 1 - localFold
      } else {
        const delay = vertexDelays[idx] * 0.28
        localT = Math.max(0, Math.min(1, (t - delay) / (1 - 0.28)))
      }

      const ease =
        localT < 0.5
          ? 4 * localT * localT * localT
          : 1 - Math.pow(-2 * localT + 2, 3) / 2
      const arc = Math.sin(localT * Math.PI)
      const liftMultiplier = isCrumpling ? 1.65 : 1.0

      const p3 = idx * 3
      morphedGrid[p3] =
        crumpleGrid[p3] + (flatGrid[p3] - crumpleGrid[p3]) * ease + midGrid[p3] * arc
      morphedGrid[p3 + 1] =
        crumpleGrid[p3 + 1] +
        (flatGrid[p3 + 1] - crumpleGrid[p3 + 1]) * ease +
        midGrid[p3 + 1] * arc
      morphedGrid[p3 + 2] =
        crumpleGrid[p3 + 2] +
        (flatGrid[p3 + 2] - crumpleGrid[p3 + 2]) * ease +
        midGrid[p3 + 2] * arc * liftMultiplier
    }

    for (let i = 0; i < totalVerts; i++) {
      const src = triVertexIndices[i] * 3
      const dst = i * 3
      positions[dst] = morphedGrid[src]
      positions[dst + 1] = morphedGrid[src + 1]
      positions[dst + 2] = morphedGrid[src + 2]
    }

    posAttr.needsUpdate = true
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
  }

  updateMorph(0)

  return {
    geometry,
    updateMorph,
    dispose: () => geometry.dispose(),
  }
}
