// Everything to change when you make this app your own is in this file.

// 1. The web app address from Apps Script (Deploy > Manage deployments). It ends in /exec.
// The address alone opens nothing: the script answers only to the password, which is never kept in this code.
const SHEET_URL = 'https://script.google.com/macros/s/AKfycbx5DpzxMd8tmWCt9RjCektnzK39eyyumCJPydfISFPneNeJFKtK3nAdFMK1hzBrJfO3TQ/exec'

// 2. The two people who use it. The sign-in screen offers these names.
// `aka` is any other way you write that name in the one-line box: "Rim: gym at 6".
export const people = [
  { name: 'Mhmd', aka: [], color: '#4453C7', soft: '#DFE3F8', ink: '#2E3A9E' },
  { name: 'Rimo', aka: ['Rim'], color: '#C2452D', soft: '#F9DED8', ink: '#8C2A17' },
]
export const together = { name: 'Together', color: '#0F6B5C', soft: '#CDEBE4', ink: '#0B4F44' }

// 3. Short names for places you type often. The box also learns every place you've used in an event.
export const places = [
  { name: 'Coffee Van', aka: ['cv'] },
  { name: 'Hayat Doner' },
]

export const sheetUrl = import.meta.env.VITE_SHEET_URL || SHEET_URL
