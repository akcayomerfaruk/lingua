/** Small, safe rendering of tutor paragraphs and emphasis; no raw HTML. */
export function StudyText({text}: {text: string}) {
  return <div className="studio-passage study-text">{text.split(/\n\s*\n/).map((paragraph, i) => <p key={i}>{paragraph.split(/(\*\*[^*]+\*\*)/).map((part,j) => part.startsWith('**') && part.endsWith('**') ? <strong key={j}>{part.slice(2,-2)}</strong> : part)}</p>)}</div>
}
