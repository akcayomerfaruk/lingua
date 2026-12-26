import { useTranslation } from 'react-i18next'
import { PLAYBACK_RATES } from '../lib/playback'
import { MenuOption, NotebookMenu } from './NotebookMenu'
import '../listening-player.css'

/** The speed stays readable on the button; the choices open in a menu. */
export function PlaybackRates({
  speed,
  onChange,
  disabled = false,
}: {
  speed: number
  onChange: (rate: number) => void
  disabled?: boolean
}) {
  const { t, i18n } = useTranslation(),
    format = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 2 })
  return (
    <NotebookMenu
      className="notebook-speed"
      triggerClass="notebook-speed-button"
      trigger={`${format.format(speed)}×`}
      label={`${t('studio.speed')}: ${format.format(speed)}×`}
      panelClass="is-compact notebook-speed-buttons"
      panelLabel={t('studio.speed')}
      disabled={disabled}
    >
      {(close) =>
        PLAYBACK_RATES.map((rate) => (
          <MenuOption
            key={rate}
            selected={speed === rate}
            onSelect={() => {
              onChange(rate)
              close()
            }}
          >
            {format.format(rate)}×
          </MenuOption>
        ))
      }
    </NotebookMenu>
  )
}

export function PlayerIcon({
  name,
}: {
  name: 'play' | 'pause' | 'stop' | 'back' | 'forward' | 'volume' | 'muted' | 'slow'
}) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'play' && <path d="m9 5 10 7-10 7Z" fill="currentColor" strokeWidth="0" />}
      {name === 'pause' && <path d="M8 5v14M16 5v14" strokeWidth="3.5" />}
      {name === 'stop' && (
        <rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor" stroke="none" />
      )}
      {name === 'slow' && (
        <>
          <path
            d="M12 3a9 9 0 0 0-2.2 17.73M16 3.94l1.3.8M20.2 7.3l.55 1.45M21 12.6l-.3 1.55M18.9 17.2l-1.05 1.2M14.6 20.55l-1.45.35"
            strokeWidth="2.1"
          />
          <path d="m9.5 7.8 6.5 4.2-6.5 4.2Z" fill="currentColor" strokeWidth="1.2" />
        </>
      )}
      {(name === 'back' || name === 'forward') && (
        <>
          <path
            transform={name === 'forward' ? 'translate(24 0) scale(-1 1)' : undefined}
            d="M4 9a8 8 0 1 1 1 9M4 4v5h5"
          />
          <text
            x="12"
            y="15.5"
            textAnchor="middle"
            fill="currentColor"
            stroke="none"
            fontSize="8"
            fontFamily="system-ui"
            fontWeight="600"
          >
            5
          </text>
        </>
      )}
      {(name === 'volume' || name === 'muted') && (
        <>
          <path d="M11 4 6 8H3v8h3l5 4Z" />
          {name === 'muted' ? (
            <path d="m16 9 5 6m0-6-5 6" />
          ) : (
            <>
              <path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14" />
            </>
          )}
        </>
      )}
    </svg>
  )
}
