import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from './NavigationIcon'

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

/** As long as the fade in field-message.css. */
const FADE = 180

/** Replaces the browser's own validation bubbles on every form with one in the app's look and language. */
export function FieldMessage() {
  const { t } = useTranslation()
  const id = useId()
  const [problem, setProblem] = useState<{ field: Field; text: string } | null>(null)
  const [leaving, setLeaving] = useState(false)
  const bubble = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    function onInvalid(event: Event) {
      const field = event.target as Field
      event.preventDefault()
      // The browser reports every invalid field; as before, only the first one speaks.
      const first = Array.from(field.form?.elements ?? [field]).find(
        (element) => (element as Field).willValidate && !(element as Field).validity.valid,
      )
      if (first !== field) return
      field.focus()
      const { validity } = field
      const text = validity.customError
        ? field.validationMessage
        : validity.valueMissing || validity.patternMismatch
          ? t('fieldMessage.required')
          : validity.tooShort
            ? t('fieldMessage.tooShort', { count: (field as HTMLInputElement).minLength })
            : validity.typeMismatch && field.type === 'email'
              ? t('fieldMessage.email')
              : field.validationMessage
      setLeaving(false)
      setProblem({ field, text })
    }
    document.addEventListener('invalid', onInvalid, true)
    return () => document.removeEventListener('invalid', onInvalid, true)
  }, [t])

  useLayoutEffect(() => {
    if (!problem || leaving) return
    const { field } = problem
    const { value } = field
    const close = () => setLeaving(true)
    const place = () => {
      // The form can leave the page, or a suggestion can fill the field, without a word from the user.
      if (!field.isConnected || field.value !== value) return close()
      const box = field.getBoundingClientRect()
      const element = bubble.current!
      element.style.left = `${box.left}px`
      element.style.top = `${box.bottom + 8}px`
      element.style.maxWidth = `${Math.max(box.width, 200)}px`
    }
    field.setAttribute('aria-invalid', 'true')
    field.setAttribute('aria-describedby', id)
    place()
    const size = new ResizeObserver(place)
    size.observe(document.body)
    const content = new MutationObserver(place)
    content.observe(document.body, { childList: true, characterData: true, subtree: true })
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    field.addEventListener('input', close)
    field.addEventListener('blur', close)
    return () => {
      field.removeAttribute('aria-invalid')
      field.removeAttribute('aria-describedby')
      size.disconnect()
      content.disconnect()
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
      field.removeEventListener('input', close)
      field.removeEventListener('blur', close)
    }
  }, [problem, leaving, id])

  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(() => setProblem(null), FADE)
    return () => window.clearTimeout(timer)
  }, [leaving])

  if (!problem) return null
  return createPortal(
    <p ref={bubble} id={id} role="alert" className={`field-message ${leaving ? 'is-leaving' : ''}`}>
      <NavigationIcon name="info" />
      {problem.text}
    </p>,
    document.body,
  )
}
