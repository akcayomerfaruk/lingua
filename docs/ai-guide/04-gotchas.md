# 04 — Bilinen tuzaklar ve doğrulama

Güncelleme: 23 Ekim 2026. Güncel güvenilirlik sözleşmesi [13](13-reliability-contract.md).

## Portlar ve süreçler

- Backend 8010'dur; 8000 kullanılmaz. Önce `/health` ve 5173'teki mevcut
  frontend kontrol edilir. Hazır kullanıcı servisleri yeniden başlatılmaz.
- Başlatıcı `scripts/start-lingua.ps1` üzerinden port/sağlık kontrolü yapar.
  Backend `--reload` kullanmaz; kaynak değişince çalışan süreç eski kodu tutar.
  Kullanıcıya yeniden başlatma gerektiğini söyleyin veya geçici DB ile ayrı
  test portu kullanın. Vite'ı `--strictPort` ile çalıştırın.
- Windows'ta açık venv yorumlayıcısı: `backend/.venv/Scripts/python.exe`.
  `npm.ps1` engellenirse `npm.cmd` kullanılır. Root `.env`, ardından backend
  `.env` yüklenir; mevcut işlem ortamı ezilmez. Gerçek anahtar yazdırılmaz.

## Git ve kullanıcı verisi

- `output/`, `.playwright-cli/`, DB/yedekler, `.env`, bağımlılıklar ve test
  çıktıları `.gitignore` içindedir. Normal `git add .` bunları eklemez.
  Önceden izlenen dosyalar için ignore tek başına takipten çıkarma değildir.
- Bu checkout'ta `AGENTS.md` ve `docs/ai-guide/` ayrıca `.git/info/exclude`
  ile yerel dışlanır. Bu kural GitHub'a taşınmaz. Rehberler yayımlanacaksa
  yalnız ilgili yollar bilinçli olarak `git add -f` ile eklenebilir.
- Gerçek `backend/lingua.db` sıfırlanmaz. Göçler `ensure_schema()` içinde
  idempotent ve veri koruyucudur. DB dosyasını test verisiyle değiştirmeyin.
- Açık DB'yi rastgele dosya kopyalamak tutarlı yedek garantisi vermez.
  SQLite backup API'siyle snapshot veya backend kapalıyken kopya kullanılır.

## API ve veri modeli

- `/languages/{course_id}` içindeki ID bir Course kimliğidir; dil kataloğu ID'si değildir.
- Kurs PATCH yalnız order_index kabul eder. Diller ve renk sonradan değişmez.
- Kelime/konu durumları new/learning/reviewing/learned'dır. Son ikisi çalışma
  akışından gelir; UI'da manuel seçenek gibi sunulmaz.
- Kelime UID'si, görünen terim veya tekrar kullanılabilen sayısal ID yerine
  aktivite kimliğinde kullanılır. Silinen kayıt, aynı ID'li yeni kayda bağlanmaz.
- Opsiyonel alanı göndermemek korur; null izinli metni/seviyeyi temizler.
  Zorunlu başlık, durum, sıra ve liste null kabul etmez; listeyi temizlemek için [] kullanılır.
- SQLite tarihleri UTC saklanır; günlük istatistikte `crud/stats.py::_local_day`
  ile yerel gün hesabı yapılır. Başarılı tekrar takvimi gerçek çalışma gününden başlar.
- Başlık/anlam/seviye değişiminde aktif ders 409 study_progress_choice isteyebilir.
  Koruma eski içeriği kullanmak değildir; yenilenmiş içerikte ilerleme korunur.
- Eski öğrenme/tekrar/topic-study ve word review yolları üretimde 410 döner.
  Uyumluluk testi için eski motorun açıkça etkinleştirilmesi gerekir.

## UI, AI ve geçici çalışma

- Konu ekranı Kanban değildir. Kelime/konu liste filtreleri sunucu sayfalamasıyla
  çalışır; bütün çalışma seçicilerinin sayfalandığı varsayılmaz.
- Tüm UI metinleri altı locale'de birlikte güncellenir; sabit anahtar sayısını
  başka belgeye kopyalamak yerine kümeler karşılaştırılır.
- `ConfirmProvider`/`useConfirm` uygulama içi onaydır. Sekmeyi kapatma veya
  yenilemede beforeunload tarayıcı uyarısı kullanılır; özel modal burada mümkün değildir.
- Ayarlarda DataSettings/Veri ve gizlilik kartı yoktur. Teknik bakım API'leri korunur.
- Kaydedilmiş model seçimi env'den önceliklidir. Zincir alanının kalması
  fallback olduğu anlamına gelmez: resolve tek model döndürür, otomatik geçiş kapalıdır.
- AI endpoint'inin erişim logundaki 503 tek başına kota veya Gemini yoğunluğu
  kanıtı değildir. AI_RECEIVE gerçek sağlayıcı HTTP kodunu, AI_FAILURE ağ/zaman
  aşımını, AI_ENDPOINT_FAILURE güvenli uygulama kodunu gösterir; request_id ile
  eşleştirilir. Yerel son-60-saniye sayacı Google projesinin gerçek kotası değildir.
- Geç AI yanıtı değiştirilmiş form taslağına uygulanmaz. Eksik ayrıntı sessizce
  kabul edilmez; kullanıcının taslağı hata sırasında korunur.
- Kelime düzeyindeki accepted_answers kaldırılmıştır; cümle alıştırmasının
  kabul edilen cevapları ayrı sözleşmedir ve kaldırılmaz.
- Geçici çalışma içeriği yenilemede geri gelmez. Heartbeat 30 saniye,
  bağlantısızlık sınırı 30 dakikadır. 24 saatlik tamamlanma onayı içerik taşımaz.
  Okumanın imzalı soru/aday makbuzları farklıdır; şifreleme veya DB geçmişi değildir.

## Testler ve kanıt sınırı

Backend klasöründe `.venv\Scripts\python.exe -m pytest`; frontend klasöründe
`npm.cmd run build`, `npm.cmd run lint`, `npm.cmd run test:e2e` çalıştırılır.
Frontend'de Playwright testleri vardır; “frontend testi yok” eski bir bilgidir.
Test/locale sayıları için güncel çıktı veya tarihli doğrulama kaydı kullanılır.

Windows temp izni için ayrı depo içi `--basetemp=.pytest-local-tmp` kullanılabilir.
Kısıtlı ortamda Python asyncio'nun socketpair/accept açılışında takılması test
başarısızlığı diye yorumlanmaz; aynı izole test normal izinli ortamda doğrulanır.
Bu, gerçek uygulamanın portlarını veya veritabanını değiştirme gerekçesi değildir.

E2E 8012/5178, Edge, geçici DB ve sentetik sağlayıcı kullanır. Gerçek mikrofon,
mobil dokunma, model erişimi/kotası ve AI dilsel kalitesi ayrıca doğrulanır.
Canlı sağlayıcı değerlendirmesi yalnız ayrıca istenirse çalıştırılır.

## 23 Kasım — Ses kaydı doğrulama bağımlılığı

Yeni Telaffuz yüklemeleri gerçek format/süre kontrolü için PATH'teki FFmpeg'i
kullanır (Windows subprocess penceresi gizlidir). FFmpeg yoksa
`audio_decoder_unavailable` güvenli kodu ve kurulum yönlendirmesi gösterilir;
MIME etiketine güvenilerek bozuk kayıt kabul edilmez. Metin/örnek ses/Shadowing
çalışması bu yerel decoder'a bağlı değildir. Testte sahte b'voice-take' yerine
geçerli WAV veya WebM verisi kullanın. Kayıt incelemesinde aynı ses iki kez,
analiz ve bağımsız denetim için seçili Gemini modeline gönderilir. Fiziksel
ses veya gerçek sağlayıcı kabulü sentetik E2E sonucu olarak raporlanmaz.
