import { useTranslation } from 'react-i18next'
import { useCreateTopic } from '../hooks/useTopics'
import type { Topic } from '../types'
import { TopicForm } from './TopicForm'
import { WordFormDrawer } from './WordFormDrawer'

export function AddTopicDialog({courseId, onClose, onCreated}: {
  courseId:number; onClose:()=>void; onCreated?:(topic:Topic)=>void
}) {
  const {t} = useTranslation()
  const formId = 'topic-add-form'
  const createTopic = useCreateTopic(courseId)
  return <WordFormDrawer eyebrow={t('topics.eyebrow')} title={t('topics.addTitle')}
    formId={formId} submitting={createTopic.isPending} submitLabel={t('topics.add')}
    submittingLabel={t('common.adding')} onClose={onClose}>
    <TopicForm formId={formId} courseId={courseId} saveError={createTopic.isError}
      onSubmit={values => createTopic.mutate(values, {onSuccess:topic => {
        onCreated?.(topic)
        onClose()
      }})}/>
  </WordFormDrawer>
}
