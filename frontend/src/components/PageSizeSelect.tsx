import { MenuOption, NotebookMenu } from './NotebookMenu'

export function PageSizeSelect<T extends number>({
  value,
  sizes,
  onChange,
  label,
}: {
  value: T
  sizes: readonly T[]
  onChange: (size: T) => void
  label: string
}) {
  return (
    <NotebookMenu
      triggerClass="btn-ghost tabular-nums"
      label={`${label}: ${value}`}
      panelLabel={label}
      panelClass="is-compact"
      trigger={value}
    >
      {(close) =>
        sizes.map((size) => (
          <MenuOption
            key={size}
            selected={size === value}
            onSelect={() => {
              close()
              onChange(size)
            }}
          >
            {size}
          </MenuOption>
        ))
      }
    </NotebookMenu>
  )
}
