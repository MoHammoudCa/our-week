// Everything to change when you make this app your own is in this file.

// 1. The web app address from Apps Script (Deploy > Manage deployments). It ends in /exec.
// The address alone opens nothing: the script answers only to the password, which is never kept in this code.
const SHEET_URL = ''

// 2. The two people who use it. The sign-in screen offers these names.
export const people = [
  { name: 'Mhmd', color: '#4453C7', soft: '#DFE3F8', ink: '#2E3A9E' },
  { name: 'Rimo', color: '#C2452D', soft: '#F9DED8', ink: '#8C2A17' },
]

export const sheetUrl = import.meta.env.VITE_SHEET_URL || SHEET_URL
