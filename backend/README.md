# Lingua — Backend

FastAPI, SQLAlchemy 2.0, SQLite ve Pydantic v2. Güncel durum: 23 Ekim 2026.

## Kurulum ve çalıştırma

Proje kökünden kurulum:

```powershell
py -3.13 -m venv backend/.venv
./backend/.venv/Scripts/python.exe -m pip install -r backend/requirements-lock.txt
```

Mevcut sanal ortamı yeniden oluşturmayın. Kilit dosyası Windows Python 3.13
ortamını ve test araçlarını içerir; `requirements.txt` çalışma bağımlılıklarının
daha geniş tanımıdır. Kök `.env` için [ana README](../README.md) dosyasını okuyun.

Backend klasöründe, 8010'da başka Lingua servisi çalışmıyorken:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
```

Geliştirmede otomatik kod yenileme için aynı komuta `--reload` eklenebilir.
`start-lingua.bat` bunu eklemez. Sağlık: `http://127.0.0.1:8010/health`;
etkileşimli API şeması: `http://127.0.0.1:8010/docs`.

## Katmanlar ve başlatma

Akış `routers → crud → models/services` şeklindedir; Pydantic modelleri
`schemas` altındadır. `app.main` importu DB oluşturmaz. `main.lifespan`
başlangıçta kurtarma/yedek kontrolü, tablo kurulumu, `ensure_schema()` ve
kanıtlanabilir tarihsel aktivite aktarımını yürütür.

Varsayılan DB `backend/lingua.db`; ayrı test/araç veritabanı
`LINGUA_DATABASE_URL` ile seçilir. Alembic yoktur. Göçler idempotent ve veri
koruyucu olmalıdır. Mevcut kullanıcı veritabanı test amacıyla sıfırlanmaz.

## Başlıca tablolar

| Tablo/grup | Sorumluluk |
|---|---|
| `languages`, `courses`, `course_helpers` | Dil kataloğu ve bağımsız defter kurulumu |
| `words`, `word_meanings` | Kelime, kalıcı UID, telaffuz ve çok dilli anlamlar |
| `topics` | Kişisel konu, açıklama, seviye ve kalıcı UID |
| `labels`, `word_labels`, `topic_labels` | Kurs/kapsam bazlı etiketleme |
| `context_lessons` | Güncel kelime/konu ders içeriği, deneme ve ilerleme |
| `study_activities` | Güncel tamamlanma olayları ve istatistiklerin ana kaynağı |
| `ai_settings`, `ai_suggestion_cache` | Model tercihi ve kabul edilerek kaydedilen öneri cache'i |
| `practice_sessions` | Kalıcı dinleme ve uyumluluk için korunan geçmiş |
| `completion_receipts`, `user_preferences` | İçeriksiz 24 saatlik tamamlanma onayı ve korunmuş istatistik tercihi |
| `learning_*`, `review_*` | Tarihsel motor kayıtları; güncel üretim motoru değildir |

Kelime ve konu durumları `new / learning / reviewing / learned` biçimindedir.
Manuel durum seçimi new/learning ile sınırlıdır; diğer durumlar çalışma akışıyla
oluşur. Kurs PATCH yalnız `order_index` kabul eder. Diller/kapak oluşturma
sonrasında değiştirilemez. Güncel tamamlanma `services/study.py` üzerinden
durum, takvim ve aktiviteyi tek transaction'da yazar.

## API aileleri

`/languages/{course_id}/...` yolundaki kimlik bir **Course ID**'dir.

| Yol | Kullanım |
|---|---|
| `/languages`, `/languages/catalog` | Kurslar ve dil kataloğu; kesin yollar için Swagger |
| `/languages/{course_id}/words`, `/topics`, `/labels` | CRUD, sayfalama/sayılar, etiketler |
| `/languages/{course_id}/words/suggest`, `/words/suggest/details`, `/topics/suggest` | AI form önerileri |
| `/languages/{course_id}/learning-path` | Gündem, kelime/konu dersleri, açma/aksiyon/ses |
| `/languages/{course_id}/reading` | Geçici parça, sorular, açıklama, toplama ve bitirme |
| `/languages/{course_id}/practice` | Dinleme, bağımsız pratik, ses ve oturum aksiyonları |
| `/languages/{course_id}/stats` | Günlük aktivite ve gün ayrıntısı |
| `/settings/ai` | Yetenek başına model tercihi |
| `/settings/privacy`, `/settings/backup`, `/settings/restore/inspect`, `/settings/restore` | UI'da gösterilmeyen teknik bakım yolları |

`learning-sessions`, `review-sessions`, `topic-study` ve eski word review
yolları üretimde OPTIONS dışındaki yöntemlerde 410 döner. Eski uyumluluk
testleri `legacy_study=True` ile çalışır. Yeni işlev bu yollara bağlanmaz.

## Veri, AI ve doğrulama

Kalıcı dinleme dışındaki geçici pratik içeriği DB'ye yazılmaz. Okuma tarayıcı
belleğinde; yazı/sohbet/konuşma/shadowing/telaffuz backend işlem belleğindedir.
Model/anahtar davranışı `services/ai_config.py` ve `practice_ai.py` içindedir:
DB tercihi ortamdan önce gelir; her yetenekte tek model, otomatik geçiş yoktur.

Otomatik SQLite snapshot, açılış ve saatlik bakımda aynı 24 saat koşulunu
kullanır; son beş otomatik kopya korunur. Teknik restore önce dosyayı doğrular,
sonra sonraki başlangıca hazırlar; kurtarma kopyası ve journal ile korunur.
`.env`/API anahtarı yedeğe dahil değildir. Bakım UI'sı kaldırılmıştır.

Backend klasöründe:

```powershell
.\.venv\Scripts\python.exe -m pytest
```

Windows geçici klasör izin sorununda ayrı bir depo içi `--basetemp=.pytest-local-tmp`
kullanılabilir. Testler in-memory veya geçici dosya DB'leri kullanır.
Gerçek sağlayıcı değerlendirmesi ancak ayrıca istenirse çalıştırılır:
`scripts/evaluate_answers.py` varsayılan olarak çevrimdışıdır.

[Frontend](../frontend/README.md) · [Ana rehber](../README.md)
