export function NavigationIcon({ name }: { name: 'back' | 'label' | 'notebooks' | 'language' | 'settings' | 'plus' | 'sign-out' | 'forward' | 'down' | 'previous' | 'next' | 'repeat' | 'info' | 'find-text' | 'today' | 'words' | 'topics' | 'study' | 'journal' | 'check' | 'microphone' | 'headphones' }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === 'plus' && <path d="M12 5v14M5 12h14"/>}
    {name === 'check' && <path d="m5 12 4 4 10-10"/>}
    {name === 'today' && <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19m0-14-1.4 1.4M6.4 17.6 5 19"/></>}
    {name === 'words' && <path d="M6 4h12v16l-6-4-6 4V4Z"/>}
    {name === 'label' && <><path d="M4 11.5V5a1 1 0 0 1 1-1h6.5l8 8a1 1 0 0 1 0 1.4l-6.1 6.1a1 1 0 0 1-1.4 0l-8-8Z"/><path d="M8.5 8.5h.01"/></>}
    {name === 'topics' && <path d="M8 5h12M8 12h12M8 19h12M4 5h.01M4 12h.01M4 19h.01"/>}
    {name === 'study' && <><circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4V8Z"/></>}
    {name === 'journal' && <><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M7 3v5m10-5v5M3 10h18"/></>}
    {name === 'microphone' && <><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1m-7 8v3m-3 0h6"/></>}
    {name === 'headphones' && <><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="13" width="4" height="7" rx="1.5"/><rect x="17" y="13" width="4" height="7" rx="1.5"/></>}
    {name === 'forward' && <path d="M5 12h14m-6-6 6 6-6 6"/>}
    {name === 'down' && <path d="M12 5v14m-6-6 6 6 6-6"/>}
    {name === 'previous' && <path d="m14.5 6-6 6 6 6"/>}
    {name === 'next' && <path d="m9.5 6 6 6-6 6"/>}
    {name === 'repeat' && <><path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/></>}
    {name === 'info' && <><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></>}
    {name === 'find-text' && <><path d="M10 20H5V4h10l3 3v3M8 8h5M8 12h3m9 8 2 2"/><circle cx="16.5" cy="16.5" r="4.5"/></>}
    {name === 'sign-out' && <path d="M10 4H5v16h5M15 8l4 4-4 4m4-4H10"/>}
    {name === 'back' && <path d="M19 12H5m6-6-6 6 6 6"/>}
    {name === 'notebooks' && <><path d="M6 4h13v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 0v16M12 8h4"/><path d="M4 16h4"/></>}
    {name === 'language' && <><circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="3.5" ry="8.5"/><path d="M3.5 12h17"/></>}
    {name === 'settings' && <><path d="m9.6 4 .5-1h3.8l.5 1 .4 1.5 1.4.8 1.5-.4 1.1.1 1.9 3.3-.5 1-1.1 1.1v1.6l1.1 1.1.5 1-1.9 3.3-1.1.1-1.5-.4-1.4.8-.4 1.5-.5 1h-3.8l-.5-1-.4-1.5-1.4-.8-1.5.4-1.1-.1-1.9-3.3.5-1 1.1-1.1v-1.6l-1.1-1.1-.5-1L5.7 6l1.1-.1 1.5.4 1.4-.8Z"/><circle cx="12" cy="12" r="3"/></>}
  </svg>
}
