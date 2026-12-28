export function NavigationIcon({
  name,
}: {
  name:
    | 'back'
    | 'label'
    | 'notebooks'
    | 'language'
    | 'settings'
    | 'plus'
    | 'close'
    | 'sign-out'
    | 'account'
    | 'offline'
    | 'forward'
    | 'down'
    | 'previous'
    | 'next'
    | 'repeat'
    | 'info'
    | 'find-text'
    | 'today'
    | 'words'
    | 'topics'
    | 'study'
    | 'journal'
    | 'check'
    | 'microphone'
    | 'headphones'
    | 'reading'
    | 'writing'
    | 'chat'
    | 'shadowing'
    | 'pronunciation'
    | 'edit'
    | 'delete'
    | 'grip'
    | 'prepare'
    | 'own-text'
    | 'hint'
    | 'filter'
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'plus' && <path d="M12 5v14M5 12h14" />}
      {name === 'close' && <path d="m6 6 12 12M18 6 6 18" />}
      {name === 'hint' && (
        <path d="M9.5 17h5M10 20h4M12 4a5.5 5.5 0 0 0-3.4 9.8c.6.5.9 1.1.9 1.8V17h5v-1.4c0-.7.3-1.3.9-1.8A5.5 5.5 0 0 0 12 4Z" />
      )}
      {name === 'check' && <path d="m5 12 4 4 10-10" />}
      {name === 'today' && (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19m0-14-1.4 1.4M6.4 17.6 5 19" />
        </>
      )}
      {name === 'words' && <path d="M6 4h12v16l-6-4-6 4V4Z" />}
      {name === 'label' && (
        <>
          <path d="M4 11.5V5a1 1 0 0 1 1-1h6.5l8 8a1 1 0 0 1 0 1.4l-6.1 6.1a1 1 0 0 1-1.4 0l-8-8Z" />
          <path d="M8.5 8.5h.01" />
        </>
      )}
      {name === 'topics' && <path d="M8 5h12M8 12h12M8 19h12M4 5h.01M4 12h.01M4 19h.01" />}
      {name === 'study' && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="m10 8 6 4-6 4V8Z" />
        </>
      )}
      {name === 'journal' && (
        <>
          <rect x="3" y="5" width="18" height="15" rx="2" />
          <path d="M7 3v5m10-5v5M3 10h18" />
        </>
      )}
      {name === 'microphone' && (
        <>
          <rect x="9" y="3" width="6" height="12" rx="3" />
          <path d="M5 11v1a7 7 0 0 0 14 0v-1m-7 8v3m-3 0h6" />
        </>
      )}
      {name === 'headphones' && (
        <>
          <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
          <rect x="3" y="13" width="4" height="7" rx="1.5" />
          <rect x="17" y="13" width="4" height="7" rx="1.5" />
        </>
      )}
      {name === 'reading' && (
        <path d="M12 6.5C9.5 4.8 6.5 4.5 3 5v13c3.5-.5 6.5-.2 9 1.5 2.5-1.7 5.5-2 9-1.5V5c-3.5-.5-6.5-.2-9 1.5Zm0 0v13" />
      )}
      {name === 'writing' && <path d="M12 20h8M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19l-4 1Z" />}
      {name === 'chat' && (
        <path d="M10 15H8l-4 3V6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v2m-5 0h7a2 2 0 0 1 2 2v10l-3.5-3H12a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2Z" />
      )}
      {name === 'shadowing' && <path d="M3 10v4m3.6-7v10M10.2 4v16m3.6-13v10m3.6-12v14M21 10v4" />}
      {name === 'pronunciation' && (
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4v-5Zm11.5-.5a4.5 4.5 0 0 1 0 6m2.7-8.5a8 8 0 0 1 0 11" />
      )}
      {name === 'edit' && <path d="m4 20 4-1L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Zm10-13 3 3" />}
      {name === 'delete' && (
        <path d="M5 7h14M10 7V4.5h4V7m-7.5 0 .8 12.5h9.4L17.5 7M10.5 11v5m3-5v5" />
      )}
      {name === 'grip' && (
        <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth="2.6" />
      )}
      {name === 'prepare' && (
        <path d="M12 4c.8 4.6 3.4 7.2 8 8-4.6.8-7.2 3.4-8 8-.8-4.6-3.4-7.2-8-8 4.6-.8 7.2-3.4 8-8Z" />
      )}
      {name === 'own-text' && (
        <>
          <rect x="4.5" y="3.5" width="15" height="17" rx="2" />
          <path d="M8 8.5h8M8 12h8m-8 3.5h5" />
        </>
      )}
      {name === 'forward' && <path d="M5 12h14m-6-6 6 6-6 6" />}
      {name === 'filter' && <path d="M4 7h16M7 12h10m-7 5h4" />}
      {name === 'down' && <path d="M12 5v14m-6-6 6 6 6-6" />}
      {name === 'previous' && <path d="m14.5 6-6 6 6 6" />}
      {name === 'next' && <path d="m9.5 6 6 6-6 6" />}
      {name === 'repeat' && (
        <>
          <path d="M4 10a8 8 0 1 1 1 8M4 4v6h6" />
        </>
      )}
      {name === 'info' && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v6M12 7h.01" />
        </>
      )}
      {name === 'find-text' && (
        <>
          <path d="M10 20H5V4h10l3 3v3M8 8h5M8 12h3m9 8 2 2" />
          <circle cx="16.5" cy="16.5" r="4.5" />
        </>
      )}
      {name === 'sign-out' && <path d="M10 4H5v16h5M15 8l4 4-4 4m4-4H10" />}
      {name === 'account' && (
        <>
          <circle cx="12" cy="8.5" r="3.8" />
          <path d="M4.5 20c.8-3.8 3.7-5.7 7.5-5.7s6.7 1.9 7.5 5.7" />
        </>
      )}
      {name === 'offline' && (
        <path d="M4 4l16 16M8.6 11.2a6.5 6.5 0 0 0-2.4 1.6m9.3-1.4c.9.4 1.7.9 2.3 1.6M4.9 8.2C4.2 8.6 3.5 9.1 3 9.7m8-2.9c3.8-.3 7.3 1 10 3.7M10 16.6a3 3 0 0 1 4 0" />
      )}
      {name === 'back' && <path d="M19 12H5m6-6-6 6 6 6" />}
      {name === 'notebooks' && (
        <>
          <path d="M6 4h13v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 0v16M12 8h4" />
          <path d="M4 16h4" />
        </>
      )}
      {name === 'language' && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <ellipse cx="12" cy="12" rx="3.5" ry="8.5" />
          <path d="M3.5 12h17" />
        </>
      )}
      {name === 'settings' && (
        <>
          <path d="m9.6 4 .5-1h3.8l.5 1 .4 1.5 1.4.8 1.5-.4 1.1.1 1.9 3.3-.5 1-1.1 1.1v1.6l1.1 1.1.5 1-1.9 3.3-1.1.1-1.5-.4-1.4.8-.4 1.5-.5 1h-3.8l-.5-1-.4-1.5-1.4-.8-1.5.4-1.1-.1-1.9-3.3.5-1 1.1-1.1v-1.6l-1.1-1.1-.5-1L5.7 6l1.1-.1 1.5.4 1.4-.8Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  )
}
