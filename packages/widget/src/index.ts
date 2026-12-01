/**
 * <zed-feedback> — a feedback button + popover that posts to the zed-feedback Worker.
 *
 * Renders in the light DOM with ZUI classes, so the page's ZUI styles apply.
 * Every part also has a stable `zed-feedback-*` class, and the `*-class`
 * attributes replace the ZUI classes for sites without ZUI.
 */

const PAGES_KEY = 'zed-feedback:pages'
const MAX_PAGES = 5
const MAX_MESSAGE = 5000

// Phosphor "chat-circle-dots" (regular)
const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="1.25em" height="1.25em" fill="currentColor" aria-hidden="true"><path d="M140,128a12,12,0,1,1-12-12A12,12,0,0,1,140,128ZM84,116a12,12,0,1,0,12,12A12,12,0,0,0,84,116Zm88,0a12,12,0,1,0,12,12A12,12,0,0,0,172,116Zm60,12A104,104,0,0,1,79.12,219.82L45.07,231.17a16,16,0,0,1-20.24-20.24l11.35-34.05A104,104,0,1,1,232,128Zm-16,0A88,88,0,1,0,51.81,172.06a8,8,0,0,1,.66,6.54L40,216,77.4,203.53a7.85,7.85,0,0,1,2.53-.42,8,8,0,0,1,4,1.08A88,88,0,0,0,216,128Z"/></svg>`

// Unlayered so it beats ZUI's layered rules; wrapped in :where() so it has
// zero specificity and any rule (or variable) the site writes beats it.
const STYLES = `
:where(zed-feedback) {
  display: inline-block;
}
:where(zed-feedback:not([position="inline"])) {
  position: fixed;
  z-index: var(--zed-feedback-z, var(--z-5, 5000));
  inset-block-end: var(--zed-feedback-inset, var(--space-md, 1rem));
  inset-inline-end: var(--zed-feedback-inset, var(--space-md, 1rem));
}
:where(zed-feedback[position^="top"]) {
  inset-block: var(--zed-feedback-inset, var(--space-md, 1rem)) auto;
}
:where(zed-feedback[position$="left"]) {
  inset-inline: var(--zed-feedback-inset, var(--space-md, 1rem)) auto;
}
:where(.zed-feedback-popover) {
  inline-size: var(--zed-feedback-width, min(22rem, calc(100vw - 2rem)));
  margin: var(--zed-feedback-offset, var(--space-3xs, 0.25rem));
  position-area: var(--zed-feedback-popover-area, block-end span-inline-end);
  position-try-fallbacks: flip-block, flip-inline;
}
:where(zed-feedback[position="bottom-right"], zed-feedback:not([position])) :where(.zed-feedback-popover) {
  position-area: var(--zed-feedback-popover-area, block-start span-inline-start);
}
:where(zed-feedback[position="bottom-left"]) :where(.zed-feedback-popover) {
  position-area: var(--zed-feedback-popover-area, block-start span-inline-end);
}
:where(zed-feedback[position="top-right"]) :where(.zed-feedback-popover) {
  position-area: var(--zed-feedback-popover-area, block-end span-inline-start);
}
:where(zed-feedback[position="top-left"]) :where(.zed-feedback-popover) {
  position-area: var(--zed-feedback-popover-area, block-end span-inline-end);
}
:where(.zed-feedback-form) {
  display: flex;
  flex-direction: column;
  gap: var(--zed-feedback-gap, var(--space-sm, 0.75rem));
}
:where(.zed-feedback-field) {
  display: flex;
  flex-direction: column;
  gap: var(--space-3xs, 0.25rem);
}
:where(.zed-feedback-status:empty) {
  display: none;
}
`

/** Remember the last few pages in this tab, newest last. */
const recordPage = (): string[] => {
  try {
    const pages: string[] = JSON.parse(sessionStorage.getItem(PAGES_KEY) ?? '[]')
    if (pages.at(-1) !== location.href) pages.push(location.href)
    const trimmed = pages.slice(-MAX_PAGES)
    sessionStorage.setItem(PAGES_KEY, JSON.stringify(trimmed))
    return trimmed
  } catch {
    // ponytail: sessionStorage can throw (private mode, blocked storage); the trail is a nice-to-have
    return [location.href]
  }
}

let count = 0

// SSR (Astro frontmatter, Next) imports this on the server, where HTMLElement does not exist.
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement

export class ZedFeedback extends Base {
  static observedAttributes = ['user-email']

  #form?: HTMLFormElement

  connectedCallback() {
    recordPage()
    if (this.#form) return
    injectStyles()
    this.#render()
  }

  attributeChangedCallback() {
    this.#syncIdentity()
  }

  #cls(attr: string, zui: string, own: string) {
    return `${this.getAttribute(attr) ?? zui} ${own}`
  }

  #render() {
    const id = `zed-feedback-${++count}`
    const anchor = `--${id}`
    const label = this.getAttribute('label') ?? 'Send feedback'
    const input = (extra: string) =>
      this.#cls(`${extra}-class`, `zui-${extra}`, `zed-feedback-${extra}`)

    this.innerHTML = `
      <button type="button" popovertarget="${id}">${ICON}</button>
      <div id="${id}" popover="auto">
        <form class="zed-feedback-form">
          <div class="zui-field zed-feedback-field">
            <label class="zui-label" for="${id}-message"></label>
            <textarea id="${id}-message" name="message" rows="4" required maxlength="${MAX_MESSAGE}"></textarea>
          </div>
          <div class="zui-field zed-feedback-field" data-identity>
            <label class="zui-label" for="${id}-name">Name (optional)</label>
            <input id="${id}-name" name="name" type="text" autocomplete="name" maxlength="200">
          </div>
          <div class="zui-field zed-feedback-field" data-identity>
            <label class="zui-label" for="${id}-email">Email (optional)</label>
            <input id="${id}-email" name="email" type="email" autocomplete="email" maxlength="320">
          </div>
          <button type="submit"></button>
          <p class="zed-feedback-status" role="status"></p>
        </form>
      </div>`

    const [button, popover] = [this.firstElementChild, this.lastElementChild] as HTMLElement[]
    const form = popover.querySelector('form')!
    button.className = this.#cls('button-class', 'zui-button zui-button-icon', 'zed-feedback-button')
    button.setAttribute('aria-label', label)
    button.style.setProperty('anchor-name', anchor)
    popover.className = this.#cls('popover-class', 'zui-popover', 'zed-feedback-popover')
    popover.style.setProperty('position-anchor', anchor)
    form.querySelector('label')!.textContent = this.getAttribute('prompt') ?? label
    form.querySelector('textarea')!.className = input('textarea')
    for (const el of form.querySelectorAll('input')) el.className = input('input')
    const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!
    submit.className = this.#cls('submit-class', 'zui-button', 'zed-feedback-submit')
    submit.textContent = 'Send'

    form.addEventListener('submit', (event) => {
      event.preventDefault()
      this.#send(form, submit)
    })
    this.#form = form
    this.#syncIdentity()
  }

  /** Signed-in users pass `user-email`; everyone else may type a name and email. */
  #syncIdentity() {
    const signedIn = this.hasAttribute('user-email')
    for (const el of this.#form?.querySelectorAll<HTMLElement>('[data-identity]') ?? []) {
      el.hidden = signedIn
    }
  }

  async #send(form: HTMLFormElement, submit: HTMLButtonElement) {
    const endpoint = this.getAttribute('endpoint')
    const project = this.getAttribute('project')
    const status = form.querySelector('[role=status]')!
    if (!endpoint || !project) {
      status.textContent = 'Feedback is not set up: endpoint and project are required.'
      return
    }

    const data = new FormData(form)
    const signedIn = this.hasAttribute('user-email')
    const payload = {
      project,
      message: String(data.get('message') ?? ''),
      name: signedIn ? this.getAttribute('user-name') : String(data.get('name') ?? ''),
      email: signedIn ? this.getAttribute('user-email') : String(data.get('email') ?? ''),
      url: location.href,
      referrer: document.referrer,
      pages: recordPage(),
      userAgent: navigator.userAgent,
      screen: `${screen.width}x${screen.height}`,
      viewport: `${innerWidth}x${innerHeight}`,
      language: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }

    submit.disabled = true
    status.textContent = 'Sending…'
    try {
      const res = await fetch(new URL('/api/feedback', endpoint), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(await res.text())
      form.reset()
      status.textContent = 'Thanks! We got your feedback.'
      this.dispatchEvent(new CustomEvent('zed-feedback:sent', { bubbles: true }))
    } catch {
      status.textContent = 'Sorry, that did not send. Please try again.'
    } finally {
      submit.disabled = false
    }
  }
}

const injectStyles = () => {
  if (document.getElementById('zed-feedback-styles')) return
  const style = document.createElement('style')
  style.id = 'zed-feedback-styles'
  style.textContent = STYLES
  document.head.append(style)
}

if (typeof customElements !== 'undefined' && !customElements.get('zed-feedback')) {
  customElements.define('zed-feedback', ZedFeedback)
}

declare global {
  interface HTMLElementTagNameMap {
    'zed-feedback': ZedFeedback
  }
}
