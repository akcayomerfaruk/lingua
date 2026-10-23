import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Label, LanguageBrief, Word } from '../types'
import { LabelBadge } from './LabelBadge'
import { labelColor } from './labelColors'
import { LoadingBar } from './LoadingBar'
import { WordNotebookDetail } from './NotebookDetail'
import { EntryDialog, EntryFormActions, EntryNavigation } from './EntryDialog'


export function WordPreviewDrawer({
  word,
  loading,
  mode,
  navigating,
  editContent,
  editFormId,
  editSubmitting,
  meaningLangs,
  targetLang,
  allLabels,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  onAddLabel,
  onRemoveLabel,
  onEdit,
  onCancelEdit,
  onDelete,
  onClose,
}: {
  word: Word | undefined
  loading: boolean
  mode: 'preview' | 'edit'
  navigating: boolean
  editContent?: ReactNode
  editFormId?: string
  editSubmitting?: boolean
  langCode?: string
  meaningLangs: LanguageBrief[]
  targetLang?: LanguageBrief
  allLabels: Label[]
  hasPrevious: boolean
  hasNext: boolean
  onPrevious: () => void | Promise<void>
  onNext: () => void | Promise<void>
  onAddLabel: (labelId: number) => void
  onRemoveLabel: (labelId: number) => void
  onEdit: () => void
  onCancelEdit: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [labelPickerOpen, setLabelPickerOpen] = useState(false)
  const labelPickerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!labelPickerOpen) return
    function close(event: MouseEvent) {
      if (!labelPickerRef.current?.contains(event.target as Node)) setLabelPickerOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [labelPickerOpen])
  const availableLabels = word ? allLabels.filter(label => !word.labels.some(current => current.id === label.id)) : []
  return <EntryDialog title={t(mode === 'edit' ? 'words.editTitle' : 'editor.viewWord')} eyebrow={t('notebook.eyebrow')} busy={editSubmitting}
    onClose={onClose} entryKey={word?.id}
    navigation={mode === 'preview' ? <EntryNavigation hasPrevious={hasPrevious} hasNext={hasNext} onPrevious={onPrevious} onNext={onNext} busy={navigating} /> : undefined}
    footer={word && (mode === 'edit' ? <EntryFormActions formId={editFormId!} submitting={Boolean(editSubmitting)} submitLabel={t('common.save')} submittingLabel={t('common.saving')} onCancel={onCancelEdit} /> : <><button type="button" className="entry-dialog-delete" onClick={onDelete}>{t('common.remove')}</button><button type="button" className="btn-primary" onClick={onEdit}>{t('common.edit')}</button></>)}>
    <LoadingBar active={loading} label={t('common.loading')} />
    {loading || !word ? <div className="min-h-48" /> : mode === 'edit' ? editContent : <div className="entry-reader" key={word.id}>
      <WordNotebookDetail word={word} meaningLangs={meaningLangs} targetLang={targetLang} showCaption={false} />
              <details className="entry-more mt-5 text-left"><summary>{t('detail.manageLabels')}<span aria-hidden="true">+</span></summary><section className="pt-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {t('nav.labels')}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  {word.labels.map((label) => (
                    <LabelBadge key={label.id} label={label} onRemove={() => onRemoveLabel(label.id)} />
                  ))}
                  {word.labels.length === 0 && (
                    <span className="text-sm text-slate-400">{t('labels.noneAssigned')}</span>
                  )}
                  {availableLabels.length > 0 && (
                    <div ref={labelPickerRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setLabelPickerOpen((value) => !value)}
                        className="grid h-6 w-6 cursor-pointer place-items-center rounded-full border border-dashed border-slate-300 text-sm font-semibold text-slate-500 transition hover:border-sage-400 hover:bg-sage-50 hover:text-sage-700"
                        aria-label={t('labels.addToWord')}
                        title={t('labels.addToWord')}
                      >
                        +
                      </button>
                      {labelPickerOpen && (
                        <div className="absolute bottom-full left-0 z-20 mb-2 max-h-52 min-w-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                          {availableLabels.map((label) => (
                            <button
                              key={label.id}
                              type="button"
                              onClick={() => { onAddLabel(label.id); setLabelPickerOpen(false) }}
                              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-600 transition hover:bg-sage-50 hover:text-sage-700"
                            >
                              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: labelColor(label.color) }} />
                              {label.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section></details>
    </div>}
  </EntryDialog>
}
