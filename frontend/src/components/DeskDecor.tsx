/** Things that only stand on the desk of Today; nothing depends on them. */
export function DeskCup() {
  return (
    <svg className="today-cup" viewBox="0 0 150 150" aria-hidden="true">
      <circle cx="75" cy="75" r="70" fill="#f7f4ec" stroke="#d6cfbf" />
      <path
        d="M108 88c18 4 30 14 34 26"
        stroke="#b9c7b9"
        strokeWidth="13"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="75" cy="75" r="45" fill="#b9c7b9" />
      <circle cx="75" cy="75" r="37" fill="#7a5a38" />
      <path
        d="M52 66c8-14 26-20 38-12"
        stroke="#a8835c"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  )
}

export function DeskPencil() {
  return (
    <svg className="today-pencil" viewBox="0 0 330 22" aria-hidden="true">
      <path d="M0 4h18v14H0z" fill="#b9715c" />
      <path d="M18 4h12v14H18z" fill="#c1c7bc" />
      <path d="M30 4h262v14H30z" fill="#4f7a63" />
      <path d="M30 9h262v4H30z" fill="#6f9580" />
      <path d="m292 4 30 7-30 7Z" fill="#ecdcc0" />
      <path d="m314 9 8 2-8 2Z" fill="#26332d" />
    </svg>
  )
}
