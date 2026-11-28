# 02 — Güncel gereksinimler ve doğrulama sınırları

Güncelleme: 23 Ekim 2026. Bu liste mevcut kodun kapsamıdır; eski tasarım
önerileri uygulanmış özellik olarak sayılmaz. Davranış ayrıntısı [13](13-reliability-contract.md).

| Alan | Uygulanan davranış | Kaynak |
|---|---|---|
| Defterler | Oluşturma/açma, sıralama, onaylı silme; diller/kapak oluşturulduktan sonra sabit | `LanguagesPage`, `schemas/language.py` |
| Defter revizyonu (24 Ekim) | İki satırlık yardımcı alan, hizalı sayaçlar; aşamalı dil seçimi, Kod+Ad zorunlu; 8 saniyelik kalıcı undo kaydı | `CurrentNotebook`, `LanguagePicker`, `CourseDeletion` |
| Ortak ikili onay | Evet solda/Hayır sağda; soru metni ve yerelleştirilmiş defter kimliği; dinleme silme/çıkışta ortak yüzey | `ConfirmationDialog`, `ConfirmProvider` |
| Kelimeler | CRUD, çok dilli anlam, telaffuz, seviye/tür, etiket, sunucu arama/filtre/sayfalama, CSV içe/dışa aktarım | `WordsPage`, `crud/word.py` |
| Konular | Kişisel liste defteri, açıklama/seviye/etiket, sayfalama, CSV aktarımı | `TopicsPage`, `crud/topic.py` |
| Durumlar | Kelime/konu için new/learning/reviewing/learned; manuel seçim ilk iki durum | `models/word.py`, `topic.py`, CRUD |
| AI formu | Anlam seçimi + eksiksiz ayrıntı, konu önerisi, taslak revision koruması | `WordForm`, `TopicForm`, suggest servisleri |
| Ortak ders | Tanıma + 5 dizme + 5 yazma, devam, ayrı restart onayı, içerik değişiminde koru/sıfırla | `learning_path.py`, `NotebookLesson` |
| Takvim | İlk +1; başarılı planlı tekrarlarda +3/+7/+14/+30; son tamamlamada learned | `study.py`, `schedule.py` |
| Bağımsız çalışma | Okuma, dinleme, yazı, sohbet, konuşma, shadowing, telaffuz | `PracticeHubPage`, ilgili CRUD |
| Dinleme | Kalıcı içerik/ses/geçmiş; tekrar açma ve silme | `ListeningHistory`, `practice.py` |
| Geçici içerik | Etkin okuma tarayıcı belleğinde; diğer bağımsız geçici çalışmalar işlem belleğinde; çıkış koruması | `ReadingPage`, `transient_practice.py` |
| Okuma geçmişi | İsteğe bağlı kurs bazlı kayıt, başlık araması, özgün metin ve soru sonuçlarını açma, onaylı silme | `ReadingHistoryPage`, `reading_history` |
| İstatistik | Günlük benzersiz kelime/konu, isteğe bağlı pratik tamamlanması, takvim/dönem/gün ayrıntısı, iki ilerleme özeti | `stats.py`, `StatsPage` |
| Ayarlar | Yetenek başına tek model; otomatik model geçişi yok | `AISettingsPage`, `ai_config.py` |
| Veri güvenliği | İdempotent göç, UID, 24 saatlik onay, 24 saat arayla son beş otomatik snapshot, teknik restore journal | `database.py`, `activity.py`, `backups.py` |
| Dil/tasarım | Altı eşit locale anahtar kümesi; defter teması ve ortak erişilebilir dialog | `i18n`, `Modal`, stil dosyaları |

## Etkin kapsam dışı

- Hazır grammar kataloğu, zorunlu müfredat ve kullanıcı bilgi profili.
- Günlük dil modu, genel açıklama baloncuğu ve eski çalışma arşivi.
- Eski üç sütunlu konu Kanban'ı ve eski Learn/Review motorlarının üretim API'leri.
- Ayarlarda Veri ve gizlilik kartı, yedek indirme/dosya seçme/restore kontrolleri.
- Otomatik model fallback'i, sözlük/çeviri kalite düşürme yolu, runtime Hugging Face.
- Kimlik doğrulama, çok kullanıcılı internet dağıtımı, bilimsel kalıcılık puanı.

Teknik gizlilik/yedek/restore API'leri ve bazı tarihsel tablolar korunur.
Geçici çalışma istatistik tercihi varsayılan kapalıdır; kartın kaldırılması
mevcut tercihi veya geçmiş istatistikleri otomatik silmez/değiştirmez.

## Kabul ve kanıt

Backend pytest, TypeScript/Vite build, ESLint ve Edge Playwright farklı
kontrollerdir. Birinin geçmesi diğerlerini kanıtlamaz. Test sayıları komut
çıktısından alınır; eski 91/122/139 gibi sayılar güncel toplam olarak kullanılmaz.

Güncel test dosyaları `backend/tests/` ve `frontend/e2e/` içindedir.
E2E geçici DB ve sentetik sağlayıcı kullanır. Gerçek Gemini erişimi, dilsel
değerlendirme kalitesi, mikrofon/hoparlör, gerçek mobil dokunma ve kullanıcı
verisinde restore ayrıca kabul gerektirir. Son tarihli sonuçlar
[13](13-reliability-contract.md) içinde tarihleriyle kaydedilir.
