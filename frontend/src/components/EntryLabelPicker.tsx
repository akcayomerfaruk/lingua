import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCreateLabel, useLabels } from '../hooks/useLabels'
import { useNotebookPopover } from '../hooks/useNotebookPopover'
import { LabelColorPalette } from './LabelColorPalette'
import { NavigationIcon } from './NavigationIcon'
import { labelColor, LABEL_COLOR_OPTIONS, LABEL_PALETTE } from './labelColors'

export function EntryLabelPicker({
  courseId,
  scope,
  value,
  onChange,
}: {
  courseId: number
  scope: 'word' | 'topic'
  value: number[]
  onChange: (value: number[]) => void
}) {
  const { t } = useTranslation()
  const labels = useLabels(courseId, scope)
  const create = useCreateLabel(courseId, scope)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState(LABEL_PALETTE[0])
  const {
    open: paletteOpen,
    setOpen: setPaletteOpen,
    ref: paletteRef,
    id: paletteId,
    onKeyDown: onPaletteKeyDown,
  } = useNotebookPopover({ place: false, arrows: false })
  const [paletteVisible, setPaletteVisible] = useState(false)
  const nameId = useId()
  const addTrigger = useRef<HTMLButtonElement>(null)
  const colorTrigger = useRef<HTMLButtonElement>(null)
  const colorPanel = useRef<HTMLDivElement>(null)
  const paletteReversed = useRef(false)
  const colorName = LABEL_COLOR_OPTIONS.find(([, value]) => value === color)?.[0]
  const colorLabel = colorName
    ? `${t('labels.color')}: ${t(`labels.colors.${colorName}`)}`
    : t('labels.color')

  useLayoutEffect(() => {
    const panel = colorPanel.current
    const trigger = colorTrigger.current
    if (!paletteVisible || !panel || !trigger) return
    const align = () => {
      const boundary = trigger.closest('.entry-dialog-body')
      const start = boundary?.getBoundingClientRect().left ?? 0
      const width = boundary?.clientWidth ?? document.documentElement.clientWidth
      const anchor = trigger.getBoundingClientRect()
      const panelWidth = panel.offsetWidth
      // Center the arc over the trigger whenever the scroll area is wide enough.
      const ideal = anchor.left + (anchor.width - panelWidth) / 2
      const left = Math.max(start + 8, Math.min(ideal, start + width - panelWidth - 8))
      panel.style.insetInlineEnd = `${anchor.right - left - panelWidth}px`
      panel.style.setProperty(
        '--label-arc-origin-shift',
        `${anchor.left + anchor.width / 2 - left - panelWidth / 2}px`,
      )
    }
    align()
    // Reveal the whole arc up front; otherwise tabbing to a clipped color scrolls the form.
    const boundary = trigger.closest('.entry-dialog-body')
    if (boundary) {
      const hidden = boundary.getBoundingClientRect().top + 8 - panel.getBoundingClientRect().top
      if (hidden > 0) boundary.scrollTop -= hidden
    }
    window.addEventListener('resize', align)
    return () => window.removeEventListener('resize', align)
  }, [paletteVisible])

  useLayoutEffect(() => {
    const panel = colorPanel.current
    if (!paletteVisible || !panel) {
      paletteReversed.current = false
      return
    }
    const animations = panel
      .getAnimations({ subtree: true })
      .filter(
        (animation) =>
          animation instanceof CSSAnimation && animation.animationName === 'label-color-spread',
      )
    if (paletteOpen) {
      // playbackRate keeps its old value until a reversal starts, so the direction is remembered here.
      if (paletteReversed.current) animations.forEach((animation) => animation.reverse())
      paletteReversed.current = false
      panel
        .querySelector<HTMLButtonElement>('[aria-pressed="true"]')
        ?.focus({ preventScroll: true })
      return
    }
    // Closed before the colors moved: there is nothing to play back, and a cancelled animation never finishes.
    const started = animations.filter((animation) => animation.currentTime)
    started.forEach((animation) => animation.reverse())
    paletteReversed.current = started.length > 0
    let closing = true
    void Promise.allSettled(started.map((animation) => animation.finished)).then(() => {
      if (closing) setPaletteVisible(false)
    })
    return () => {
      closing = false
    }
  }, [paletteOpen, paletteVisible])

  async function add() {
    if (!name.trim() || create.isPending) return
    try {
      const label = await create.mutateAsync({ name: name.trim(), color })
      onChange([...new Set([...value, label.id])])
      setName('')
      setColor(LABEL_PALETTE[0])
      setAdding(false)
      setPaletteOpen(false)
      setPaletteVisible(false)
      addTrigger.current?.focus({ preventScroll: true })
    } catch {
      /* The mutation error is displayed below; keep the draft. */
    }
  }
  return (
    <fieldset className="entry-label-picker">
      <legend className="field-label">{t('nav.labels')}</legend>
      <div className="entry-label-options">
        {labels.data?.map((label) => {
          const selected = value.includes(label.id)
          return (
            <button
              key={label.id}
              type="button"
              aria-pressed={selected}
              onClick={() =>
                onChange(selected ? value.filter((id) => id !== label.id) : [...value, label.id])
              }
            >
              <i aria-hidden="true" style={{ backgroundColor: labelColor(label.color) }} />
              {label.name}
              <span className="entry-label-check" aria-hidden="true">
                ✓
              </span>
            </button>
          )
        })}
        <button
          ref={addTrigger}
          type="button"
          aria-expanded={adding}
          onClick={() => {
            setAdding(!adding)
            setPaletteOpen(false)
            setPaletteVisible(false)
          }}
        >
          <NavigationIcon name="plus" />
          {t('labels.new')}
        </button>
      </div>
      {adding && (
        <div className="entry-label-create">
          <div className="entry-label-name">
            <label className="field-label" htmlFor={nameId}>
              {t('labels.namePlaceholder')}
            </label>
            <div className="entry-label-name-control">
              <input
                id={nameId}
                className="input"
                value={name}
                maxLength={100}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void add()
                  }
                }}
              />
              <div className="entry-label-color" ref={paletteRef} onKeyDown={onPaletteKeyDown}>
                <button
                  ref={colorTrigger}
                  type="button"
                  className="btn-ghost entry-label-color-trigger"
                  aria-label={colorLabel}
                  title={colorLabel}
                  aria-expanded={paletteOpen}
                  aria-controls={paletteOpen ? paletteId : undefined}
                  disabled={create.isPending}
                  onClick={() => {
                    if (!paletteOpen) setPaletteVisible(true)
                    setPaletteOpen(!paletteOpen)
                  }}
                >
                  <span aria-hidden="true" style={{ backgroundColor: color }} />
                </button>
                {paletteVisible && (
                  <div
                    id={paletteId}
                    ref={colorPanel}
                    className="entry-label-color-popover"
                    inert={!paletteOpen}
                  >
                    <LabelColorPalette
                      value={color}
                      layout="arc"
                      disabled={create.isPending}
                      onChange={(next) => {
                        setColor(next)
                        setPaletteOpen(false)
                        colorTrigger.current?.focus({ preventScroll: true })
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn-ghost entry-label-create-submit"
            disabled={!name.trim() || create.isPending}
            onClick={() => void add()}
          >
            {t('labels.add')}
          </button>
        </div>
      )}
      {labels.isError && (
        <p role="alert">
          {t('desk.loadError')}{' '}
          <button type="button" onClick={() => void labels.refetch()}>
            {t('insights.retry')}
          </button>
        </p>
      )}
      {create.isError && (
        <p role="alert" className="text-rose-700">
          {t('desk.saveError')}
        </p>
      )}
    </fieldset>
  )
}
