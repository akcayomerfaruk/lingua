import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

/** Replaces the browser's own validation bubbles on every form with one in the app's look and language. */
export function FieldMessage() {
  const { t } = useTranslation()
  const [problem, setProblem] = useState<{ field: Field; text: string } | null>(null)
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
      setProblem({ field, text })
    }
    document.addEventListener('invalid', onInvalid, true)
    return () => document.removeEventListener('invalid', onInvalid, true)
  }, [t])

  useLayoutEffect(() => {
    if (!problem) return
    const { field } = problem
    const close = () => setProblem(null)
    const place = () => {
      if (!field.isConnected) return close()
      const box = field.getBoundingClientRect()
      const element = bubble.current!
      element.style.left = `${box.left}px`
      element.style.top = `${box.bottom + 8}px`
      element.style.maxWidth = `${Math.max(box.width, 200)}px`
    }
    field.setAttribute('aria-invalid', 'true')
    place()
    const observer = new ResizeObserver(place)
    observer.observe(document.body)
    // The form can leave the page while its field is being corrected.
    const removal = new MutationObserver(place)
    removal.observe(document.body, { childList: true, subtree: true })
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    field.addEventListener('input', close)
    field.addEventListener('blur', close)
    return () => {
      field.removeAttribute('aria-invalid')
      observer.disconnect()
      removal.disconnect()
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
      field.removeEventListener('input', close)
      field.removeEventListener('blur', close)
    }
  }, [problem])

  if (!problem) return null
  return createPortal(
    <p ref={bubble} role="alert" className="field-message">
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
        <circle cx="10" cy="10" r="7.5" strokeWidth="1.5" />
        <path d="M10 6.2v4.6m0 2.8v.1" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      {problem.text}
    </p>,
    document.body,
  )
}
