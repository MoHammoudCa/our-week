// Uses the built site the way two phones do: sign in, add, change, search, open every page.
// The sheet's real script answers, on a sheet that only exists in memory. Nothing here can reach a real sheet.
import assert from 'node:assert/strict'
import { moneyUrl, people, placesUrl, sheetUrl } from '../src/config.js'
import { addDays, blank, today } from '../src/lib/events.js'
import { writeIcs } from '../src/lib/ics.js'
import { openSite, run, until } from './browser.mjs'
import { fakeGoogle } from './fake-google.mjs'

const password = 'only for the tests', secret = 'another phrase'
const g = fakeGoogle()
g.props.set('password', password); g.setup()
const [him, her] = people.map((p) => p.name)
const rows = () => g.rows('Events').map((r) => ({ title: r[1], who: r[2], date: r[3], start: r[5], repeat: r[7], place: r[11], remind: r[12], done: r[14], deleted: r[18], kind: r[19], for: r[20], went: r[21] }))
const row = (title) => rows().find((r) => r.title === title && !r.deleted)

const visits = [], asked = []
const answers = {
  [sheetUrl]: (text) => JSON.stringify(g.raw(JSON.parse(text))),
  [placesUrl]: (text) => {
    const b = JSON.parse(text)
    if (b.key !== secret) return JSON.stringify({ error: 'wrong passcode' })
    for (const op of b.ops || []) if (op.sheet === 'visits') visits.push(op.row)
    return JSON.stringify({ ok: true, places: [{ id: 'p1', name: 'Test Cafe', status: 'visited', phone: '+961 1 234', mapsUrl: 'https://maps.example/x' }], visits, config: [] })
  },
  [moneyUrl]: (text) => {
    const b = JSON.parse(text); asked.push(b.action)
    if (b.secret !== secret) return JSON.stringify({ error: 'secret' })
    const month = today().slice(0, 7)
    return JSON.stringify({ rev: 1, categories: [{ id: 'food', name: 'Food', parentId: null }, { id: 'food.x', name: 'Dinner', parentId: 'food' }], goals: { [month]: { 'food.x': 100 } }, settings: { recurring: [{ id: 'r', type: 'expense', amount: 9.99, day: 5, place: 'Netflix' }] }, entries: [{ type: 'expense', amount: 22, date: month + '-01', month, categoryId: 'food.x', place: 'Test Cafe' }] })
  },
}
const site = await openSite(answers)
const one = await site.phone(), two = await site.phone()
const shots = process.env.SHOTS
const shot = async (page, name) => { if (shots) { await page.waitForTimeout(250); await page.screenshot({ path: `${shots}/${name}.png` }) } }

const signIn = async (page, name, typed) => {
  await page.goto(site.site)
  await page.getByRole('button', { name, exact: true }).tap()
  await page.locator('input[type=password]').fill(typed)
  await page.getByRole('button', { name: 'Sign in' }).tap()
}
const button = (page, name, exact = true) => page.getByRole('button', { name, exact })
const tab = (page, name) => page.getByRole('navigation').getByRole('button', { name }).tap()
const visible = (page, text) => page.getByText(text).filter({ visible: true }).first().waitFor()
const type = async (page, line, press = 'Add') => { await button(page, 'Add something').filter({ visible: true }).last().tap(); await page.getByLabel('Type it in one line').fill(line); if (press) await button(page, press).tap() }

await run(site, {
  'a wrong password is refused': async () => { await signIn(one, him, 'nope nope'); await visible(one, "That password isn't right.") },
  'both sign in': async () => { await signIn(one, him, password); await visible(one, 'Nothing this week'); await signIn(two, her, password); await visible(two, 'Nothing this week') },
  'add in one line, for both': async () => {
    await type(one, 'dinner at test cafe tomorrow 8 pm with rimo', '')
    await visible(one, 'Tomorrow · 8:00 PM'); await shot(one, 'quick')
    await button(one, 'Add').tap()
    await until('it is in the sheet', () => row('Dinner'))
    assert.deepEqual([row('Dinner').who, row('Dinner').start, row('Dinner').place], ['Together', '20:00', 'Test cafe'])
  },
  'the other phone sees it': async () => { await two.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await visible(two, 'Dinner'); await shot(two, 'agenda-other') },
  'change it from the box': async () => {
    await type(one, 'gym tomorrow at 6'); await until('gym is in', () => row('Gym'))
    await type(one, 'move gym to tomorrow at 7', '')
    await button(one, 'Move the Gym you have').tap()
    await until('gym moved', () => row('Gym').start === '19:00')
    assert.equal(rows().filter((r) => r.title === 'Gym' && !r.deleted).length, 1)
  },
  'every view shows it': async () => {
    await type(one, 'volleyball every thursday at 10 pm'); await until('volleyball', () => row('Volleyball'))
    await shot(one, 'agenda')
    for (const view of ['Day', 'Week', 'Month']) {
      await button(one, view).tap()
      if (view === 'Day') await button(one, 'The day after').tap()
      if (view === 'Month') await one.locator('.month button.now + button, .month button.now').last().tap()
      await one.getByText('Gym').filter({ visible: true }).first().waitFor()
      await shot(one, view.toLowerCase())
    }
    await button(one, 'The month after').tap(); await shot(one, 'month-next'); await button(one, 'Today').tap()
    await button(one, 'Agenda').tap()
  },
  'search finds it by name': async () => { await tab(one, 'Search'); await one.getByLabel('Search by name, place or note').fill('volley'); await visible(one, 'Volleyball'); await shot(one, 'search'); await one.getByLabel('Search by name, place or note').fill('zzz'); await visible(one, 'Nothing found') },
  "don't forget: something dated": async () => {
    await tab(one, "Don't forget"); await shot(one, 'keep-empty')
    await button(one, 'Add the first one').tap()
    await one.getByLabel('What is it?').fill('Car service')
    await button(one, 'Car or home service').tap()
    await one.getByLabel('Due').fill(addDays(today(), 5)); await shot(one, 'keep-form')
    await button(one, 'Save').tap()
    await visible(one, 'in 5 days')
    assert.deepEqual([row('Car service').kind, row('Car service').repeat, row('Car service').remind], ['service', '6months', '10080'])
    await one.getByText('Car service').filter({ visible: true }).first().tap(); await shot(one, 'keep-event')
    await button(one, 'Done, until next time').tap()
    await visible(one, 'in 6 months')
  },
  'a gift idea stays hidden from the one it is for': async () => {
    await button(one, 'Gift ideas').tap(); await button(one, 'Add something').filter({ visible: true }).tap()
    await one.getByLabel('The idea').fill('Headphones'); await one.getByLabel('Who is it for?').fill('rimo'); await visible(one, "won't see it"); await button(one, 'Save').tap()
    await visible(one, 'For Rimo'); await shot(one, 'gifts')
    await two.reload(); await tab(two, "Don't forget"); await button(two, 'Gift ideas').tap(); await visible(two, 'No ideas yet')
    assert.ok(!(await two.evaluate(() => JSON.stringify(localStorage))).includes('Headphones'))
  },
  'something with no date': async () => { await button(one, 'No date yet').tap(); await type(one, 'fix the car mirror'); await visible(one, 'Fix the car mirror'); await shot(one, 'todo'); await button(one, 'Set a date').tap(); await button(one, 'Save').tap(); await until('it has a date', () => row('Fix the car mirror').date) },
  'add a birthday in one line': async () => {
    await tab(one, "Don't forget"); await button(one, 'No date yet').tap()
    await type(one, `sara birthday ${Number(addDays(today(), 3).slice(8))}/${Number(addDays(today(), 3).slice(5, 7))}`, '')
    await visible(one, "Also in Don't forget"); await visible(one, 'Every year'); await shot(one, 'birthday')
    await button(one, 'Add').tap()
    await until('the birthday is in the sheet', () => row('Sara birthday'))
    assert.deepEqual([row('Sara birthday').kind, row('Sara birthday').repeat, row('Sara birthday').date], ['birthday', 'yearly', addDays(today(), 3)])
    const bar = async () => { await one.getByText('Sara birthday').filter({ visible: true }).first().waitFor(); return one.locator('.event', { hasText: 'Sara birthday' }).first().locator('.bar').evaluate((b) => getComputedStyle(b).backgroundColor) }
    await tab(one, 'Calendar'); await button(one, 'Agenda').tap(); assert.equal(await bar(), 'rgb(168, 100, 0)', 'amber'); await shot(one, 'birthday-agenda')
    await button(one, 'Week').tap(); await shot(one, 'birthday-week'); await button(one, 'Month').tap(); await shot(one, 'birthday-month'); await button(one, 'Agenda').tap()
  },
  'link Our places and Money': async () => {
    await tab(one, 'Settings'); await shot(one, 'settings'); await button(one, 'Our places and Money', false).tap(); await shot(one, 'links-locked')
    await one.getByLabel('The password you use on Our places').fill('wrong'); await button(one, 'Link it on this phone').first().tap(); await visible(one, "That isn't the right one.")
    await one.getByLabel('The password you use on Our places').fill(secret); await button(one, 'Link it on this phone').first().tap(); await visible(one, '1 place to pick from')
    await one.getByLabel('The secret phrase you use on Money').fill(secret); await button(one, 'Link it on this phone').tap(); await visible(one, 'Monthly payments')
    await shot(one, 'links'); await one.goBack()
    await tab(one, "Don't forget"); await button(one, 'Coming up').tap(); await visible(one, 'From Money'); await shot(one, 'keep')
    assert.ok(asked.every((a) => a === 'pull'), 'Money is only ever read')
  },
  'did you go?': async () => {
    const token = g.raw({ action: 'hello', who: her, password }).token
    g.raw({ action: 'sync', token, ops: [blank('Together', { title: 'Coffee', date: addDays(today(), -1), start: '17:00', end: '18:00', place: 'Test Cafe' })] })
    await one.reload(); await visible(one, 'Did you go to Test Cafe?'); await shot(one, 'did-you-go')
    await button(one, 'Log the visit').tap()
    await until('the visit is on Our places', () => visits.length === 1)
    assert.match(visits[0].id, /^w-/); assert.deepEqual([visits[0].placeId, visits[0].withWho, visits[0].createdBy], ['p1', 'together', him])
    await one.getByText('Did you go to').waitFor({ state: 'detached' })
  },
  'an event at a known place': async () => {
    await one.getByText('Dinner').filter({ visible: true }).first().tap(); await button(one, 'Change it').tap()
    await one.getByLabel('Place', { exact: true }).fill('Test Cafe'); await button(one, 'Save').tap(); await until('place saved', () => row('Dinner').place === 'Test Cafe')
    await one.getByText('Dinner').filter({ visible: true }).first().tap()
    await visible(one, 'You usually spend about $22 here. $78 is left for Dinner this month.'); await shot(one, 'event')
    assert.equal(await one.getByRole('link', { name: 'Map' }).getAttribute('href'), 'https://maps.example/x'); await one.goBack()
  },
  'colours reach the other phone': async () => {
    await tab(one, 'Settings'); await button(one, 'Colours', false).tap()
    assert.ok(await button(one, "Rimo's").isDisabled())
    await button(one, 'Plum').tap(); await shot(one, 'colors')
    await until('saved', () => g.rows('Settings').some((r) => r[1].includes('plum')))
    await one.goBack(); await two.reload(); await until('seen', async () => (await two.evaluate(() => localStorage.getItem('ourweek.events'))).includes('plum'))
  },
  'notification choices are kept': async () => {
    await button(one, 'Notifications', false).first().tap(); await one.getByRole('switch', { name: 'Morning brief' }).tap(); await one.getByLabel('Brief at').fill('07:15'); await one.getByRole('switch', { name: 'Quiet hours' }).tap()
    await shot(one, 'alerts')
    await until('saved', () => g.rows('Settings').some((r) => r[0] === 'notify:' + him && r[1].includes('07:15') && r[1].includes('"quiet":true')))
    await button(one, 'Send a test', false).tap(); await visible(one, 'Nothing sent yet'); await shot(one, 'tests'); await one.goBack(); await one.goBack()
  },
  'the morning brief': async () => { await button(one, "Today's brief", false).tap(); await visible(one, 'Anything missing?'); await shot(one, 'brief'); await button(one, 'Anything missing?').tap(); await one.getByLabel('Type it in one line').waitFor(); await one.goBack() },
  'move in from a calendar file': async () => {
    await button(one, 'Move in and back up', false).tap(); await shot(one, 'move')
    const text = writeIcs([blank(him, { id: 'old-00001', title: 'Old weekly', date: '2026-01-05', start: '10:00', end: '11:00', repeat: 'weekly', days: '1' }), blank(him, { id: 'old-00002', title: 'Long past', date: '2020-01-05' }), blank(him, { id: 'old-00003', title: 'Next year', date: addDays(today(), 200) })])
    await one.locator('input[type=file]').setInputFiles({ name: 'calendar.ics', mimeType: 'text/calendar', buffer: Buffer.from(text) })
    await visible(one, '2 of 2 will be added'); await button(one, 'Next year is for Mhmd. Change').tap(); await shot(one, 'move-list')
    await button(one, 'Add 2').tap(); await until('both are in', () => row('Old weekly') && row('Next year')); assert.equal(row('Next year').who, 'Rimo'); assert.ok(!row('Long past'))
    await button(one, 'Move in and back up', false).tap()
    const [saved] = await Promise.all([one.waitForEvent('download'), button(one, 'Save a calendar file').tap()]); assert.match(saved.suggestedFilename(), /\.ics$/); await one.goBack()
  },
  'a notification opens its event': async () => {
    const id = g.rows('Events').find((r) => r[1] === 'Gym')[0]
    await one.goto('about:blank'); await one.goto(site.site + '#' + encodeURIComponent(`event/${id}/${row('Gym').date}`)); await button(one, 'Do this again').waitFor()
    await one.goto('about:blank'); await one.goto(site.site + '#brief'); await visible(one, 'Anything missing?'); await one.goBack()
  },
  'delete, and undo': async () => {
    await one.getByText('Gym').filter({ visible: true }).first().tap(); await button(one, 'Delete it').tap(); await until('deleted', () => !row('Gym')); await button(one, 'Undo').tap(); await until('back', () => row('Gym')); await visible(one, 'Gym')
  },
  'cancel one, and put it back': async () => {
    const gym = () => one.locator('.event', { hasText: 'Gym' }).filter({ visible: true }).first()
    await gym().tap(); await shot(one, 'event-plain'); await button(one, 'Mark as cancelled').tap()
    await until('in the sheet', () => g.rows('Events').find((r) => r[1] === 'Gym' && !r[18])[10] === row('Gym').date)
    await visible(one, 'Cancelled · '); assert.equal(await gym().locator('.title').evaluate((t) => getComputedStyle(t).textDecorationLine), 'line-through'); await shot(one, 'cancelled-agenda')
    for (const view of ['Day', 'Week', 'Month']) { await button(one, view).tap(); await shot(one, 'cancelled-' + view.toLowerCase()) }
    await button(one, 'Agenda').tap(); await one.reload(); await visible(one, 'Cancelled · ')
    await gym().tap(); await shot(one, 'cancelled-event'); await button(one, 'Not cancelled after all').tap()
    await until('back on', () => !row('Gym').repeat); await one.getByText('Cancelled · ').waitFor({ state: 'detached' })
    await one.locator('.event', { hasText: 'Volleyball' }).filter({ visible: true }).first().tap(); await button(one, 'Cancel only', false).tap()
    await until('only that day', () => /^\d{4}-\d\d-\d\d$/.test(g.rows('Events').find((r) => r[1] === 'Volleyball' && !r[18])[10])); await button(one, 'Undo').tap()
    await until('undone', () => !g.rows('Events').find((r) => r[1] === 'Volleyball' && !r[18])[10])
  },
  // Google closes the phone's address by itself, and the phone goes on handing out the dead one
  'notifications come back by themselves': async () => {
    const page = await site.phone(), closed = new Set(), devices = () => g.rows('Devices').filter((r) => r[1] === him)
    g.answer((url) => (closed.has(url) ? { code: 410, text: 'gone' } : { code: 201, text: '' }))
    await page.addInitScript(() => {
      const kept = () => JSON.parse(sessionStorage.getItem('phone') || 'null')
      const sub = (s) => s && { endpoint: s.endpoint, toJSON: () => s, unsubscribe: async () => { sessionStorage.removeItem('phone'); return true } }
      const pushManager = {
        getSubscription: async () => sub(kept()),
        subscribe: async () => {
          if (!kept()) {
            const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
            const text = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
            sessionStorage.setItem('phone', JSON.stringify({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + crypto.randomUUID(), keys: { p256dh: text(await crypto.subtle.exportKey('raw', pair.publicKey)), auth: text(crypto.getRandomValues(new Uint8Array(16))) } }))
          }
          return sub(kept())
        },
      }
      const reg = { pushManager }
      Object.defineProperty(navigator, 'serviceWorker', { value: { register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => reg, addEventListener() {}, removeEventListener() {} } })
      window.PushManager = function () {}
      window.Notification = { permission: 'granted', requestPermission: async () => 'granted' }
    })
    await signIn(page, him, password); await tab(page, 'Settings'); await button(page, 'Notifications', false).first().tap()
    await button(page, 'Turn on notifications').tap(); await visible(page, 'On for this phone')
    const first = devices()[0][3]; closed.add(first)
    await button(page, 'Send a test', false).tap(); await button(page, 'To me, now').tap(); await until('the phone is dropped', () => !devices().length)
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await until('it is back, at a new address', () => devices().length === 1 && devices()[0][3] !== first)
    await button(page, 'To me, now').tap(); await until('a test goes out', () => g.rows('Tests').at(-1)[5] === '1 sent')
    await page.goBack(); await visible(page, 'On for this phone'); await button(page, 'Turn off').tap(); await button(page, 'Turn on notifications').waitFor()
    await page.reload(); await visible(page, 'Dinner'); await page.waitForTimeout(600); assert.equal(devices().length, 0, 'turned off stays off')
    await tab(page, 'Settings'); await button(page, 'Notifications', false).first().tap(); await button(page, 'Turn on notifications').tap(); await until('on again', () => devices().length === 1); await page.goBack()
    await button(page, 'Sign out').tap(); await visible(page, 'Who are you?'); assert.equal(devices().length, 0, 'signing out stops them')
  },
  'changing the days from one on keeps the deleted ones deleted': async () => {
    const page = await site.phone(), id = 'skip-0001', start = addDays(today(), 1), gone = addDays(today(), 4), at = addDays(today(), 2)
    await signIn(page, him, password); await visible(page, 'Dinner')
    const token = await page.evaluate(() => JSON.parse(localStorage.getItem('ourweek.session')).token)
    g.raw({ action: 'sync', token, since: 0, ops: [blank(him, { id, title: 'Pills', date: start, start: '09:00', end: '09:30', repeat: 'daily', skip: gone }), blank(him, { id: 'trip-0001', title: 'Chalet stay', date: addDays(today(), 10), endDate: addDays(today(), 12), remind: '' })] })
    await page.goto('about:blank'); await page.goto(site.site + '#' + encodeURIComponent(`event/${id}/${at}`))
    await button(page, 'Change it').tap(); await button(page, 'This one and the ones after').tap(); await page.getByRole('combobox', { name: 'Place' }).fill('Home'); await button(page, 'Save').tap()
    await until('the new half is in', () => g.rows('Events').some((r) => r[1] === 'Pills' && r[11] === 'Home'))
    assert.equal(g.rows('Events').find((r) => r[1] === 'Pills' && r[11] === 'Home')[10], gone)
    // a trip of three days that moves stays three days long
    await button(page, 'Add something').filter({ visible: true }).last().tap(); await page.getByLabel('Type it in one line').fill(`move chalet stay to ${Number(addDays(today(), 20).slice(8))}/${Number(addDays(today(), 20).slice(5, 7))}`)
    await button(page, 'Move the Chalet stay you have').waitFor(); await page.getByLabel('Type it in one line').press('Enter')
    await until('it moved', () => g.rows('Events').find((r) => r[0] === 'trip-0001')[3] === addDays(today(), 20)); assert.equal(g.rows('Events').find((r) => r[0] === 'trip-0001')[4], addDays(today(), 22))
  },
  'a phone with no room left still stays signed in and keeps what you add': async () => {
    const page = await site.phone()
    await page.goto(site.site)
    await page.evaluate(() => { let size = 1 << 20; for (let i = 0; size > 1; i++) { try { localStorage.setItem('other' + i, 'x'.repeat(size)) } catch { size >>= 1 } } })
    await signIn(page, him, password); await visible(page, 'Dinner')
    await page.context().setOffline(true); await type(page, 'full phone test tomorrow at 5'); await visible(page, 'Full phone test'); await page.waitForTimeout(300)
    await page.context().setOffline(false); await page.reload(); await visible(page, 'Full phone test')
    await until('it reached the sheet', () => row('Full phone test'))
    await tab(page, 'Settings'); await button(page, 'Sign out').tap(); await visible(page, 'Who are you?'); await page.reload(); await visible(page, 'Who are you?')
  },
  'signing out leaves nothing on the phone': async () => {
    await tab(one, 'Settings'); await button(one, 'Sign out').tap(); await visible(one, 'Who are you?')
    const left = await one.evaluate(() => JSON.stringify(localStorage)); assert.ok(!/Dinner|Test Cafe|Netflix|another phrase/.test(left), left)
  },
})
