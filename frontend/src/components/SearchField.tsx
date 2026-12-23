import type { InputHTMLAttributes } from 'react'

export default function SearchField({
  className = '',
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return (
    <span className={`notebook-search-field ${className}`}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        aria-hidden="true"
        focusable="false"
      >
        <circle cx="10" cy="10" r="6.5" />
        <path d="M14.6 14.6 20 20" />
      </svg>
      <input {...props} type="search" className="notebook-search" />
    </span>
  )
}
