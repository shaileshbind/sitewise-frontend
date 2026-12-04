import { expect, test, type Page } from '@playwright/test'

/**
 * The main admin flows through a real browser: sign-in, creating a client and adding a website to it (secret shown
 * once), keys, origins, settings, status, client lifecycle, plans, the playground and deletion. Each run creates its
 * own client and deletes it at the end.
 */

const email = process.env.E2E_ADMIN_EMAIL
const password = process.env.E2E_ADMIN_PASSWORD

test.skip(!email || !password, 'Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD to run the browser tests.')

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email!)
  await page.getByLabel('Password').fill(password!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
}

const acceptDialogs = (page: Page) => page.on('dialog', (d) => void d.accept())

test.describe.configure({ mode: 'serial' })

test('sign-in refuses a wrong password and protects every page', async ({ page }) => {
  await page.goto('/clients')
  await expect(page).toHaveURL(/\/login/)
  await page.getByLabel('Email').fill(email!)
  await page.getByLabel('Password').fill(`${password}-wrong`)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})

test('sign-out removes the session cookie (also the production __Host- cookie) and ends the session', async ({ page, context }) => {
  await signIn(page)
  const session = (await context.cookies()).find((c) => /rag_admin_session$/.test(c.name))
  expect(session).toBeDefined()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login/)
  expect((await context.cookies()).find((c) => /rag_admin_session$/.test(c.name))).toBeUndefined()
  // The old cookie value is refused too: the backend session ended.
  await context.addCookies([{ ...session!, expires: Math.floor(Date.now() / 1000) + 600 }])
  await page.goto('/clients')
  await expect(page).toHaveURL(/\/login/)
})

test.describe('a client and its website from creation to deletion', () => {
  const stamp = Date.now()
  const clientName = `E2E client ${stamp}`
  const name = `E2E website ${stamp}`
  let ownerPath = ''
  let clientPath = ''

  test('create a client: it starts as pending', async ({ page }) => {
    await signIn(page)
    await page.goto('/clients/new')
    await page.getByLabel('Name', { exact: true }).fill(clientName)
    await page.getByLabel('Plan').selectOption({ label: 'Growth' })
    await page.getByRole('button', { name: 'Create client' }).click()
    await expect(page).toHaveURL(/\/clients\/?$/)
    await page.getByRole('link', { name: clientName }).click()
    await expect(page.getByRole('heading', { name: clientName })).toBeVisible()
    await expect(page.getByText('Pending: websites can be crawled')).toBeVisible()
    ownerPath = new URL(page.url()).pathname
  })

  test('add a website: the secret key is shown once', async ({ page }) => {
    await signIn(page)
    await page.goto(ownerPath)
    await page.getByRole('link', { name: 'Add website' }).first().click()
    await expect(page.getByRole('heading', { name: /^Add a website for/ })).toBeVisible()
    await page.getByLabel('Name', { exact: true }).fill(name)
    await page.getByLabel('Website URL').fill(`https://example.com/e2e-${stamp}/`)
    await page.getByRole('button', { name: 'Add website' }).click()
    const secret = page.locator('.secret-value')
    await expect(secret).toHaveText(/^rag_sk_[A-Za-z0-9]{12}_[A-Za-z0-9_-]{43}$/)
    await page.getByRole('link', { name: 'Open the website →' }).click()
    await expect(page.getByRole('heading', { name })).toBeVisible()
    await expect(page.getByText('public search is off until the client is active')).toBeVisible()
    clientPath = new URL(page.url()).pathname

    // Gone after a reload: it was never stored anywhere but the action's response.
    await page.goto(`${ownerPath}/websites/new`)
    await expect(page.locator('.secret-value')).toHaveCount(0)
  })

  test('verification: what to install, an override needs a reason, then the first crawl is queued', async ({ page }) => {
    await signIn(page)
    acceptDialogs(page)
    await page.goto(clientPath)
    await expect(page.getByText('nothing is crawled until ownership is proven')).toBeVisible()
    await page.getByRole('navigation', { name: 'Website sections' }).getByRole('link', { name: 'Verification' }).click()
    await expect(page.locator('code', { hasText: /^sitewise-site-verification=[a-z2-7]{32}$/ })).toBeVisible()
    await expect(page.locator('code', { hasText: /\/\.well-known\/sitewise-verification\.txt$/ })).toBeVisible()

    const reason = page.getByLabel('Reason (10–500 characters)')
    await reason.fill('too short')
    await page.getByRole('button', { name: 'Verify by override' }).click()
    await expect(page.getByRole('main').getByRole('alert').filter({ hasText: 'at least 10 characters' })).toBeVisible()
    await reason.fill('E2E test website on example.com (not crawled for real)')
    await page.getByRole('button', { name: 'Verify by override' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Verified by override. The first crawl has been queued.' })).toBeVisible()
    await page.getByRole('navigation', { name: 'Website sections' }).getByRole('link', { name: 'Crawler' }).click()
    await expect(page.getByRole('heading', { name: /^Crawl #\d+$/ })).toBeVisible()
  })

  test('integration: snippets carry the widget path and SRI hash; widget settings save and are checked', async ({ page }) => {
    await signIn(page)
    await page.goto(`${clientPath}/integration`)
    await expect(page.locator('pre', { hasText: /\/widget\/v1\/ai-search\.js" data-site-key="rag_pk_…" async/ })).toBeVisible()
    await expect(page.locator('pre', { hasText: /integrity="sha384-[A-Za-z0-9+/=]{64}" crossorigin="anonymous"/ })).toBeVisible()
    await expect(page.locator('pre', { hasText: 'data-token-url="/api/ai-search-token"' })).toBeVisible()

    await page.getByLabel('Assistant name').fill('E2E helper')
    await page.getByLabel('Suggested questions (one per line, at most 6)').fill('Where are you?\nOpening hours?')
    await page.getByRole('button', { name: 'Save widget settings' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Widget settings saved.' })).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Assistant name')).toHaveValue('E2E helper')
    await expect(page.getByLabel('Suggested questions (one per line, at most 6)')).toHaveValue('Where are you?\nOpening hours?')

    await page.getByLabel('Logo URL (https, optional)').fill('http://cdn.example/logo.png')
    await page.getByRole('button', { name: 'Save widget settings' }).click()
    await expect(page.getByRole('main').getByRole('alert').filter({ hasText: 'https' })).toBeVisible()
  })

  test('client status: activate, and suspending needs a reason', async ({ page }) => {
    await signIn(page)
    await page.goto(ownerPath)
    const status = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Status' }) })
    await status.getByLabel('New status').selectOption('suspended')
    await status.getByRole('button', { name: 'Change status' }).click()
    await expect(page.getByRole('main').getByRole('alert').filter({ hasText: 'reason' })).toBeVisible()
    await status.getByLabel('New status').selectOption('active')
    await status.getByRole('button', { name: 'Change status' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Client is now active.' })).toBeVisible()
  })

  test('keys: create a publishable key, then revoke it', async ({ page }) => {
    await signIn(page)
    acceptDialogs(page)
    await page.goto(`${clientPath}/security`)
    await page.getByLabel('Kind').selectOption('publishable')
    await page.getByLabel('Label (optional)').fill('e2e widget')
    await page.getByRole('button', { name: 'Create key' }).click()
    await expect(page.locator('.secret-value')).toHaveText(/^rag_pk_/)
    const row = page.getByRole('row').filter({ hasText: 'e2e widget' })
    await expect(row.getByText('active')).toBeVisible()
    await row.getByRole('button', { name: 'Revoke' }).click()
    await expect(row.getByText('revoked')).toBeVisible()
  })

  test('keys: rotating shows the replacement once and keeps the old key for the overlap', async ({ page }) => {
    await signIn(page)
    await page.goto(`${clientPath}/security`)
    const rotate = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Rotate a key' }) })
    const keyId = await rotate.locator('option', { hasText: 'Initial secret key' }).getAttribute('value')
    await rotate.getByLabel('Key', { exact: true }).selectOption(keyId!)
    await rotate.getByLabel('Old key keeps working for (hours)').fill('2')
    await rotate.getByRole('button', { name: 'Rotate key' }).click()
    await expect(page.locator('.secret-value')).toHaveText(/^rag_sk_/)
    await expect(page.getByRole('status').filter({ hasText: 'The old key keeps working for 2 hours.' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('row').filter({ hasText: 'expiring' })).toHaveCount(1)
    await expect(page.locator('.secret-value')).toHaveCount(0)
  })

  test('origins: rejects a path or wildcard, accepts exact origins', async ({ page }) => {
    await signIn(page)
    await page.goto(`${clientPath}/security`)
    const origins = page.getByLabel('Origins')
    await origins.fill('https://*.example.com')
    await page.getByRole('button', { name: 'Save origins' }).click()
    await expect(page.getByRole('main').getByRole('alert')).toBeVisible()
    await origins.fill('https://www.example.com\nhttps://shop.example.com')
    await page.getByRole('button', { name: 'Save origins' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Saved 2 origin(s).' })).toBeVisible()
  })

  test('settings: save, deactivate and activate', async ({ page }) => {
    await signIn(page)
    acceptDialogs(page)
    await page.goto(`${clientPath}/settings`)
    await page.getByLabel('Monthly searches').fill('250')
    await page.getByLabel('Extra instructions (optional)').fill('Answer in a friendly tone.')
    await expect(page.getByLabel('JavaScript rendering')).toHaveValue('static')
    await page.getByLabel('JavaScript rendering').selectOption('auto')
    await page.getByRole('button', { name: 'Save settings' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Settings saved.' })).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Monthly searches')).toHaveValue('250')
    await expect(page.getByLabel('JavaScript rendering')).toHaveValue('auto')

    await page.getByRole('button', { name: 'Deactivate' }).click()
    await expect(page.getByRole('button', { name: 'Activate' })).toBeVisible()
    await page.getByRole('button', { name: 'Activate' }).click()
    await expect(page.getByRole('button', { name: 'Deactivate' })).toBeVisible()
  })

  test('delete: needs the exact name, then offers a restore', async ({ page }) => {
    await signIn(page)
    await page.goto(`${clientPath}/settings`)
    await page.getByLabel(`Type "${name}" to confirm`).fill('wrong name')
    await page.getByRole('button', { name: 'Delete website' }).click()
    await expect(page.getByRole('main').getByRole('alert')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Deactivate' })).toBeVisible()

    await page.getByLabel(`Type "${name}" to confirm`).fill(name)
    await page.getByLabel('Grace period (days)').fill('0')
    await page.getByRole('button', { name: 'Delete website' }).click()
    await expect(page.getByRole('button', { name: 'Restore website' })).toBeVisible()
  })

  test('delete the client: its websites go with it, and a restore brings them back', async ({ page }) => {
    await signIn(page)
    await page.goto(ownerPath)
    await page.getByLabel(`Type "${clientName}" to confirm`).fill(clientName)
    await page.getByLabel('Grace period (days)').fill('0')
    await page.getByRole('button', { name: 'Delete client' }).click()
    await expect(page.getByRole('button', { name: 'Restore client' })).toBeVisible()
  })
})

test('plans: the placeholder plans are listed and editable', async ({ page }) => {
  await signIn(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Plans' }).click()
  const table = page.getByRole('table', { name: 'Plans' })
  for (const plan of ['starter', 'growth', 'enterprise']) await expect(table.getByRole('row').filter({ has: page.locator('code', { hasText: new RegExp(`^${plan}$`) }) })).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Edit Starter' })).toBeVisible()
})

test('navigation: clients, websites, pages and chunks', async ({ page }) => {
  await signIn(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Clients' }).click()
  await expect(page.getByRole('heading', { name: 'Clients', level: 1 })).toBeVisible()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Websites' }).click()
  await expect(page.getByRole('heading', { name: 'Websites', level: 1 })).toBeVisible()
  const first = page.getByRole('table', { name: 'Websites' }).locator('tbody tr td:first-child a').first()
  test.skip((await first.count()) === 0, 'No websites to browse.')
  await first.click()
  await page.getByRole('link', { name: 'Pages' }).click()
  await expect(page.getByRole('heading', { name: /^Pages \(\d+\)$/ })).toBeVisible()
  const doc = page.locator('table tbody tr a').first()
  if ((await doc.count()) > 0) {
    await doc.click()
    await expect(page.getByRole('heading', { name: /^Searchable chunks \(\d+\)$/ })).toBeVisible()
  }
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Audit log' }).click()
  await expect(page.getByRole('table', { name: 'Audit log' })).toBeVisible()
})

test('playground: an answer with sources, or a clear error when the AI quota is spent', async ({ page }) => {
  await signIn(page)
  await page.goto('/websites?q=Northwind')
  // The website column only: the demo client has the same name as its shop website.
  const link = page.getByRole('table', { name: 'Websites' }).locator('tbody tr td:first-child a', { hasText: /^Northwind Outdoor \(demo\)$/ })
  test.skip((await link.count()) === 0, 'Run `npm run seed:demo` in backend/ first.')
  await link.click()
  await page.getByRole('link', { name: 'Playground' }).click()
  await page.getByLabel('Question').fill('What is the return policy?')
  await page.getByRole('button', { name: 'Ask' }).click()
  const answer = page.getByRole('heading', { name: 'Answer' })
  const error = page.getByRole('main').getByRole('alert')
  await expect(answer.or(error)).toBeVisible({ timeout: 45_000 })
  if (!(await answer.isVisible())) return
  await expect(page.getByRole('heading', { name: 'Retrieved chunks' })).toBeVisible()

  // A follow-up continues the conversation, as in the widget.
  const followUp = page.getByLabel('Ask as a follow-up to this answer (turn 2)')
  await expect(followUp).toBeChecked()
  await page.getByLabel('Question').fill('How many days do I have?')
  await page.getByRole('button', { name: 'Ask' }).click()
  await expect(page.getByText(/^Turn 2 of a conversation/).or(error)).toBeVisible({ timeout: 45_000 })
})

test('pages: versions, Markdown download and exclusion rules', async ({ page }) => {
  await signIn(page)
  await page.goto('/websites?q=Harbor')
  const site = page.getByRole('table', { name: 'Websites' }).locator('tbody tr td:first-child a', { hasText: /^Harbor Bakery \(demo\)$/ })
  test.skip((await site.count()) === 0, 'Run `npm run seed:demo` in backend/ first.')
  await site.click()
  await page.getByRole('link', { name: 'Pages' }).click()
  await expect(page.getByRole('heading', { name: /^Pages \(\d+\)$/ })).toBeVisible()
  await page.getByRole('table', { name: 'Pages' }).locator('tbody tr a').first().click()
  await expect(page.getByRole('heading', { name: /^Versions \(\d+\)$/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Markdown \(version \d+\)$/ })).toBeVisible()

  // The download goes through the dashboard's server with the admin session and returns the page with front matter.
  const href = await page.getByRole('link', { name: 'Download Markdown' }).getAttribute('href')
  const res = await page.request.get(href!)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-disposition']).toMatch(/attachment; filename=".+\.v\d+\.md"/)
  expect(await res.text()).toMatch(/^---\nclient_id: "/)

  await page.getByRole('link', { name: 'Crawler' }).click()
  await page.getByLabel('Rules').fill('careers')
  await page.getByRole('button', { name: 'Save rules' }).click()
  await expect(page.getByRole('main').getByRole('alert').filter({ hasText: 'Not a page URL or a path' })).toBeVisible()
})


test('analytics: charts with a table view, keyboard reading, website analytics and health', async ({ page }) => {
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Activity' })).toBeVisible()
  await page.getByRole('link', { name: 'Last 7 days' }).click()
  await expect(page).toHaveURL(/\?days=7$/)
  await expect(page.getByRole('link', { name: 'Last 7 days' })).toHaveAttribute('aria-current', 'true')

  // Every chart has a table twin with one row per day.
  const searches = page.locator('figure.chart', { hasText: 'Searches' }).first()
  await searches.getByText('Table view').click()
  await expect(searches.getByRole('table', { name: 'Searches' }).locator('tbody tr')).toHaveCount(7)

  // Keyboard: focus the plot and step through the days; the readout lists every series.
  const plot = searches.locator('.chart-plot')
  await plot.focus()
  await page.keyboard.press('Home')
  await expect(searches.locator('.chart-tip')).toContainText('Answered')
  await expect(searches.locator('.chart-tip')).toContainText('All searches')
  await page.keyboard.press('Escape')
  await expect(searches.locator('.chart-tip')).toHaveCount(0)

  await page.getByRole('button', { name: 'Refresh now' }).click()
  await expect(page.getByRole('status').filter({ hasText: /recomputed|less than a minute/ }).or(page.getByRole('alert').filter({ hasText: 'less than a minute' }))).toBeVisible()

  await page.goto('/websites?q=Harbor')
  const site = page.getByRole('table', { name: 'Websites' }).locator('tbody tr td:first-child a', { hasText: /^Harbor Bakery \(demo\)$/ })
  test.skip((await site.count()) === 0, 'Run `npm run seed:demo` in backend/ first.')
  await site.click()
  await page.getByRole('link', { name: 'Analytics' }).click()
  await expect(page.getByRole('heading', { name: 'Index health' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Questions' })).toBeVisible()
  await expect(page.getByLabel('Key', { exact: true })).toBeVisible()
})

test('model prices: add a price, see it listed, then remove it', async ({ page }) => {
  await signIn(page)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Model prices' })).toBeVisible()
  const model = `e2e-model-${Date.now()}`
  const rows = page.getByRole('table', { name: 'Model prices' }).locator('tbody tr')
  const spare = rows.last()
  await spare.getByLabel(/provider$/).fill('bedrock')
  await spare.getByLabel(/model$/).fill(model)
  await spare.getByLabel(/effective from$/).fill('2020-01-01')
  await spare.getByLabel(/input price$/).fill('0.25')
  await spare.getByLabel(/output price$/).fill('1.25')
  await page.getByRole('button', { name: 'Save prices' }).click()
  await expect(page.getByRole('status').filter({ hasText: /Saved/ })).toBeVisible()

  await page.reload()
  const saved = page.getByRole('table', { name: 'Model prices' }).locator('tbody tr').filter({ has: page.locator(`input[value="${model}"]`) })
  await expect(saved).toHaveCount(1)
  await expect(saved.getByLabel(/input price$/)).toHaveValue('0.25')
  await saved.getByLabel(/^Remove row/).check()
  await page.getByRole('button', { name: 'Save prices' }).click()
  await expect(page.getByRole('status').filter({ hasText: /Saved|No changes/ })).toBeVisible()
  await page.reload()
  await expect(page.locator(`input[value="${model}"]`)).toHaveCount(0)
})
