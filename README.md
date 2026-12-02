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
2. In `wrangler.jsonc`, set `routes` to a custom domain on a zone in your Cloudflare account (here `feedback.zander.wtf`). Access path rules need a real zone, and `workers.dev` is not one.
3. Deploy: `pnpm deploy` (runs the D1 migrations, then deploys).
4. Do the two Access steps below. Then deploy again.

### Access app 1: lock the whole site

1. Zero Trust → **Access controls** → **Applications** → **Create new application** → **Self-hosted and private**.
2. **Add public hostname**: Subdomain `feedback`, Domain `zander.wtf`, Path empty.
3. **Access policies**: create a policy. Action **Allow**, Include → **Emails** → your email.
4. **Create**.
5. Put your team name (the `<team>` in `<team>.cloudflareaccess.com`) in `ACCESS_TEAM`, and the app's **Application Audience (AUD) Tag** (on the app's **Overview** tab) in `ACCESS_AUD`.

These two values are not secrets. Both show in the public login redirect. It is safe to commit them. The Worker checks the signature on the Access token, and only Cloudflare can make that signature.

### Access app 2: open the feedback API

Sites must post feedback without a login. A second app for only that path does this. Cloudflare uses the app with the most specific path.

1. Zero Trust → **Access controls** → **Applications** → **Create new application** → **Self-hosted and private**.
2. **Application name**: `zed-feedback API`.
3. **Add public hostname**: Subdomain `feedback`, Domain `zander.wtf`, Path `api/feedback`.
4. **Access policies** → **Create new policy**:
   - Policy name: `Everyone`
   - Action: **Bypass**
   - Include: Selector **Everyone**
5. Save the policy, select it for the app, then **Create**.

Check it. This must print `204` and an `access-control-allow-origin` line, not a `302` or `400`:

```sh
curl -si -X OPTIONS https://feedback.zander.wtf/api/feedback \
  -H 'origin: https://rapid-reports.zander.wtf' | grep -iE '^HTTP|allow-origin'
```

Bypass turns off Access for that path only. The API keeps its own guards: the project and site list, the rate limit, and the length checks.

The dashboard is at `https://feedback.zander.wtf/`. The Worker also checks the Access token itself. If `ACCESS_TEAM` or `ACCESS_AUD` is empty or wrong, the dashboard stays locked.

## Develop

```sh
cp apps/worker/.dev.vars.example apps/worker/.dev.vars   # skips Access locally
pnpm --filter worker db:migrate:local
pnpm dev:worker                                          # http://localhost:8787
pnpm --filter @mrmartineau/zed-feedback demo             # http://localhost:4321/demo.html
pnpm test
```
