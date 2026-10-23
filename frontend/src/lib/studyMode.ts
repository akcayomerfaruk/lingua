export type StudyMode = 'learn' | 'review'
export function studyMode(value: string | null): StudyMode | null {
  return value === 'learn' || value === 'review' ? value : null
}

