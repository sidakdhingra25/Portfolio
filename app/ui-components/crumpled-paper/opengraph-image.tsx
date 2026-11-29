import { ImageResponse } from 'next/og'

export const alt = 'Discard Sketch — Interactive 3D Crumpled Paper Sketchpad'
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = 'image/png'

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#fafafa',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          padding: 48,
        }}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#ffffff',
            borderRadius: 24,
            border: '1px solid rgba(24, 24, 27, 0.08)',
            boxShadow: '0 24px 60px -24px rgba(24, 24, 27, 0.14)',
            padding: '64px 76px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 620 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 18,
                fontWeight: 500,
                color: 'rgba(24, 24, 27, 0.52)',
                letterSpacing: '0.02em',
              }}
            >
              <span>sidak.work / ui-components</span>
            </div>
            <div
              style={{
                fontSize: 64,
                fontWeight: 600,
                color: '#18181b',
                letterSpacing: '-0.03em',
                lineHeight: 1.05,
              }}
            >
              Discard Sketch
            </div>
            <div
              style={{
                fontSize: 26,
                color: 'rgba(24, 24, 27, 0.6)',
                lineHeight: 1.4,
              }}
            >
              Draw on a dot-grid sheet, crumple it into 3D paper with audio, and unfold it back with crease memory.
            </div>
          </div>

          <div
            style={{
              width: 280,
              height: 366,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: '#ffffff',
              borderRadius: 6,
              border: '1px solid rgba(24, 24, 27, 0.12)',
              boxShadow: '0 20px 44px -18px rgba(24, 24, 27, 0.2)',
              padding: 28,
            }}
          >
            <div
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div
                style={{
                  width: 140,
                  height: 12,
                  borderRadius: 999,
                  background: 'rgba(37, 99, 235, 0.24)',
                }}
              />
              <div
                style={{
                  width: 196,
                  height: 6,
                  borderRadius: 999,
                  background: '#18181b',
                }}
              />
              <div
                style={{
                  width: 164,
                  height: 6,
                  borderRadius: 999,
                  background: 'rgba(24, 24, 27, 0.72)',
                }}
              />
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: '#18181b',
                color: '#ffffff',
                fontSize: 15,
                fontWeight: 500,
                padding: '10px 18px',
                borderRadius: 999,
              }}
            >
              <span>Discard sketch</span>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  )
}
