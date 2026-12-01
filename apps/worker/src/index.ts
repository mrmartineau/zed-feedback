import { createRemoteJWKSet, jwtVerify } from 'jose'
import { type Projects, validate } from './validate.ts'

type Env = {
  DB: D1Database
  RATE_LIMITER: RateLimit
  PROJECTS: Projects
  ACCESS_TEAM: string
  ACCESS_AUD: string
  DEV_SKIP_AUTH?: string
}

const ZUI_CSS = 'https://cdn.jsdelivr.net/npm/@mrmartineau/zui@1/dist/css/zui.min.css'

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname === '/api/feedback') {
      const cors = corsHeaders(request.headers.get('origin'), env.PROJECTS)
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors })
      return saveFeedback(request, env, cors)
    }

    if (url.pathname === '/' && request.method === 'GET') {
      const denied = await checkAccess(request, env)
      if (denied) return denied
      return dashboard(env, url.searchParams.get('project'))
    }

    return new Response('Not found', { status: 404 })
  },
} satisfies ExportedHandler<Env>

/** Allow the browser to post from any site listed in PROJECTS. The project/origin pair is checked in validate(). */
const corsHeaders = (origin: string | null, projects: Projects): HeadersInit => {
  if (!origin || !Object.values(projects).some((origins) => origins.includes(origin))) return {}
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
    vary: 'origin',
  }
}

const saveFeedback = async (request: Request, env: Env, cors: HeadersInit) => {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
  const { success } = await env.RATE_LIMITER.limit({ key: ip })
  if (!success) return new Response('Too many requests', { status: 429, headers: cors })

  const body = await request.json().catch(() => null)
  const result = validate(body, env.PROJECTS, request.headers.get('origin'))
  if (typeof result === 'string') return new Response(result, { status: 400, headers: cors })

  await env.DB.prepare(
    `INSERT INTO feedback
      (project, message, name, email, url, referrer, pages, user_agent, screen, viewport, language, timezone, country)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      result.project,
      result.message,
      result.name,
      result.email,
      result.url,
      result.referrer,
      JSON.stringify(result.pages),
      result.userAgent,
      result.screen,
      result.viewport,
      result.language,
      result.timezone,
      (request.cf?.country as string | undefined) ?? null,
    )
    .run()

  return new Response(null, { status: 201, headers: cors })
}

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined

/** Cloudflare Access guards the dashboard at the edge. Check its signed token too, so a mis-set Access rule does not leak feedback. */
const checkAccess = async (request: Request, env: Env): Promise<Response | null> => {
  if (env.DEV_SKIP_AUTH === '1') return null
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) {
    return new Response('Dashboard is locked: set ACCESS_TEAM and ACCESS_AUD.', { status: 500 })
  }
  const token = request.headers.get('cf-access-jwt-assertion')
  if (!token) return new Response('Forbidden', { status: 403 })
  const issuer = `https://${env.ACCESS_TEAM}.cloudflareaccess.com`
  jwks ??= createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`))
  try {
    await jwtVerify(token, jwks, { issuer, audience: env.ACCESS_AUD })
    return null
  } catch {
    return new Response('Forbidden', { status: 403 })
  }
}

type Row = {
  id: number
  project: string
  message: string
  name: string | null
  email: string | null
  url: string | null
  referrer: string | null
  pages: string | null
  user_agent: string | null
  screen: string | null
  viewport: string | null
  language: string | null
  timezone: string | null
  country: string | null
  created_at: string
}

const esc = (value: unknown) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  )

/** Only http(s) URLs become links: a stored `javascript:` URL must stay text. */
const link = (value: string | null) =>
  value && /^https?:\/\//i.test(value)
    ? `<a class="zui-link" href="${esc(value)}" target="_blank" rel="noopener noreferrer">${esc(value)}</a>`
    : esc(value ?? '—')

const dashboard = async (env: Env, project: string | null) => {
  // ponytail: newest 200 only, add paging when one project passes that
  const [{ results: projects }, { results: rows }] = await env.DB.batch([
    env.DB.prepare('SELECT project, COUNT(*) AS n FROM feedback GROUP BY project ORDER BY project'),
    env.DB.prepare(
      'SELECT * FROM feedback WHERE ?1 IS NULL OR project = ?1 ORDER BY id DESC LIMIT 200',
    ).bind(project),
  ]) as [D1Result<{ project: string; n: number }>, D1Result<Row>]

  const total = projects.reduce((sum, p) => sum + p.n, 0)
  const tab = (href: string, label: string, n: number, active: boolean) =>
    `<a href="${href}" class="zui-button zui-button-size-sm ${active ? '' : 'zui-button-variant-ghost'}"${active ? ' aria-current="page"' : ''}>${esc(label)} <span style="opacity: 0.7">${n}</span></a>`

  const filters = [
    tab('/', 'All', total, project === null),
    ...projects.map((p) => tab(`/?project=${encodeURIComponent(p.project)}`, p.project, p.n, p.project === project)),
  ].join('')

  const cards = rows.map((r) => {
    const who = [r.name, r.email].filter(Boolean).map(esc).join(' · ') || 'Anonymous'
    const pages: string[] = JSON.parse(r.pages ?? '[]')
    const meta: [string, string][] = [
      ['Referrer', link(r.referrer)],
      ['Pages', pages.length ? `<ol>${pages.map((p) => `<li>${link(p)}</li>`).join('')}</ol>` : '—'],
      ['Browser', esc(r.user_agent ?? '—')],
      ['Screen', esc(r.screen ?? '—')],
      ['Window', esc(r.viewport ?? '—')],
      ['Language', esc(r.language ?? '—')],
      ['Time zone', esc(r.timezone ?? '—')],
      ['Country', esc(r.country ?? '—')],
    ]
    return `
      <article class="zui-card">
        <div class="zui-card-header">
          <div class="flex items-center justify-between gap-sm flex-wrap">
            <span class="flex items-center gap-xs">
              <span class="zui-badge">${esc(r.project)}</span>
              <strong>${who}</strong>
            </span>
            <time class="zui-color-muted zui-text--1" datetime="${esc(r.created_at)}Z">${esc(r.created_at)} UTC</time>
          </div>
        </div>
        <div class="zui-card-body flow">
          <p class="message">${esc(r.message)}</p>
          <p class="zui-text--1">${link(r.url)}</p>
          <details class="zui-collapsible">
            <summary class="zui-collapsible-trigger">Details</summary>
            <div class="zui-collapsible-content">
              <dl class="meta zui-text--1">${meta.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
            </div>
          </details>
        </div>
      </article>`
  })

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Feedback${project ? ` · ${esc(project)}` : ''}</title>
  <link rel="stylesheet" href="${ZUI_CSS}">
  <style>
    main { max-inline-size: 60rem; margin-inline: auto; padding: var(--space-md); }
    .message { white-space: pre-wrap; font-size: var(--step-1); }
    .meta { display: grid; grid-template-columns: max-content 1fr; gap: var(--space-3xs) var(--space-sm); }
    .meta dt { font-weight: 600; }
    .meta dd, .meta a { overflow-wrap: anywhere; }
    .meta ol { padding-inline-start: 1.25em; }
  </style>
</head>
<body>
  <main class="flow">
    <h1 class="zui-text-4">Feedback</h1>
    <nav class="flex gap-xs flex-wrap" aria-label="Projects">${filters}</nav>
    ${cards.join('') || '<p class="zui-color-muted">No feedback yet.</p>'}
  </main>
</body>
</html>`

  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })
}
