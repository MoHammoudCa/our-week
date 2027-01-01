// Everything to change when you make this app your own is in this file.

// 1. The web app address from Apps Script (Deploy > Manage deployments). It ends in /exec.
// The address alone opens nothing: the script answers only to the password, which is never kept in this code.
const SHEET_URL = 'https://script.google.com/macros/s/AKfycbx5DpzxMd8tmWCt9RjCektnzK39eyyumCJPydfISFPneNeJFKtK3nAdFMK1hzBrJfO3TQ/exec'

// 2. The two people who use it. The sign-in screen offers these names.
// `aka` is any other way you write that name in the one-line box: "Rim: gym at 6".
// `color` is the colour each starts with, one of the names under `palette`. You can change it in the app.
export const people = [
  { name: 'Mhmd', aka: [], color: 'indigo' },
  { name: 'Rimo', aka: ['Rim'], color: 'coral' },
]
export const together = { name: 'Together', color: 'teal' }
// Birthdays have their own colour, whoever added them. If one of you takes it, they move to the next free one.
export const birthdayColor = 'amber'

// The colours to choose from: a strong one, a soft one for backgrounds, and one for text on the soft one.
export const palette = {
  indigo: { color: '#4453C7', soft: '#DFE3F8', ink: '#2E3A9E' },
  coral: { color: '#C2452D', soft: '#F9DED8', ink: '#8C2A17' },
  teal: { color: '#0F6B5C', soft: '#CDEBE4', ink: '#0B4F44' },
  plum: { color: '#8A3A9C', soft: '#F0DDF4', ink: '#64246F' },
  rose: { color: '#C42F6B', soft: '#FADCE7', ink: '#8E1C4A' },
  amber: { color: '#A86400', soft: '#FBE7C6', ink: '#704300' },
  sky: { color: '#1F74B5', soft: '#D8EAF7', ink: '#12507F' },
  olive: { color: '#5F7020', soft: '#E6ECCB', ink: '#414E12' },
}

// 3. Short names for places you type often. The box also learns every place you've used in an event.
export const places = [
  { name: 'Coffee Van', aka: ['cv'] },
  { name: 'Hayat Doner' },
]

// 4. Your other two sites, if you have them. Set one to '' to leave that link out.
// Each opens only with its own password, which is typed on the phone and never kept in this code.
export const placesUrl = 'https://script.google.com/macros/s/AKfycbxoV-mx4Bjx1cOsiO0e_FMQMUzYKouDZt6WvA8U08JMxCWcQGAL03c2a4UgHswvFY0MmQ/exec'
export const moneyUrl = 'https://script.google.com/macros/s/AKfycbzJ86gL3UjvgVnykSqVMoJq4KwdPFF7h03qdjFzxbyW_a0BT2HTj-jO6wykKCgK8FYk/exec'

export const sheetUrl = (import.meta.env || {}).VITE_SHEET_URL || SHEET_URL
