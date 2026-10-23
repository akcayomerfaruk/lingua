# 01 — Mimari ve dosya haritası

Güncelleme: 23 Ekim 2026. Davranış kaynağı [13](13-reliability-contract.md).

## Çalışma katmanları

Frontend React SPA, backend FastAPI ve SQLAlchemy, kalıcı depo SQLite'tır.
Backend katmanları router → CRUD → model/servis akışını izler.
Pydantic giriş/çıkış sözleşmeleri `schemas` içindedir. `app.main` importu DB
oluşturmaz; şema, kurtarma ve aktivite aktarımı `main.lifespan` içindedir.

| Değiştirilecek alan | Başlıca dosyalar |
|---|---|
| Başlatma/portlar | `start-lingua.bat`, `scripts/start-lingua.ps1`, `scripts/run-backend.bat`, `scripts/run-frontend.bat` |
| DB ve göç | `backend/app/database.py`, `models/` |
| Kelime/konu/etiket | `routers/words.py`, `topics.py`, `labels.py`; karşılık gelen `crud/` ve `schemas/` |
| Kelime/konu dersi | `crud/learning_path.py`, `services/study.py`, `schedule.py`, `lesson_changes.py` |
| Anlam değerlendirmesi | `services/answer_evaluation.py`, `schemas/learning_path.py` |
| Ortak aktivite/istatistik | `models/activity.py`, `crud/stats.py`, `services/study.py` |
| AI varsayılanı/tercihi | `services/ai_config.py`, `crud/practice.py`, `schemas/practice.py` |
| Sağlayıcı/cache | `services/practice_ai.py`, `suggest.py`, `suggestion_cache.py`, `topic_suggest.py` |
| Bağımsız pratik | `crud/practice.py`, `services/transient_practice.py`, `crud/pronunciation.py` |
| Okuma | `crud/reading.py`, `schemas/reading.py`, `routers/reading.py` |
| Snapshot/restore | `services/backups.py`, `database_upgrade.py`, `routers/maintenance.py`, `crud/maintenance.py` |
| UI yolları/bağlam | `frontend/src/App.tsx`, `components/NotebookShell.tsx`, `WorkspaceLayout.tsx` |
| Kelime/konu listeleri | `pages/WordsPage.tsx`, `TopicsPage.tsx`, `components/NotebookListControls.tsx` |
| Ekleme/görüntüleme/düzenleme | `EntryDialog`, `NotebookDetail`, `WordForm`, `TopicForm`, `AddWordDialog` |
| Onay ve taslak | `ConfirmProvider`, `Modal`, `hooks/useConfirm.ts`, `useDraftGuard.ts`, `TransientNotice` |
| Ders ekranı | `ContextVocabularyPage`, `ContextTopicPage`, `NotebookLesson` |
| Diğer çalışmalar | `PracticeHubPage`, `PracticePage`, `ReadingPage`, `SoundPracticePage`, `LivePractice`, `ListeningHistory` |
| İstatistik/ayar | `pages/StatsPage.tsx`, `AISettingsPage.tsx` |
| Stil/çeviri | `index.css`, `learning-path.css`, `reading.css`, `i18n/` |
| Regresyon | `backend/tests/`, `frontend/e2e/reliability.spec.ts`, `scripts/reliability_server.py` |

`DataSettings`, `LearnPage`, `ReviewPage` ve eski frontend öğrenme/tekrar
istemcileri kaldırılmıştır. Güncel geliştirmede bunlara referans eklenmez.

## Kalıcı ve geçici veri

- `languages`, `courses`, `course_helpers`: dil kataloğu ve kurs kurulumu.
- `words`, `word_meanings`, `topics`, `labels`, `word_labels`, `topic_labels`:
  defter içeriği ve etiketler. Kelime/konu UID'leri istatistik bağlantısında kullanılır.
- `context_lessons`: güncel ders; `study_activities`: içeriksiz aktivite kaynağı.
- `ai_settings`, `ai_suggestion_cache`: model tercihleri ve kabul edilmiş öneriler.
- `practice_sessions`: kalıcı dinleme ve tarihsel uyumluluk kayıtları.
- `completion_receipts`, `user_preferences`: kısa ömürlü onay ve korunmuş tercih.
- Eski `learning_*` ve `review_*` tabloları tarihsel uyumluluk içindir.

Okuma içeriği React belleğinde, bağımsız geçici pratik backend işlem
belleğindedir. Kalıcı dinleme ayrı tutulur. Silinen kaydın aktivite sayısı
korunur; silinen içerik gün ayrıntısında gösterilmez. Kurs silme kendi
aktivitelerini de kaldırır.

## API ve UI yolları

API prefix'i `/languages/{course_id}` bir kursu belirtir. Güncel aileler:
`words`, `topics`, `labels`, `stats`, `learning-path`, `practice`, `reading`.
Global yollar: `/health`, `/settings/ai`, teknik `/settings/privacy`,
`/settings/backup`, `/settings/restore/inspect`, `/settings/restore`.
Kesin yöntem/parametre şeması çalışan servisin `/docs` ekranından okunur.

Üretimde eski learning-sessions/review-sessions/topic-study ve word review
yolları OPTIONS dışındaki yöntemlerde 410 döner; router'ın dosyada durması
üretimde kullanılabilir olduğu anlamına gelmez.

UI: `/`, `/languages`, `/settings`; kurs altında `today`, `words`, `topics`,
`labels`, `stats`, `study`. Çalışma yolları `study/vocabulary`, `study/topics`,
`study/reading`, `study/listening`, `study/writing`, `study/chat`,
`study/speaking`, `study/shadowing`, `study/pronunciation` şeklindedir.
Eski learn/review, grammar ve archive yolları yönlendirme olarak korunur.

## Veri akışı ve güvenilirlik

TanStack Query sunucu durumunu ve invalidation'ı yönetir. Liste sayfalaması
words/topics page API'lerini kullanır; bazı çalışma seçicileri hâlâ
`useTopics` ile tam konu listesini alır. Tüm seçicilerin sayfalandığı iddia edilmez.
Sayfa/dil yüklemeleri lazy'dir. Form revision'ı geç AI yanıtlarını, ders revision'ı
eşzamanlı aksiyonları korur. Şema değişikliği idempotent olmalıdır.

[Backend README](../../backend/README.md) · [Frontend README](../../frontend/README.md)
