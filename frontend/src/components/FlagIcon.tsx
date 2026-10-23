const LANG_FI: Record<string, string> = {
  en: 'gb', tr: 'tr', it: 'it', es: 'es', de: 'de', fr: 'fr',
}
export function FlagIcon({ lang, className = '' }: { lang: string; className?: string }) {
  const fi = LANG_FI[lang] ?? lang
  return <span className={`fi fi-${fi} rounded-sm ${className}`} style={{ fontSize: '1.1em' }} />
}

