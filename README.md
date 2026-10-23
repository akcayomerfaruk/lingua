# Lingua

Güncelleme: 23 Ekim 2026.

Lingua, tek kişinin kendi bilgisayarında kullandığı çok dilli bir dil öğrenme
defteri ve çalışma yardımcısıdır. Kelime ve konu defterlerini, bağlamla öğrenmeyi,
aralıklı tekrarı ve çalışma istatistiklerini bir arada tutar. Hazır bir müfredat
veya zorunlu öğrenme sırası dayatmaz.

Bir defterin teknik karşılığı **kurs**tur: hedef dil + ana dil + en fazla üç
yardımcı dil. Her kursun kayıtları ve ilerlemesi ayrıdır. Diller ve kapak rengi
oluşturma sırasında seçilir; sonradan yalnız defter sırası değiştirilebilir veya
defter onayla silinebilir. Kelimeler ve konular düzenlenebilir.

## Ekranlar

| Ekran | Adres | İşlev |
|---|---|---|
| Bugün | `/` veya `/languages/:courseSlug/today` | Açık defterin öğrenme ve tekrar gündemi |
| Defterlerim | `/languages` | Defter oluşturma, açma, sıralama ve silme |
| Kelimeler | `/languages/:courseSlug/words` | Çok dilli anlamlar, telaffuz, etiketler, arama/filtre/sayfalama ve CSV aktarımı |
| Konular | `/languages/:courseSlug/topics` | Kişisel konu defteri; arama, etiket, durum ve seviye filtreleri; CSV aktarımı |
| Çalışma | `/languages/:courseSlug/study` | Dokuz çalışma alanına giriş |
| Kelime çalışması | `/languages/:courseSlug/study/vocabulary` | Tanıma, kelime dizme ve cümle kurma; öğrenme ve tekrar |
| Konu çalışması | `/languages/:courseSlug/study/topics` | Kayıtlı kişisel konuyla öğrenme ve tekrar |
| Diğer çalışmalar | `/languages/:courseSlug/study/:mode` | Okuma, dinleme, yazı, sohbet, konuşma, shadowing ve telaffuz |
| İstatistik | `/languages/:courseSlug/stats` | 7/30/90 günlük görünüm, takvim, gün ayrıntısı, kelime/konu ilerlemesi |
| Etiketler | `/languages/:courseSlug/labels` | Kursa ve kullanım kapsamına bağlı etiketler |
| Ayarlar | `/settings` | Metin, canlı konuşma ve dinleme sesi için model seçimi |

`:courseSlug`, örneğin `en-tr` veya `it-tr-en-de` biçimindedir. Arayüz dili
kurs dillerinden bağımsızdır: Türkçe, İngilizce, İtalyanca, İspanyolca, Almanca,
Fransızca. Eski `/learn` ve `/review` adresleri kelime çalışmasına yönlendirilir.

## Kurulum — Windows / PowerShell

Önkoşullar: Git, Node.js/npm ve Python. Kilitli backend ortamı Windows Python
3.13 ile doğrulanmıştır; Vite için uygun Node.js sürümünü Vite paketinin `engines`
alanından kontrol edin. Aşağıdaki komutları proje kökünde çalıştırın:

```powershell
py -3.13 -m venv backend/.venv
./backend/.venv/Scripts/python.exe -m pip install -r backend/requirements-lock.txt
npm.cmd --prefix frontend ci

if (!(Test-Path -LiteralPath .env)) {
    Copy-Item -LiteralPath .env.example -Destination .env
}
```

Yeni kurulumda `.env` içindeki `GEMINI_API_KEY` alanını kendi anahtarınızla
doldurun. AI işlemleri bu anahtarı kullanır; defter CRUD işlemleri için AI
gerekmez. Mevcut `.env` ve `.venv` varsa onları yeniden oluşturmayın.
Backend başlangıcı veritabanını ve idempotent şema geçişlerini hazırlar.

## Çalıştırma

```powershell
.\start-lingua.bat
```

Başlatıcı hazır servisleri kontrol eder; backend **8010**, frontend **5173**
portunu kullanır. Backend 8000'de başlatılmaz. Frontend portu doluysa başlatıcı
başka bir porta kaymaz. Başlatıcının backend'i `--reload` kullanmaz; backend
kodu değiştiğinde yeniden başlatmak gerekir. Çalışan servisleri ikinci kez
başlatmayın. Elle başlatma için alt klasörlerin README dosyalarına bakın.

## Öğrenme, AI ve veri

- Kelime/konu durumları `new`, `learning`, `reviewing`, `learned` şeklindedir.
  Öğrenme tamamlanınca ilk tekrar +1 gün; sonraki başarılı planlı tekrarlar
  +3, +7, +14, +30 gün sonrasına planlanır. Son tekrar tamamlanınca mezun olunur.
  Bunlar sabit ürün kurallarıdır; kişiye özel bilimsel bir hafıza ölçümü değildir.
- AI için her yetenekte tek kayıtlı model kullanılır; otomatik başka modele
  geçiş yoktur. Kelime/konu önerileri kullanıcı kaydetmeden deftere eklenmez.
- Kalıcı defterler, ders ilerlemesi, istatistikler, DB ayarları ve kayıtlı
  dinlemeler `backend/lingua.db` içinde tutulur. Okuma, yazı, sohbet, konuşma,
  shadowing ve telaffuzun geçici içeriği yenileme/çıkışta geri getirilemez.
- Otomatik yedekleme açılışta ve saatlik bakımda kontrol edilir. Son otomatik
  kopyadan 24 saat geçmeden yenisi alınmaz; `backend/backups` altında son beş
  otomatik kopya korunur. Bu kopyalar aynı disktedir. Açık veritabanını sıradan
  dosya kopyasıyla yedeklemek yerine tutarlı SQLite snapshot kullanılmalıdır;
  elle dosya kopyalanacaksa önce backend kapatılmalıdır.
- Ayarlarda Veri ve gizlilik kartı, yedek indirme veya geri yükleme alanı yoktur.
  Teknik bakım API'leri backend'de korunur. `.env` ve geçici içerikler yedeğe
  dahil değildir; yedek veritabanı özel kullanıcı verisi içerir.

Uygulama kimlik doğrulamasız yerel kullanım içindir. AI ile işlenen seçili
içerik Gemini'ye gönderilir; içeriklerin yerelde geçici olması sağlayıcının
veri politikasını tanımlamaz. Anahtar tarayıcıya veya GitHub'a konulmaz.

## Kontroller ve belgeler

```powershell
Push-Location backend
.\.venv\Scripts\python.exe -m pytest
Pop-Location

npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run test:e2e
```

E2E testleri Edge, geçici veritabanı ve sentetik sağlayıcıyla 8012/5178
portlarında çalışır. Gerçek Gemini kalitesi ve mikrofon kabulü ayrı doğrulanır.
Test sayıları için güncel komut çıktısı esas alınır.

- [Backend rehberi](backend/README.md): API, veri modeli, göçler ve testler.
- [Frontend rehberi](frontend/README.md): geliştirme, bileşenler ve tarayıcı testleri.
- `docs/ai-guide/`: yerel teknik rehberler; güncel davranışın ana sözleşmesi
  `13-reliability-contract.md` dosyasıdır. Bu checkout'ta rehberler ve `AGENTS.md`
  yerel Git dışlama listesindedir; yayımlanacaksa ayrıca Git'e eklenmelidir.
- `method/`: 3 Ekim 2026 tarihli araştırma/tasarım analizleri; güncel özellik
  listesi veya bilimsel öğrenme-etkililiği kanıtı değildir.

`output/`, `.playwright-cli/`, `.env`, veritabanı ve yerel yedekler Git dışında
tutulur. Commit/push bunları paylaşmaz; normal `git add .` yeterlidir.
