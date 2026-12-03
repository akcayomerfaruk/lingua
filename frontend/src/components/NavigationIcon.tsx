export function NavigationIcon({ name }: { name: 'back' | 'notebooks' | 'language' | 'settings' | 'plus' | 'forward' | 'repeat' | 'info' | 'find-text' }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === 'plus' && <path d="M12 5v14M5 12h14"/>}
    {name === 'forward' && <path d="M7 17 17 7M7 7h10v10"/>}
    {name === 'repeat' && <><path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/></>}
    {name === 'info' && <><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></>}
    {name === 'find-text' && <><path d="M10 20H5V4h10l3 3v3M8 8h5M8 12h3m9 8 2 2"/><circle cx="16.5" cy="16.5" r="4.5"/></>}
    {name === 'back' && <path d="M19 12H5m6-6-6 6 6 6"/>}
    {name === 'notebooks' && <><path d="M6 4h13v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 0v16M12 8h4"/><path d="M4 16h4"/></>}
    {name === 'language' && <><circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="3.5" ry="8.5"/><path d="M3.5 12h17"/></>}
    {name === 'settings' && <><path d="m9.6 4 .5-1h3.8l.5 1 .4 1.5 1.4.8 1.5-.4 1.1.1 1.9 3.3-.5 1-1.1 1.1v1.6l1.1 1.1.5 1-1.9 3.3-1.1.1-1.5-.4-1.4.8-.4 1.5-.5 1h-3.8l-.5-1-.4-1.5-1.4-.8-1.5.4-1.1-.1-1.9-3.3.5-1 1.1-1.1v-1.6l-1.1-1.1-.5-1L5.7 6l1.1-.1 1.5.4 1.4-.8Z"/><circle cx="12" cy="12" r="3"/></>}
  </svg>
}
