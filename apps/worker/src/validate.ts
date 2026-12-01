export type Projects = Record<string, string[]>

export type Feedback = {
  project: string
  message: string
  name: string | null
  email: string | null
  url: string | null
  referrer: string | null
  pages: string[]
  userAgent: string | null
  screen: string | null
  viewport: string | null
  language: string | null
  timezone: string | null
}

/** Trimmed string up to `max` chars, or null when missing/empty. */
const text = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim().slice(0, max)
  return trimmed || null
}

/** The request body comes from any browser: trust nothing in it. Returns an error message or clean feedback. */
export const validate = (
  body: unknown,
  projects: Projects,
  origin: string | null,
): Feedback | string => {
  if (!body || typeof body !== 'object') return 'Body must be a JSON object'
  const b = body as Record<string, unknown>

  const project = typeof b.project === 'string' ? b.project : ''
  const allowed = Object.hasOwn(projects, project) ? projects[project] : undefined
  if (!allowed) return 'Unknown project'
  if (!origin || !allowed.includes(origin)) return 'Origin not allowed for this project'

  const message = text(b.message, 5000)
  if (!message) return 'Message is required'

  const email = text(b.email, 320)
  if (email && !/^[^\s@]+@[^\s@]+$/.test(email)) return 'Email is not valid'

  return {
    project,
    message,
    name: text(b.name, 200),
    email,
    url: text(b.url, 2000),
    referrer: text(b.referrer, 2000),
    pages: Array.isArray(b.pages)
      ? b.pages.slice(-5).map((p) => text(p, 2000)).filter((p) => p !== null)
      : [],
    userAgent: text(b.userAgent, 500),
    screen: text(b.screen, 20),
    viewport: text(b.viewport, 20),
    language: text(b.language, 35),
    timezone: text(b.timezone, 64),
  }
}
