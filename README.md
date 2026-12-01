# zed-feedback

A feedback button for all my sites, and one dashboard to read the feedback.

- `packages/widget`: `@mrmartineau/zed-feedback`, the `<zed-feedback>` web component.
- `apps/worker`: one Cloudflare Worker. It saves feedback to D1 and shows the dashboard.

## Use the widget

```sh
pnpm add @mrmartineau/zed-feedback
```

```html
<script type="module">import '@mrmartineau/zed-feedback'</script>

<zed-feedback
  project="bookmarks"
  endpoint="https://feedback.zander.wtf"
  user-email="ann@example.com"
  user-name="Ann"
></zed-feedback>
```

| Attribute | What it does |
| --- | --- |
| `project` | Required. Must be a key in `PROJECTS` in `apps/worker/wrangler.jsonc`. |
| `endpoint` | Required. The Worker URL. |
| `position` | `bottom-right` (default), `bottom-left`, `top-right`, `top-left`, or `inline` (stays where you put the tag). |
| `user-email`, `user-name` | Set these for signed-in users. Without `user-email`, the form shows optional name and email fields. |
| `label` | Button label for screen readers. Default: "Send feedback". |
| `prompt` | Text above the message box. Default: the `label`. |
| `button-class`, `popover-class`, `textarea-class`, `input-class`, `submit-class` | Replace the ZUI classes on that part. Use these on sites without ZUI. |

It also sends: the page URL, the referrer, the last 5 pages in the tab, the user agent, screen and window size, language and time zone. The Worker adds the country.

It fires a `zed-feedback:sent` event after a send.

### Styling

The widget does not include ZUI. It uses the ZUI classes, so the site's ZUI styles apply. ZUI variables (`--zui-btn-*`, `--zui-popover-*`) work as usual.

Every part also has its own class: `zed-feedback-button`, `zed-feedback-popover`, `zed-feedback-form`, `zed-feedback-field`, `zed-feedback-textarea`, `zed-feedback-input`, `zed-feedback-submit`, `zed-feedback-status`. The widget's own CSS has zero specificity, so any rule you write wins.

| Variable | Default |
| --- | --- |
| `--zed-feedback-inset` | `var(--space-md, 1rem)`: distance from the window edge |
| `--zed-feedback-z` | `var(--z-5, 5000)` |
| `--zed-feedback-width` | `min(22rem, calc(100vw - 2rem))` |
| `--zed-feedback-gap` | `var(--space-sm, 0.75rem)`: space between form fields |
| `--zed-feedback-offset` | `var(--space-3xs, 0.25rem)`: space between button and popover |
| `--zed-feedback-popover-area` | depends on `position` (a CSS `position-area` value) |

### Framework notes

- **Astro, Svelte, Solid:** import it in a client script, then use the tag.
- **React 19:** works. For TypeScript, add this once:
  ```ts
  declare module 'react' {
    namespace JSX {
      interface IntrinsicElements {
        'zed-feedback': React.HTMLAttributes<HTMLElement> & Record<string, string | undefined>
      }
    }
  }
  ```
- **Vue:** tell Vue the tag is a custom element: `compilerOptions: { isCustomElement: (tag) => tag === 'zed-feedback' }` in the Vue plugin options.

## Set up the Worker

```sh
pnpm install
cd apps/worker
pnpm wrangler d1 create zed-feedback   # paste the id into wrangler.jsonc
```

1. In `wrangler.jsonc`, add each project to `PROJECTS` with the sites that may send feedback for it.
2. Deploy: `pnpm deploy` (runs the D1 migrations, then deploys).
3. Lock the dashboard with Cloudflare Access:
   - Zero Trust → Access → Applications → Add → Self-hosted.
   - Domain: the Worker's domain, path empty (the whole site). Policy: allow your email.
   - Add a second self-hosted application for the path `api/feedback` with a **Bypass** policy (Include: Everyone), so sites can still send feedback.
   - Copy the app's **AUD tag** into `ACCESS_AUD`, and your team name into `ACCESS_TEAM`. Deploy again.

The Worker also checks the Access token itself. If `ACCESS_TEAM` or `ACCESS_AUD` is empty, the dashboard stays locked.

## Develop

```sh
cp apps/worker/.dev.vars.example apps/worker/.dev.vars   # skips Access locally
pnpm --filter worker db:migrate:local
pnpm dev:worker                                          # http://localhost:8787
pnpm --filter @mrmartineau/zed-feedback demo             # http://localhost:4321/demo.html
pnpm test
```
