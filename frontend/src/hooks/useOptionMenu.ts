import { useId, useRef, useState, type RefObject } from 'react'
import type { Option } from '../components/OptionList'
import { useFieldMenu } from './useFieldMenu'

/** The list of a select field: whether it is open and which option the keys are on. */
export function useOptionMenu(
  trigger: RefObject<HTMLElement | null>,
  options: Option[],
  value: string,
) {
  const id = useId()
  const field = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  useFieldMenu(open, field, trigger, list)

  /** Opens at the chosen option. */
  function expand() {
    setActive(
      Math.max(
        0,
        options.findIndex((option) => option.value === value),
      ),
    )
    setOpen(true)
  }

  return { id, field, list, open, setOpen, active, setActive, expand }
}
