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
| Okuma | `crud/reading.py`, `schemas/reading.py`, `routers/reading.py`, `models/reading_history.py` |
| Snapshot/restore | `services/backups.py`, `database_upgrade.py`, `routers/maintenance.py`, `crud/maintenance.py` |
| UI yolları/bağlam | `frontend/src/App.tsx`, `components/NotebookShell.tsx`, `WorkspaceLayout.tsx` |
| Defter geçişi ve geçmiş kaynağı | `components/NotebookNavigationBoundary.tsx`, `hooks/useNotebookNavigation.ts`, `lib/notebookTransition.ts` |
| Başlangıç ve scroll geçmişi | `pages/StartPage.tsx`, `lib/selectedLanguage.ts`, `lib/scrollHistory.ts` |
| Kelime/konu listeleri | `pages/WordsPage.tsx`, `TopicsPage.tsx`, `components/NotebookListControls.tsx` |
| Ekleme/görüntüleme/düzenleme | `EntryDialog`, `NotebookDetail`, `WordForm`, `TopicForm`, `AddWordDialog` |
| Onay ve taslak | `ConfirmProvider`, `Modal`, `hooks/useConfirm.ts`, `useDraftGuard.ts`, `TransientNotice` |
| Ders ekranı | `ContextVocabularyPage`, `ContextTopicPage`, `NotebookLesson` |
| Diğer çalışmalar | `PracticeHubPage`, `PracticePage`, `ReadingPage`, `ReadingHistoryPage`, `ListeningPage`, `PracticeHistoryPage`, `SoundPracticePage`, `LivePractice` |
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

Hazırlanan okuma ve doğrulanmış dört soru SQLite okuma geçmişine yazılır.
Hazırlık taslağı React belleğinde, bağımsız geçici pratik backend işlem
belleğindedir. Kalıcı dinleme ayrı tutulur. Silinen kaydın aktivite sayısı
korunur; silinen içerik gün ayrıntısında gösterilmez. Kurs silme kendi
aktivitelerini de kaldırır.

## API ve UI yolları

API prefix'i `/languages/{course_id}` bir kursu belirtir. Güncel aileler:
`words`, `topics`, `labels`, `stats`, `learning-path`, `practice`, `reading`.
Okuma `POST /reading/questions` ile soruları hazırlar, `POST /reading/history`
ile kaydı tamamlar ve ardından okuma kartını açar.
`POST /reading/history/{run_id}/answer` tek soruyu kontrol edip kaydeder.
`GET /practice/history-page` dinleme satırlarında `audio_duration_seconds` alanını
kayıtlı WAV başlığından hesaplar. Geçerli bir süre yoksa alan null döner.
Global yollar: `/health`, `/settings/ai`, teknik `/settings/privacy`,
`/settings/backup`, `/settings/restore/inspect`, `/settings/restore`.
Kesin yöntem/parametre şeması çalışan servisin `/docs` ekranından okunur.
`words/page?due_only=true` yalnız zamanı gelen tekrarları sayfalar.
`stats/activity?day=YYYY-MM-DD` günlük kelime listelerinin yanında kelime
kimliğine göre öğrenme ve tekrar tamamlanma saatlerini UTC olarak döndürür.

24 Ekim: `course_deletions` geri alınabilir defter silme için token/deadline
tutar. POST `/languages/{id}/deletion`, GET `/languages/deletions` ve POST
`/languages/deletions/{token}/undo` güncel UI yollarıdır. Ortak `active_course`
bağımlılığı bekleyen defteri API'de kapatır; lifespan bakım döngüsü süre sonunda
kalıcı siler. `ConfirmationDialog` ikili onay yüzeyi, `DeletionNotifications`
global Geri al bildirim katmanıdır. Teknik DELETE uyumluluk için kalır.

Üretimde eski learning-sessions/review-sessions/topic-study ve word review
yolları OPTIONS dışındaki yöntemlerde 410 döner; router'ın dosyada durması
üretimde kullanılabilir olduğu anlamına gelmez.

UI: `/` → son geçerli defterin `today` sayfası, yoksa `/languages`;
menüsüz `/languages`, global `/settings`;
kurs altında `today`, `words`, `topics`,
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

## 16 Kasım — Defter URL kimliği

`frontend/src/lib/courseSlug.ts` yeni bağlantıları `notebook-{course.id}`
olarak üretir. Dil kodlarını tireyle birleştirmek artık kimlik kaynağı değildir.
`findCourseBySlug` tekil eski bağlantıları okur; çakışmada defter seçmez.
Backend köken denetimi `main.py::write_contract` içindedir ve CORS izin
listesini paylaşır. Davranış ve doğrulama sınırları için rehber 13'e bakın.


## 23 Kasım 2026 — Konuşma alanı

SpeakingWorkspace tek transkript/outbox/değerlendirme/arşiv akışını; LivePractice
kontrolleri; lib/liveConversation.ts ses kaynakları ve Live protokolünü yönetir.
ConversationTranscript ve ChatLexicon Sohbet ile paylaşılır; ConversationReview
metne dayalı sesli görüşme analizi ve eski değerlendirmeleri gösterir.
Backend services/speaking.py sıralı/sürümlü transkript upsert ve kullanıcı
düzeltmesini, chat_quality.py kaynak alıntılı değerlendirmeyi sağlar.
PracticeAction transcript için message_id, sequence, message_revision,
transcript_status, interrupted, captured_at ve model alır; revise_transcript
aktif kullanıcı kaydını düzeltir. Mevcut /practice/{session_id}/explain hem
Sohbet hem Konuşma mesajını ve isteğe bağlı message_revision değerini doğrular.

## 23 Kasım — Shadowing ve Telaffuz çalışma yüzeyi

`SoundPracticePage.tsx` giriş/geçmiş yönlendirmesini, `SoundWorkspace.tsx` parça
seçimi, medya, kayıt/inceleme ve tamamlamayı yönetir. `lib/soundRecorder.ts`
mikrofonun izin/kayıt/durdurma/çıkış yaşam döngüsüdür. `api/sound.ts` ses ve
kayıt DTO/isteklerini toplar. Metin seçimi ortak ChatLexicon/Reading hattındadır.

`services/sound.py` kanonik metin/parça kimlikleri, editör kontrollü üretim,
sınırlı ses çözme ve gerçek sesli incelemeyi sağlar. `crud/sound.py` referans
seslerinin hazırlanması/okunması ve aynı referansla mod geçişidir.
`crud/pronunciation.py` kimlikli kayıt yükleme, silme ve ses incelemesidir.
Router iş mantığı taşımaz. Yeni `sound_references` arşiv tablosu cümle seslerini,
`pronunciation_takes.details` JSON kolonu kayıt kimliği, süre, referans ve
incelemeyi saklar. ensure_schema eski kayıtlara boş metadata ekler; önceki
sesleri değiştirmez. Geçici oturumdaki sesler yine işlem belleğindedir.


25 Kasım — Kelime girişleri: POST learning-path/lessons ve lessons/{id}/open
isteğe bağlı new_attempt alır. Kelime workspace girişleri true gönderir;
hazırlanan ders için ikinci open gönderilmez. open ayrıca açık içerik
yükseltmesi için refresh_content alır. Varsayılan API uyumluluğu ve konu
devamı korunur; kullanıcıya görünen kelime yeni giriş sözleşmesi 12/13'tedir.
