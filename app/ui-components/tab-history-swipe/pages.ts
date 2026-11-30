export type Page = {
  id: string
  title: string
  kicker: string
  url: string
  accent: [string, string]
  blurb: string
  links: string[]
}

export const PAGES: Record<string, Page> = {
  home: {
    id: 'home',
    title: 'Start Page',
    kicker: 'New Tab',
    url: 'start://new-tab',
    accent: ['#334155', '#0f172a'],
    blurb: 'Pick up where you left off across recent bookmarks and reading tabs.',
    links: ['notes', 'pasta'],
  },
  notes: {
    id: 'notes',
    title: 'Field Notes',
    kicker: 'Journal',
    url: 'notes.app/today',
    accent: ['#f59e0b', '#ea580c'],
    blurb: 'Quick jotted observations from an afternoon walk and a sketch.',
    links: ['pasta', 'forecast'],
  },
  pasta: {
    id: 'pasta',
    title: 'Lemon Pasta',
    kicker: 'Recipes',
    url: 'kitchen.co/lemon-pasta',
    accent: ['#eab308', '#65a30d'],
    blurb: 'Twenty minutes, one pot. Zest, butter, parmesan, and black pepper.',
    links: ['forecast', 'home'],
  },
  forecast: {
    id: 'forecast',
    title: 'Weekend Forecast',
    kicker: 'Weather',
    url: 'weather.co/weekend',
    accent: ['#38bdf8', '#4f46e5'],
    blurb: 'Clear skies Saturday with cooler breeze rolling in Sunday evening.',
    links: ['home', 'notes'],
  },
}

export const INITIAL_STACK = ['home', 'notes', 'pasta', 'forecast']
