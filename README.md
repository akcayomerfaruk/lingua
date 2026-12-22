# Lingua

Güncelleme: 22 Aralık 2026.

Lingua, kendi bilgisayarında çalışan çok dilli bir dil öğrenme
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

`:courseSlug`, `notebook-3` biçimindedir. Arayüz dili
kurs dillerinden bağımsızdır: Türkçe, İngilizce, İtalyanca, İspanyolca, Almanca,
Fransızca.

## Kurulum — Windows / PowerShell

Gerekenler: Git, Java 21, Docker Desktop ve Node.js. Proje kökünde:

```powershell
npm.cmd --prefix frontend ci

if (!(Test-Path -LiteralPath .env)) {
    Copy-Item -LiteralPath .env.example -Destination .env
}
```

`.env` içindeki `GEMINI_API_KEY` alanını kendi anahtarınızla doldurun. AI özellikleri
bu anahtarı kullanır; defter, kelime ve konu kayıtları için gerekmez.
Veritabanı tablolarını sunucu ilk açılışta oluşturur.

## Çalıştırma

```powershell
.\start-lingua.bat
```

Başlatıcı Docker'ı, PostgreSQL'i, Java sunucusunu (**8020**) ve arayüzü (**5173**)
açar. Çalışan servisleri ikinci kez başlatmaz; port doluysa başka bir porta kaymaz.
İlk açılışta bir hesap oluşturulur.

## Öğrenme, AI ve veri

- Kelime/konu durumları `new`, `learning`, `reviewing`, `learned` şeklindedir.
  Öğrenme tamamlanınca ilk tekrar +1 gün; sonraki başarılı planlı tekrarlar
  +3, +7, +14, +30 gün sonrasına planlanır. Son tekrar tamamlanınca mezun olunur.
  Bunlar sabit ürün kurallarıdır; kişiye özel bilimsel bir hafıza ölçümü değildir.
- AI için her yetenekte tek kayıtlı model kullanılır; otomatik başka modele
  geçiş yoktur. Kelime/konu önerileri kullanıcı kaydetmeden deftere eklenmez.
- Okuma, yazı, sohbet, konuşma,
  shadowing ve telaffuzun geçici içeriği yenileme/çıkışta geri getirilemez.
- Defterler PostgreSQL'de, Docker'ın `lingua_postgres-data` biriminde tutulur.
  `docker compose down -v` bu birimi, yani bütün verileri siler.
- Başlatıcı son otomatik yedek 24 saatten eskiyse `backups/` altına yenisini alır ve
  son beşini saklar. Elle alınan yedekler silinmez. Yedekler aynı disktedir; komutlar
  [backend/README.md](backend/README.md) içindedir.
- `.env` yedeğe dahil değildir; yedek dosyası kişisel verilerinizi içerir.

Her kullanıcı kendi hesabıyla girer ve yalnız kendi defterlerini görür. Uygulama yerel
kullanım içindir; internete açık dağıtım için hazırlanmamıştır. AI ile işlenen seçili
içerik Gemini'ye gönderilir. Anahtar tarayıcıya veya GitHub'a konulmaz.

## Kontroller ve belgeler

```powershell
# Sunucu testleri (Docker gerekir)
Push-Location backend
.\mvnw.cmd verify
Pop-Location

# Arayüz
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run test:e2e
```

Tarayıcı testleri Edge, geçici veritabanı ve sahte AI ile 8022/5179 portlarında çalışır.
Gerçek Gemini kalitesi ve mikrofon ayrıca denenir.

- [Sunucu rehberi](backend/README.md): çalıştırma, yedekleme ve geri yükleme.
- [Arayüz rehberi](frontend/README.md): geliştirme, bileşenler ve tarayıcı testleri.
- `method/`: 3 Ekim 2026 tarihli araştırma/tasarım analizleri; güncel özellik
  listesi veya bilimsel öğrenme-etkililiği kanıtı değildir.

`output/`, `.playwright-cli/`, `.env`, veritabanı ve yerel yedekler Git dışında
tutulur; commit ve push bunları paylaşmaz.
