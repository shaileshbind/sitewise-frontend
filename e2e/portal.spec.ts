import { expect, test, type Browser, type Page } from '@playwright/test'

/**
 * The client dashboard (ADR-066) through a real browser: an administrator invites a client's owner; the owner sets a
 * password through the one-time link, sees only their own client's website, manages keys, origins and the widget,
 * reads analytics without costs, and invites a member who can look but not manage the team. Disabling a login ends
 * its session at once; sign-out ends the session on the platform. The run creates its own client and deletes it.
 */

const email = process.env.E2E_ADMIN_EMAIL
const password = process.env.E2E_ADMIN_PASSWORD

test.skip(!email || !password, 'Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD to run the browser tests.')
test.describe.configure({ mode: 'serial' })

const stamp = Date.now()
const clientName = `E2E portal client ${stamp}`
const siteName = `E2E portal site ${stamp}`
const ownerEmail = `owner-${stamp}@example.com`
const memberEmail = `member-${stamp}@example.com`
const PASSWORD = 'e2e correct horse battery'

let clientPath = ''
let ownerLink = ''

async function adminSignIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email!)
  await page.getByLabel('Password').fill(password!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
}

const acceptDialogs = (page: Page) => page.on('dialog', (d) => void d.accept())

/** Opens a one-time link in a fresh browser context and chooses a password; returns the signed-in page. */
async function acceptLink(browser: Browser, link: string, name?: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage()
  acceptDialogs(page)
  await page.goto(link)
  // The token leaves the address bar as soon as the page has read it.
  await expect(page).toHaveURL(/\/portal\/link$/)
  if (name) await page.getByLabel('Your name').fill(name)
  await page.getByLabel('New password').fill(PASSWORD)
  await page.getByLabel('Repeat the password').fill(PASSWORD)
  await page.getByRole('button', { name: /sign in$/ }).click()
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  return page
}

test('an administrator creates a client with a website and invites its owner', async ({ page }) => {
  await adminSignIn(page)
  await page.goto('/clients/new')
  await page.getByLabel('Name', { exact: true }).fill(clientName)
  await page.getByRole('button', { name: 'Create client' }).click()
  await expect(page).toHaveURL(/\/clients\/?$/)
  await page.getByRole('link', { name: clientName }).click()
  await expect(page.getByRole('heading', { name: clientName })).toBeVisible()
  clientPath = new URL(page.url()).pathname

  await page.getByRole('link', { name: 'Add website' }).first().click()
  await expect(page.getByRole('heading', { name: /^Add a website for/ })).toBeVisible()
  await page.getByLabel('Name', { exact: true }).fill(siteName)
  await page.getByLabel('Website URL').fill(`https://example.com/portal-${stamp}/`)
  await page.getByRole('button', { name: 'Add website' }).click()
  await expect(page.locator('.secret-value')).toBeVisible()

  await page.goto(clientPath)
  await expect(page.getByRole('heading', { name: 'Dashboard logins' })).toBeVisible()
  const invite = page.locator('form').filter({ has: page.getByRole('button', { name: 'Create invitation' }) })
  await invite.getByLabel('Email').fill(ownerEmail)
  await expect(invite.getByLabel('Role')).toHaveValue('owner')
  await invite.getByRole('button', { name: 'Create invitation' }).click()
  const link = page.locator('.secret-value')
  await expect(link).toHaveText(/\/portal\/link#rag_cl_[A-Za-z0-9_-]{43}$/)
  ownerLink = (await link.textContent())!
  await expect(page.getByText(`Invitation link for ${ownerEmail}`)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('table', { name: 'Dashboard logins' }).getByText(ownerEmail)).toBeVisible()
  await expect(page.getByRole('table', { name: 'Dashboard logins' }).getByText('invited')).toBeVisible()
})

test('the owner sets a password with the link (once) and sees only their own client', async ({ browser }) => {
  const page = await acceptLink(browser, ownerLink, 'Olive Owner')
  await expect(page.getByRole('banner').getByText(clientName)).toBeVisible()
  // One website row (plus the header): this client's, and no other client's.
  const rows = page.getByRole('table', { name: 'Your websites' }).getByRole('row')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(1).getByRole('link', { name: siteName })).toBeVisible()
  // The session cookie is the client one, httpOnly; the admin dashboard stays closed to it.
  const cookies = await page.context().cookies()
  expect(cookies.find((c) => /rag_client_session$/.test(c.name))).toMatchObject({ httpOnly: true, sameSite: 'Strict' })
  expect(cookies.find((c) => /rag_admin_session$/.test(c.name))).toBeUndefined()
  await page.goto('/clients')
  await expect(page).toHaveURL(/\/login/)

  // Used up: the same link no longer works.
  const again = await (await browser.newContext()).newPage()
  await again.goto(ownerLink)
  await expect(again.getByRole('main').getByRole('alert')).toHaveText(/invalid, was already used or has expired/)
})

test('keys, origins and widget from the client dashboard; analytics without costs', async ({ browser }) => {
  const page = await (await browser.newContext()).newPage()
  acceptDialogs(page)
  await page.goto('/portal/login')
  await page.getByLabel('Email').fill(ownerEmail)
  await page.getByLabel('Password').fill(`${PASSWORD}-wrong`)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(/incorrect/)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()

  await page.getByRole('link', { name: siteName }).click()
  await expect(page.getByRole('heading', { name: siteName })).toBeVisible()
  await page.getByRole('navigation', { name: 'Website sections' }).getByRole('link', { name: 'Integration' }).click()

  const create = page.locator('form').filter({ has: page.getByRole('button', { name: 'Create key' }) })
  await create.getByLabel('Kind').selectOption('publishable')
  await create.getByLabel('Label (optional)').fill('Shop widget')
  await create.getByRole('button', { name: 'Create key' }).click()
  await expect(create.locator('.secret-value')).toHaveText(/^rag_pk_[a-z2-7]{12}_[A-Za-z0-9_-]{43}$/)
  const keys = page.getByRole('table', { name: 'API keys' })
  await expect(keys.getByRole('row', { name: /Shop widget/ })).toContainText('Your team')
  await expect(keys.getByRole('row', { name: /secret/ }).first()).toContainText('Platform')

  const origins = page.locator('form').filter({ has: page.getByRole('button', { name: 'Save origins' }) })
  await origins.getByLabel('Origins').fill('https://example.com')
  await origins.getByRole('button', { name: 'Save origins' }).click()
  await expect(origins.getByRole('status')).toHaveText('Saved 1 origin(s).')

  const widget = page.locator('form').filter({ has: page.getByRole('button', { name: 'Save widget settings' }) })
  await widget.getByLabel('Assistant name').fill('Portal helper')
  await widget.getByRole('button', { name: 'Save widget settings' }).click()
  await expect(widget.getByRole('status')).toContainText('Widget settings saved')

  // Revoking needs a confirmation (accepted above) and is immediate.
  await keys.getByRole('row', { name: /Shop widget/ }).getByRole('button', { name: 'Revoke' }).click()
  await expect(keys.getByRole('row', { name: /Shop widget/ })).toContainText('revoked')

  await page.getByRole('navigation', { name: 'Website sections' }).getByRole('link', { name: 'Analytics' }).click()
  await expect(page.getByText('Answer rate')).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText(/cost/i)
  await page.getByRole('navigation', { name: 'Website sections' }).getByRole('link', { name: 'Pages' }).click()
  await expect(page.getByText('Pages appear here once the website has been crawled.')).toBeVisible()
})

test('the owner invites a member; members can look but not manage; disabling ends their session; sign-out ends the owner’s', async ({ browser }) => {
  const owner = await (await browser.newContext()).newPage()
  acceptDialogs(owner)
  await owner.goto('/portal/login')
  await owner.getByLabel('Email').fill(ownerEmail)
  await owner.getByLabel('Password').fill(PASSWORD)
  await owner.getByRole('button', { name: 'Sign in' }).click()
  await owner.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Team' }).click()
  const team = owner.getByRole('table', { name: 'Dashboard logins' })
  await expect(team.getByRole('row', { name: /Olive Owner/ })).toContainText('Change your own login under Account')

  const invite = owner.locator('form').filter({ has: owner.getByRole('button', { name: 'Create invitation' }) })
  await invite.getByLabel('Email').fill(memberEmail)
  await invite.getByRole('button', { name: 'Create invitation' }).click()
  const memberLink = (await invite.locator('.secret-value').textContent())!
  expect(memberLink).toMatch(/\/portal\/link#rag_cl_/)

  const member = await acceptLink(browser, memberLink)
  await member.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Team' }).click()
  await expect(member.getByRole('table', { name: 'Dashboard logins' }).getByRole('row')).toHaveCount(3)
  await expect(member.getByRole('heading', { name: 'Invite someone' })).toHaveCount(0)
  await expect(member.getByRole('button', { name: 'Remove' })).toHaveCount(0)

  await owner.reload()
  await team.getByRole('row', { name: new RegExp(memberEmail) }).getByRole('button', { name: 'Disable' }).click()
  await expect(team.getByRole('row', { name: new RegExp(memberEmail) })).toContainText('disabled')
  await member.reload()
  await expect(member).toHaveURL(/\/portal\/login\?expired=1/)

  // Sign-out removes the cookie and ends the session on the platform: the old cookie no longer works.
  const session = (await owner.context().cookies()).find((c) => /rag_client_session$/.test(c.name))!
  await owner.getByRole('button', { name: 'Sign out' }).click()
  await expect(owner).toHaveURL(/\/portal\/login/)
  await owner.context().addCookies([{ ...session, expires: Math.floor(Date.now() / 1000) + 600 }])
  await owner.goto('/portal')
  await expect(owner).toHaveURL(/\/portal\/login/)
})

test('clean-up: the administrator deletes the client, which ends its logins', async ({ page }) => {
  await adminSignIn(page)
  await page.goto(clientPath)
  await page.getByLabel(`Type "${clientName}" to confirm`).fill(clientName)
  await page.getByLabel('Grace period (days)').fill('0')
  await page.getByRole('button', { name: 'Delete client' }).click()
  await expect(page.getByRole('button', { name: 'Restore client' })).toBeVisible()

  const client = await (await page.context().browser()!.newContext()).newPage()
  await client.goto('/portal/login')
  await client.getByLabel('Email').fill(ownerEmail)
  await client.getByLabel('Password').fill(PASSWORD)
  await client.getByRole('button', { name: 'Sign in' }).click()
  await expect(client.getByRole('main').getByRole('alert')).toHaveText(/not active/)
})
