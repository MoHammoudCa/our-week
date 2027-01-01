import { birthdayColor, palette, people, together } from './config.js'
import { store } from './data.js'
import { isBirthday } from './lib/keep.js'

const PATHS = {
  left: <path d="M15 5l-7 7 7 7" />,
  right: <path d="M9 5l7 7-7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12l5 5 9-10" />,
  cal: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" /></>,
  filter: <><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></>,
  bell: <><path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z" /><path d="M10 21h4" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  repeat: <><path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></>,
  note: <path d="M5 6h14M5 12h14M5 18h9" />,
  pencil: <path d="M4 20h4L19 9l-4-4L4 16z" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  mark: <path d="M7 3h10v18l-5-4-5 4z" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
  car: <><path d="M4 16v-4l2-5h12l2 5v4z" /><path d="M4 12h16" /><circle cx="8" cy="17" r="2" /><circle cx="16" cy="17" r="2" /></>,
  file: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h4M9 13h6M9 17h6" /></>,
  card: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 11h18" /></>,
  cake: <><path d="M4 20h16v-7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3zM4 15c2 2 3 0 4 0s2 2 4 0 3 0 4 0 2 2 4 0M12 10V6" /></>,
  gift: <><rect x="4" y="10" width="16" height="10" rx="1" /><path d="M3 7h18v3H3zM12 7v13M12 7c-5 0-5-4-2.500-4S12 7 12 7zM12 7c5 0 5-4 2.500-4S12 7 12 7z" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400" /></>,
  phone: <path d="M6 3h3l2 5-2 1a11 11 0 0 0 6 6l1-2 5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z" />,
  link: <path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1" />,
  down: <path d="M12 4v12M7 11l5 5 5-5M5 20h14" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
}

export function Icon({ name, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
      {PATHS[name]}
    </svg>
  )
}

export const WHO = [...people.map((p) => p.name), together.name]
// the colour, soft background and text colour of one of the three
export const colorOf = (who) => {
  const chosen = store.get().settings?.colors?.[who]
  return palette[chosen] ? chosen : (people.find((p) => p.name === who) || together).color
}
export const tone = (who) => palette[colorOf(WHO.includes(who) ? who : together.name)]

export const birthdayTone = () => {
  const taken = WHO.map(colorOf)
  return palette[[birthdayColor, ...Object.keys(palette)].find((c) => !taken.includes(c))]
}
// the colours an event is drawn in: whose it is, or the birthday colour
export const toneOf = (e) => (isBirthday(e) ? birthdayTone() : tone(e.who))

export function Name({ who }) {
  return <span style={{ fontWeight: 700, color: tone(who).ink }}>{who}</span>
}

export function Switch({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={'switch' + (on ? ' on' : '')} onClick={() => onChange(!on)}><span /></button>
  )
}

export function Round({ icon, label, onClick, main }) {
  return <button type="button" className={'round' + (main ? ' main' : '')} aria-label={label} onClick={onClick}><Icon name={icon} size={main ? 22 : 20} /></button>
}

// one of a few choices in a row, like Agenda and Day
export function Pills({ value, onChange, options, label }) {
  return (
    <div className="pills" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  )
}

// a panel that rises from the bottom, over a dimmed page
export function Sheet({ onClose, label, children }) {
  return (
    <div className="scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label}>
        <div className="grab" />
        {children}
      </div>
    </div>
  )
}

// a line in a list that opens something
export function Go({ icon, title, sub, onClick, first }) {
  return (
    <button type="button" className={'row go' + (first ? '' : ' line')} onClick={onClick}>
      {icon && <Icon name={icon} />}
      <span className="col grow"><span className="strong">{title}</span>{sub && <span className="small muted">{sub}</span>}</span>
      <Icon name="right" size={18} />
    </button>
  )
}

// the top of a page that sits over the tabs
export function Back({ title, onClose, children }) {
  return (
    <header className="top">
      <div className="row"><Round icon="left" label="Back" onClick={onClose} /><h1 className="grow" style={{ fontSize: 22 }}>{title}</h1>{children}</div>
    </header>
  )
}
