import { ImageResponse } from 'next/og'

export const alt = 'Tab History Swipe — Interactive Gesture Navigation'
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = 'image/png'

const HISTORY_ROWS = [
  { title: 'Start Page · New Tab', color: '#334155', active: false },
  { title: 'Field Notes · Journal', color: '#ea580c', active: false },
  { title: 'Lemon Pasta · Recipes', color: '#65a30d', active: true },
  { title: 'Weekend Forecast · Weather', color: '#4f46e5', active: false },
]

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#fafafa',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          padding: '54px 64px',
        }}
      >
        {/* Left editorial copy column */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            height: 450,
            maxWidth: 460,
            paddingTop: 12,
            paddingBottom: 12,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '6px 14px',
                  borderRadius: 999,
                  background: '#f0f0f0',
                  border: '1px solid #e5e5e5',
                  fontSize: 15,
                  fontWeight: 500,
                  color: '#52525b',
                }}
              >
                UI Component
              </div>
            </div>
            <div
              style={{
                fontSize: 56,
                fontWeight: 600,
                color: '#111111',
                letterSpacing: '-0.03em',
                lineHeight: 1.06,
              }}
            >
              Tab History Swipe
            </div>
            <div
              style={{
                fontSize: 22,
                color: '#666666',
                lineHeight: 1.45,
              }}
            >
              Swipe right to go back, or drag and hold to scrub through browser tab history.
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 17,
              fontWeight: 500,
              color: '#71717a',
            }}
          >
            <span>sidak.work / ui-components / tab-history-swipe</span>
          </div>
        </div>

        {/* Right authentic browser frame mockup */}
        <div
          style={{
            width: 590,
            height: 460,
            display: 'flex',
            borderRadius: 22,
            background: '#f0f0f0',
            border: '1px solid #e2e2e0',
            boxShadow: '0 28px 64px -22px rgba(0, 0, 0, 0.16)',
            padding: 8,
          }}
        >
          {/* Sidebar rail */}
          <div
            style={{
              width: 48,
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 14,
              paddingBottom: 14,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#111111">
                <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" />
              </svg>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#52525b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M15 5l-7 7 7 7" />
                </svg>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#a1a1aa" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
            <div style={{ fontSize: 11, color: '#71717a', fontFamily: 'monospace' }}>4/4</div>
          </div>

          {/* Inner browser screen */}
          <div
            style={{
              flex: 1,
              height: '100%',
              display: 'flex',
              position: 'relative',
              borderRadius: 15,
              background: '#ffffff',
              border: '1px solid #e5e5e5',
              boxShadow: '0 4px 18px rgba(0, 0, 0, 0.05)',
              overflow: 'hidden',
            }}
          >
            {/* Background current page positioned cleanly clear of the floating menu */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                bottom: 0,
                left: 282,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <div
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 999,
                    background: '#4f46e5',
                  }}
                />
                <div style={{ fontSize: 12, color: '#71717a', fontFamily: 'monospace' }}>
                  weather.co/weekend
                </div>
              </div>
              <div
                style={{
                  marginTop: 8,
                  fontSize: 21,
                  fontWeight: 600,
                  color: '#111111',
                  letterSpacing: '-0.02em',
                }}
              >
                Weekend Forecast
              </div>
            </div>

            {/* Bottom hint */}
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 18,
                display: 'flex',
                justifyContent: 'center',
                fontSize: 12,
                color: '#a1a1aa',
              }}
            >
              Drag right to go back · hold for history
            </div>

            {/* Floating emerged history menu */}
            <div
              style={{
                position: 'absolute',
                left: 18,
                top: 102,
                width: 262,
                display: 'flex',
                flexDirection: 'column',
                borderRadius: 16,
                background: '#f5f5f3',
                border: '1px solid rgba(0, 0, 0, 0.06)',
                boxShadow: '0 14px 32px rgba(0, 0, 0, 0.14)',
                padding: 7,
              }}
            >
              {HISTORY_ROWS.map((row) => (
                <div
                  key={row.title}
                  style={{
                    height: 40,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    paddingLeft: 10,
                    paddingRight: 10,
                    borderRadius: 10,
                    background: row.active ? 'rgba(0, 0, 0, 0.07)' : 'transparent',
                  }}
                >
                  <div
                    style={{
                      width: 17,
                      height: 17,
                      borderRadius: 5,
                      background: row.color,
                      flexShrink: 0,
                    }}
                  />
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: row.active ? 600 : 500,
                      color: row.active ? '#111111' : '#52525b',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {row.title}
                  </div>
                </div>
              ))}
              <div
                style={{
                  height: 28,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  fontSize: 11,
                  color: '#71717a',
                }}
              >
                <span>↑↓ choose</span>
                <span>↵ open</span>
                <span>esc</span>
              </div>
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
