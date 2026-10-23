# Lingua — AI Ajan Rehberi (Giriş Noktası)

> Bu dosya, projede çalışan **her AI kodlama ajanı** için giriş noktasıdır (Claude, Codex,
> Antigravity, Cursor vb.). İşe başlamadan önce aşağıdaki yönlendirme tablosundan görevinle
> ilgili rehber dosyayı oku. **Bir özellik ekledin/değiştirdin → ilgili rehber dosyayı güncelle.**

## Proje nedir?

Lingua, çok dilli bir **öğrenme takip** uygulaması: kurs bazlı kişisel konu ve çalışma ilerlemesi,
kişisel kelime bankası (etiketler + çok dilli anlamlar), aralıklı tekrar (SRS) ve istatistikler.
Uygulama bir dil öğrenme defteri ve yardımcıdır; öğrenme sırası veya hazır müfredat belirlemez. AI destekli bağımsız çalışma alanları içerir; güncel ders akışı [12-learning-path-contract.md](docs/ai-guide/12-learning-path-contract.md), tarihsel SRS motorları [10-study-methods.md](docs/ai-guide/10-study-methods.md) belgesindedir.
Tek kullanıcılı, lokal, kimlik doğrulamasız.

## Stack

| Katman | Teknoloji |
|---|---|
| Backend | Python · FastAPI · SQLAlchemy 2.0 · Pydantic v2 (port **8010**) |
| Veritabanı | SQLite tek dosya (`backend/lingua.db`) |
| Frontend | React 19 · TypeScript · Vite · Tailwind CSS v4 (port 5173) |
| Durum | TanStack React Query 5 · react-router · dnd-kit · i18next (6 UI dili) |

## Çalıştırma

⚠️ **Önce kontrol et, sonra başlat:** `http://127.0.0.1:8010/health` cevap veriyorsa backend
**zaten çalışıyor** (kullanıcı genellikle `start-lingua.bat` ile çalıştırır) — yeniden başlatma,
mevcutu kullan. **Ama dikkat:** `start-lingua.bat` backend'i `--reload` OLMADAN başlatır — yani
yeni bir route/endpoint eklediğinde çalışan sunucu onu görmez (`405 Method Not Allowed` alırsın).
Böyle bir durumda kullanıcının backend'ini yeniden başlatması gerektiğini söyle (ya da
doğrulama için ayrı bir portta geçici bir instance aç, test et, kapat — kullanıcının 8010'unu
bozma). Aynı şekilde 5173 açıksa frontend'i yeniden başlatma (Vite port doluysa sessizce
5174'e kayar, karışıklık yaratır). Detay: [04-gotchas.md](docs/ai-guide/04-gotchas.md).

```
# Backend (backend/ içinde) — port 8010, ASLA 8000 değil (8000 başka uygulamada)
.venv\Scripts\uvicorn.exe app.main:app --reload --port 8010

# Frontend (frontend/ içinde)
npm run dev

# İkisi birden (Windows): kökteki start-lingua.bat
```

Test & build:

```
# Backend testleri (backend/ içinde) — güncel sayı pytest çıktısından alınır
.venv\Scripts\python.exe -m pytest

# Frontend build kontrolü (frontend/ içinde)
npm run build
```

## Yönlendirme tablosu — hangi dosyayı ne zaman oku

| Görev | Oku |
|---|---|
| Projeyi ilk kez tanıma, amaç/kapsam | [docs/ai-guide/00-overview.md](docs/ai-guide/00-overview.md) |
| Klasör yapısı, "X'i değiştireceksem hangi dosyalara bakmalıyım", API endpoint listesi | [docs/ai-guide/01-architecture.md](docs/ai-guide/01-architecture.md) |
| Hangi özellikler var/eksik, gereksinim durumu, yapılacaklar | [docs/ai-guide/02-requirements.md](docs/ai-guide/02-requirements.md) |
| "Neden böyle yapılmış?" — mimari kararlar ve gerekçeleri | [docs/ai-guide/03-decisions.md](docs/ai-guide/03-decisions.md) |
| Bağlamla kelime çalışma, kişisel konu defteri, Shadowing / Telaffuz | [docs/ai-guide/12-learning-path-contract.md](docs/ai-guide/12-learning-path-contract.md) |
| Bilinen tuzaklar, kenar durumlar, test/doğrulama notları | [docs/ai-guide/04-gotchas.md](docs/ai-guide/04-gotchas.md) |
| AI form-doldurma altyapısı, model/fallback/cache stratejisi | [docs/ai-guide/05-ai-infrastructure.md](docs/ai-guide/05-ai-infrastructure.md) |
| Tarihsel öğrenme V1/V2 motoru ve uyumluluk testi | [docs/ai-guide/06-learning-sessions-contract.md](docs/ai-guide/06-learning-sessions-contract.md) |
| Tarihsel tekrar V3 motoru ve uyumluluk testi | [docs/ai-guide/07-review-sessions-contract.md](docs/ai-guide/07-review-sessions-contract.md) |

Güncel öğrenme, veri güvenliği, istatistik ve devam davranışı: [13-reliability-contract.md](docs/ai-guide/13-reliability-contract.md).

## Temel kurallar

1. **Port 8010** — backend asla 8000'de çalıştırılmaz.
2. **UI metni değişikliği = 6 locale birden**: `frontend/src/i18n/{en,tr,it,es,de,fr}.json`
   hepsi güncellenir, anahtar sayıları birebir eşit tutulur.
3. **Şema değişikliği**: Alembic yok; `backend/app/database.py::ensure_schema()` içine
   idempotent `ALTER TABLE` adımı eklenir (mevcut `lingua.db` verisi korunmalı).
4. **Katmanlar**: backend'de `routers → crud → models` akışı bozulmaz; router'da iş mantığı yazılmaz.
5. **Değişiklik sonrası**: backend testleri + frontend build çalıştırılır; davranış değiştiyse
   `docs/ai-guide/` altındaki ilgili dosya güncellenir.
6. **AI özelliği (kelime formunda ✨):** kök `.env`'deki `GEMINI_API_KEY` ile çalışır (backend
   `main.py` başlarken yükler). Gemini/cache sağlıklı sonuç vermezse düşük kaliteli sözlük/çeviri
   fallback'i kullanılmaz; frontend "öneri yok" mesajı gösterir. `.env` gitignore'da, asla
   commit'lenmez/pushlanmaz.

## Görsel tasarım

Arayüz değişikliklerinde [docs/ai-guide/08-notebook-design.md](docs/ai-guide/08-notebook-design.md) okunur. Kullanıcı onaylı kırık beyaz–adaçayı çalışma defteri görünümü, eski violet tercihinin yerini almıştır.


## Belge önceliği ve güncel kapsam — 23 Ekim 2026

Davranışta 13, ders akışında 12, görsel tasarımda 08 önceliklidir. 06/07/10
üretimde emekliye ayrılmış motor kayıtları; 11 ve method/ tarihsel tasarım
kaydıdır. Bunlardan kaldırılmış bir özelliği yeniden uygulama gereği çıkarılmaz.
Aktif Çalışma merkezi dokuz alandır; Günlük dil, hazır grammar kataloğu,
genel açıklama baloncuğu, eski arşiv ve konu Kanban'ı yoktur.

Kelime/konu durumları new/learning/reviewing/learned'dır. Kurs dilleri ve kapak
oluştuktan sonra sabittir. Ayarlar yalnız model seçimidir; Veri ve gizlilik
kartı kaldırılmıştır. Otomatik yedekleme açılış/bakımda en az 24 saat arayla,
son beş otomatik kopyayı koruyarak çalışır. Yedek API'leri teknik bakım içindir.

Frontend E2E için frontend/ içinde `npm.cmd run test:e2e` kullanılır; testler
Edge, geçici DB ve sentetik sağlayıcıyla 8012/5178 portlarında çalışır.
Başlatıcı frontend'i strictPort ile açar. Gerçek sağlayıcı/mikrofon kabulü
sentetik testlerden ayrı raporlanır. Sabit test ve locale sayısı yerine
güncel komut çıktısı esas alınır.

output/ ve .playwright-cli/ Git dışıdır. AGENTS.md ve docs/ai-guide/ bu
checkout'ta ayrıca yerel Git dışlama listesindedir; yayımlama istenirse
ayrıca eklenmelidir. Belge içeriğini güncellemek commit/push yetkisi vermez.
