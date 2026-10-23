# 09 — Bağımsız çalışma alanları

Güncelleme: 23 Ekim 2026. Kelime/konu dersi için [12](12-learning-path-contract.md),
veri/tekrar/tamamlama için [13](13-reliability-contract.md) önceliklidir.

## Etkin alanlar ve saklama

| Alan | UI yolu | İçerik/ilerleme |
|---|---|---|
| Kelime | `study/vocabulary` | Kalıcı ContextLesson; bu belgenin bağımsız pratik motoru değildir |
| Konu | `study/topics` | Kalıcı kişisel konu dersi; eski toplu programlar etkin değildir |
| Okuma | `study/reading` | Parça/soru/seçim/toplama yalnız tarayıcı belleğinde |
| Dinleme | `study/listening` | Kalıcı metin/soru/ses ve geçmiş |
| Yazı | `study/writing` | Backend işlem belleğinde geçici oturum |
| Sohbet | `study/chat` | Backend işlem belleğinde geçici oturum |
| Konuşma | `study/speaking` | Geçici konuşma/ses/transkript; Live bağlantısı |
| Shadowing | `study/shadowing` | Geçici model ses ve tekrar çalışması |
| Telaffuz | `study/pronunciation` | Geçici kayıt/değerlendirme |

Çalışma merkezi dokuz alan gösterir; genel Son çalışmalarım paneli yoktur.
Günlük dil ve hazır grammar kataloğu kaldırılmıştır. Backend'deki `grammar`
adı bazı kişisel konu/uyumluluk yollarında kalır; hazır müfredat anlamına gelmez.

## Ortak hazırlık

YZ hazırlasın veya kendi metni seçilir. Varsayılan üretim kaynağı Serbest
çalışma'dır. Defterimden seçeneği reviewing/learned kelime ve konuları auto veya
manual kullanabilir; sınırlar 20 kelime/5 konudur. Dahil etme grupları bağımsızdır.
Başlangıç seçimleri auto'dur. Seviye/format ortak ReadingSelect kullanır.
Kendi metni seçilince ilgili AI kaynak ayarları gizlenir; seçilmemiş yolun
taslağı gönderilmez. Bir yolun hatası diğer taslağı silmez.

## Geçici pratik sözleşmesi

Bağımsız geçici oturumlar `services/transient_practice.py` içindedir; negatif
oturum kimliği kullanır. Heartbeat 30 saniyedir; 30 dakika bağlantısız kalma
sonrasında içerik temizlenebilir. SPA çıkış ve beforeunload uyarıları vardır.
Backend yeniden başlatması veya sayfa yenileme içerikleri geri yüklemez.

`finish` tercihe bağlı içeriksiz istatistik olayını ve teknik tamamlama onayını
DB transaction'ında yazar; başarısız yazmada içerik hemen silinmez. Başarıdan
sonra metin/ses serbest bırakılır. Aynı revision ile bitirme isteği 24 saatlik
onaydan tekrar yanıtlanabilir. Onay içerik veya transkript taşımaz.

İstatistik tercihi varsayılan kapalıdır; ayarlardaki kontrol kaldırılmıştır.
Mevcut tercih korunur. Teknik `/settings/privacy` API'si hâlâ vardır.
Yerelde geçici saklama, AI'ya veri gönderilmediği anlamına gelmez.

## Okuma

ReadingPage yeni PracticeSession oluşturmaz. Kendi metni boşluk/paragraflarıyla
korunur; AI yolu seviyeyi, temayı, biçimi, uzunluğu ve isteğe bağlı kaynakları
kullanır. Seviye auto için kayıtların seviyesi, yoksa A2 kullanılır.
Beş uzunluk ürün aralığıdır; tam CEFR standardı veya kesin dilsel kalite garantisi değildir.

`/reading/passage` parça, `/questions` tam dört isteğe bağlı soru üretir.
Soruların açıklama/kanıtı imzalı token ile `/answers` üzerinden değerlendirilir.
30 kelimeden kısa metinde soru üretimi reddedilebilir; metin okunabilir kalır.
Soru hatası parçayı silmez; sorular yeniden denenir.

Seçim `/explain` ile bağlamda açıklanır; word/phrase/topic türü seçilebilir.
Belirsiz veya eksik seçim kayıt önermez. `/prepare` gerekli ayrıntıları
tamamlar. Geçici toplama listesi gözden geçirilir ve `/save` tek transaction'da
new kayıtlar oluşturur; başarısızlıkta liste korunur. Bu, öğrenme takvimini
tamamlanmış saymaz. Yeniden kayıtta anlam/konu açıklaması eşleşmesi gözetilir.

Soru/aday token'ları imzalıdır; şifreleme veya kalıcı oturum değildir. İşlem
anahtarı backend yeniden başladığında değişir. Okumanın tamamlanması ayrı
UUID run_id ile `/reading/finish` üzerinden idempotent içeriksiz olay olabilir.
Bu token'lar, CompletionReceipt tablosundaki onayla aynı mekanizma değildir.

## Kalıcı dinleme

Dinleme girişinde YZ hazırlasın, kendi metnim ve çalışma geçmişi vardır.
Tek başlangıç eylemi metin/soru ve ses hazırlığını yürütür. Eksik ses hazırlığı
kalıcı içerikte tekrar denenebilir. Geçmiş arama, durum/sıra, yeniden açma,
metin ve kayıtlı ses bilgisi, onaylı silme sunar. Saatler yerel biçimlenir.
Bitirme dinleme geçmişine döner. Bu içerik ve ses DB yedeğine dahildir.

## AI, API ve doğrulama

Metin/Live/TTS ayrı kayıtlı model seçimleridir; otomatik fallback yoktur.
Live kalıcı anahtar yerine backend'in sınırlı geçici token'ını kullanır.
Mikrofon kullanıcı başlatmadan açılmaz. Ayrı STT servisi varsayılmaz.

`/practice` oluşturma/görünüm, `/actions`, `/heartbeat`, `/discard`, `/audio`,
`/live-token`, `/recordings` yolları ilgili akışı destekler. Tam şema Swagger'dadır.
Eski session'ların router'da bulunması içeriklerinin hâlâ aktif olduğu anlamına gelmez.

Testler: `test_transient_practice.py`, `test_reading.py`, `test_listening_history.py`,
`test_reliability.py`, frontend `e2e/reliability.spec.ts`. Sentetik test gerçek
Gemini ses/dil kalitesini ve gerçek mikrofon/dokunma deneyimini kanıtlamaz.
