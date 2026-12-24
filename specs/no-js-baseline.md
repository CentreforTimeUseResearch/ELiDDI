# ELiDDI no-JavaScript baseline test plan

## Application Overview

Covers the no-JS shell of the ELiDDI frontend (ADR 0010 Decision 1): a heading, an explanation paragraph and one link to the plain-HTML diary served by ELiDDI_backend (out of scope, not running at :5000; never followed for real). Servers: A = http://localhost:5198/ (study with backend_url; link rendered; the 'no-js' project baseURL). B = http://localhost:5199/ (no backend_url; empty <el-dynamic-timeline>). All scenarios start fresh (new context, empty storage) and are independent. Files go in e2e/no-js/. Default project has JavaScript disabled; scenarios needing JS say test.use({ javaScriptEnabled: true }). Observed on A without JS: html lang=en, body class no-js, title 'ELiDDI - Time Use Diary', accessibility tree is main > h1 'Time use diary', paragraph 'This diary works best with JavaScript turned on. If you cannot use JavaScript, you can fill in a simpler version of the diary instead.', paragraph > link 'Open the simpler version of the diary' href http://localhost:5000/diary?site=http%3A%2F%2Flocalhost%3A5198%2F. Requests: document, /src/style.css, /ctur-logo.svg only (dev server). Out of scope here (unit-tested in scripts/lib/generateNoJs.test.js, same empty mount point as server B): generateHtmlFallback false, server_accounts true, day_restriction mode other than 'any', missing SITE_URL. No browser scenarios for them.

## Test Scenarios

### 1. No-JS shell content and semantics (server A)

**Seed:** `e2e/seed.spec.ts`

#### 1.1. Shell shows heading, explanation and exactly one link

**File:** `e2e/no-js/content.spec.ts`

**Steps:**

1. Viewport 1280x800, JS disabled, server A. Go to /.

   - expect: One h1 with text 'Time use diary' (inside main, in a header)
   - expect: Paragraph with the noJs.fallback.text sentence is visible
   - expect: Exactly one link on the page, named 'Open the simpler version of the diary'
   - expect: Text matches src/i18n/en.js noJs.heading, noJs.fallback.text, noJs.fallback.link

2. Read the link href attribute and parse it with new URL().

   - expect: origin is http://localhost:5000, pathname /diary
   - expect: searchParams.get('site') is http://localhost:5198/
   - expect: raw href contains site=http%3A%2F%2Flocalhost%3A5198%2F (fully encoded)
   - expect: No target=\_blank, so it opens in the same tab

3. Assert there are no buttons, inputs, forms or dialogs visible.

   - expect: Nothing interactive other than the single link; no leftover JS-layer markup such as nav bar or onboarding

#### 1.2. Page-level semantics

**File:** `e2e/no-js/semantics.spec.ts`

**Steps:**

1. Viewport 1280x800, JS disabled, server A. Go to /.

   - expect: html lang is 'en'
   - expect: Document title is non-empty (currently 'ELiDDI - Time Use Diary')
   - expect: body has class no-js
   - expect: Viewport meta is width=device-width

2. Take the body ARIA snapshot.

   - expect: Matches: main > heading 'Time use diary' level 1, paragraph, paragraph containing the link
   - expect: Exactly one h1, no skipped levels, one main landmark
   - expect: Hidden svg defs (aria-hidden) and templates are not exposed
   - expect: Content is readable with no JS: all text is present in the raw HTML (fetch with request context and check the same strings)

#### 1.3. Keyboard: link is first tab stop and Enter follows it

**File:** `e2e/no-js/keyboard.spec.ts`

**Steps:**

1. Viewport 1280x800, JS disabled, server A. Go to /. Press Tab once.

   - expect: The link has focus (it is the first and only tab stop)
   - expect: The focused link has a visible focus indicator (matches :focus-visible)

2. Press Tab again, then Shift+Tab.

   - expect: Focus leaves the page then returns to the link; no keyboard trap, no other focusable element

3. Before pressing Enter, page.route('http://localhost:5000/\*\*') and fulfil with a 200 text/html body '<title>backend stub</title>'. Focus the link and press Enter.

   - expect: Exactly one request to http://localhost:5000/diary?site=http%3A%2F%2Flocalhost%3A5198%2F
   - expect: Page URL becomes that address and shows the stub

#### 1.4. Clicking the link requests the backend diary

**File:** `e2e/no-js/navigate.spec.ts`

**Steps:**

1. JS disabled, server A. Register page.route for http://localhost:5000/\*\* that records request.url() and fulfils 200 HTML. Go to /, click the link by role and name.

   - expect: Recorded URL is exactly http://localhost:5000/diary?site=http%3A%2F%2Flocalhost%3A5198%2F
   - expect: Method GET; the page navigates to it
   - expect: The real backend is never contacted (no unrouted requests to :5000)

2. Press browser back.

   - expect: The shell is shown again with heading and link intact

### 2. Layout and zoom (server A)

**Seed:** `e2e/seed.spec.ts`

#### 2.1. Readable at desktop and 390px with no horizontal scroll

**File:** `e2e/no-js/layout.spec.ts`

**Steps:**

1. JS disabled, server A. Run at viewports 1280x800 and 390x844. Go to /.

   - expect: Heading, paragraph and link are inside the viewport and not clipped
   - expect: document.documentElement.scrollWidth <= clientWidth (no horizontal scroll) at both sizes
   - expect: At 390px the link is fully on screen and wraps rather than overflowing

2. Check text colour contrast and computed font size of paragraph and link at both sizes.

   - expect: Body text font size is at least 16px; text contrast meets WCAG AA 4.5:1 (link vs background included)

#### 2.2. Text zoom to 200 percent keeps content usable

**File:** `e2e/no-js/zoom.spec.ts`

**Steps:**

1. JS disabled, server A, viewport 390x844. Go to /. Set html font-size to 200% via page.addStyleTag, or use a 195x422 viewport to emulate 200 percent zoom reflow.

   - expect: All text still visible, nothing overlaps or is cut off
   - expect: No horizontal scroll (reflow at 320 CSS px equivalent)
   - expect: Link remains reachable and clickable

### 3. Enhancement and script failure (server A)

**Seed:** `e2e/seed.spec.ts`

#### 3.1. With JS on the shell is replaced by the diary

**File:** `e2e/no-js/enhancement.spec.ts`

**Steps:**

1. Uses test.use({ javaScriptEnabled: true }). Viewport 1280x800, server A. Go to /, wait for el-nav-bar to appear.

   - expect: body class no longer contains no-js (class is empty)
   - expect: The h1 'Time use diary' and the 'Open the simpler version of the diary' link are gone (count 0)
   - expect: el-nav-bar and the timelines are rendered inside el-dynamic-timeline
   - expect: No request is made to http://localhost:5000

#### 3.2. Script failure leaves the link visible and working

**File:** `e2e/no-js/script-failure.spec.ts`

**Steps:**

1. Uses test.use({ javaScriptEnabled: true }). Viewport 390x844, server A. Before goto, page.route('\*_/_') aborting every request whose resourceType is 'script' (module script fails to load). Go to /, wait 1s.

   - expect: body keeps class no-js
   - expect: h1 and the link are visible; exactly one link
   - expect: Layout has no horizontal scroll

2. Stub http://localhost:5000/\*\* with page.route and click the link.

   - expect: Request goes to http://localhost:5000/diary?site=http%3A%2F%2Flocalhost%3A5198%2F (so a failed script is not a dead end, unlike a <noscript> block which would not cover this case)

#### 3.3. No console errors or failed own requests in the no-JS page

**File:** `e2e/no-js/health.spec.ts`

**Steps:**

1. JS disabled, server A. Attach listeners for console, pageerror, requestfailed and response before go to /. Wait for load.

   - expect: No console messages of type error or warning
   - expect: No requestfailed events
   - expect: Every response for same-origin URLs (document, style.css, logo) has status below 400
   - expect: Only requests are to localhost:5198 (no third-party hosts, no backend contact on load)

### 4. No-backend variant (server B)

**Seed:** `e2e/seed.spec.ts`

#### 4.1. Without a backend_url the no-JS page has no content (gap)

**File:** `e2e/no-js/no-backend.spec.ts`

**Steps:**

1. Uses explicit URL http://localhost:5199/ (override baseURL). JS disabled, viewports 1280x800 and 390x844. Go to /.

   - expect: Raw HTML contains an empty <el-dynamic-timeline></el-dynamic-timeline>
   - expect: ARIA snapshot of body is just 'main' with no heading, paragraph or link
   - expect: No visible text and no links; document title and lang=en are still present
   - expect: No console errors, no failed requests, no horizontal scroll

2. Press Tab.

   - expect: Nothing receives focus

3. Record the result as the current accepted behaviour; see Findings 1.

   - expect: Test asserts the empty state so any future message (for example a noscript explanation) changes it deliberately

#### 4.2. No-backend variant: JS on still renders the diary

**File:** `e2e/no-js/no-backend-enhancement.spec.ts`

**Steps:**

1. Uses test.use({ javaScriptEnabled: true }) and http://localhost:5199/. Go to /.

   - expect: el-nav-bar renders, body loses no-js
   - expect: No shell link or h1 'Time use diary' at any time

## Findings

Recorded by the planner while exploring (server A = :5198 with a backend, server B = :5199 without). Verified by me: finding 2's dead CSS (`.gridRow` is in `src/style.css` only, not in `index.html`).

1. **Blank page without a backend (gap).** On server B with JavaScript off, the page is an empty `<el-dynamic-timeline>`: no message, no link, no `<noscript>` text, nothing focusable. A Respondent without JS is at a dead end. The same holds for every variant that yields the empty mount point: `generateHtmlFallback: false`, `server_accounts: true`, a `day_restriction` mode other than `any`, and a missing `SITE_URL`. Suggestion: say in those cases that the diary needs JavaScript. Scenario 4.1 asserts the current empty state, so a fix will fail it on purpose.
2. **No spacing around the shell text.** At 390px the h1 and link start at x=0, flush with the screen edge. The `.no-js` rules in `src/style.css` style only the old 7-column form (`.gridRow`, `label`, `legend`), which no longer exists now the backend serves the form: dead CSS. Scenario 2.1 may need an assertion on side padding.
3. **Small link target.** The one control that matters is about 22px high (265px wide), below the 44px touch target usually recommended. Not asserted as a failure.
4. **Generic document title.** `ELiDDI - Time Use Diary` is the same for the shell and the real diary and does not use `noJs.heading`. Low severity.
5. **Wasted request.** The no-JS shell fetches `/ctur-logo.svg` and carries hidden SVG defs and templates, but shows no image.
6. **Out of scope here.** The backend's own diary and the real link target (`:5000` is not running); the plan stubs it with `page.route` and asserts only the requested URL. Only English is exercised; other languages are covered by unit tests.
7. Tooling: the Playwright MCP backend dropped twice during exploration and needed `planner_setup_page` again.

## Status after writing the specs (#391)

Specs are in `e2e/no-js/`, one file per plan file. Filed from the findings: #389 (finding 1, blank page) and #390 (findings 2 to 5, plus 8 and 9 below).

- Server A is a second dev server started by `playwright.config.ts` (vite directly, with `ACTIONS_ENV` carrying `backend_url` and `SITE_URL`), because `dev:local` always removes `backend_url`. The `no-js` project's `baseURL` points at it; specs for the no-backend variant use `http://localhost:5199` explicitly.
- Scenario 4.1 asserts today's empty page on purpose (#389). The layout padding check and the contrast check are `test.fixme` (#390).
- Plan scenario 3.3 also asserts the backend is not contacted on load.
- Zoom (2.2) sets the root font size with `evaluate`, because `addStyleTag` hangs with JavaScript off.

New findings from the run:

8. **Contrast fails AA.** The shell text is ink on `background: grey` in `src/style.css`: 4.26:1 (4.5:1 needed). The default blue link on grey is lower.
9. **Blank for 2.25s.** `body { opacity: 0; animation: fadeIn 3s forwards }` hides the whole page for the first 2.25s so a JS Respondent never sees the shell (commit 239b3cc); a Respondent without JS waits the same time for the only content there is, and `prefers-reduced-motion` is ignored.

## Status after #390

Findings 2, 3, 8 and 9 are fixed (#390): the dead `.no-js` form CSS is gone; the shell has a 40rem column with padding, a white background (the JS diary keeps its grey) and a 44px-high link; the 3s `body` fade-in is removed. The padding, contrast and link-size checks in `layout.spec.ts` are passing tests, and `content.spec.ts` asserts the page is visible straight away.

Left as they are, with reasons:

- **4, document title:** the title names the site, and the shell and the diary are the same site.
- **5, the logo request:** `/ctur-logo.svg` is the favicon, not an image the shell fails to show; the hidden SVG defs and templates are what the JS layer uses. Nothing is wasted.
- A JS Respondent may now glimpse the shell between the HTML arriving and the app's module script running (the fade-in hid that). Not yet judged to be a problem; if it is, the answer is something driven by the `no-js` class rather than a timer.

## Status after #389

Finding 1 (blank page) is fixed: with no link to offer, the shell is a `<noscript>` holding the heading and `noJs.needsJavascript.text`. Scenario 4.1 now asserts the message instead of the empty page, and 4.2 asserts the `<noscript>` is gone when JS renders.

- `<noscript>`, not an in-page paragraph: most studies have no backend, so this is the page nearly every Respondent gets, and "needs JavaScript" must not flash up for those who have it.
- The cost: the message does not show where JavaScript is on but the app's script fails to load (the link variant does, because it is in the page). Deliberate; not covered by a spec.
- Playwright text locators skip `<noscript>`; the spec reads `noscript p` with `innerText`.
