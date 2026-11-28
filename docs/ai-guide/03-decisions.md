# 03 — Mimari kararlar ve gerekçeleri

24 Ekim eki: K27 aşağıdaki daha eski ikili onay etiketleri ve anında UI defter
silme anlatımlarının önüne geçer. Tarihsel kayıtlar korunur.

Gözden geçirme: 23 Ekim 2026. Aktif davranışta [13](13-reliability-contract.md)
önceliklidir. Aşağıda GEÇERSİZ/TARİHSEL olarak işaretlenen kararlar mevcut
ürün gereksinimi değildir; karar geçmişini korumak için tutulur.

> "Neden böyle yapılmış?" soruları için. Bu dosya append-only tarihçe gibi tutulur:
> yeni bir mimari karar alındığında sonuna bölüm eklenir; eski karar geçersizleşirse
> açıkça "GEÇERSİZ" notu düşülür.

## K1 — Uygulama içinde öğretmen AI yok — TARİHSEL / GEÇERSİZ

> 23 Ekim 2026: AI yalnız form yardımcısı değildir; bağımsız üretim, değerlendirme, sohbet ve ses alanları vardır. Güncel kapsam K26 ve 00 numaralı rehberdedir.
> Aşağıdaki eski açıklama tarihsel kayıttır.

Öğretim, uygulamadan bağımsız AI sohbetlerinde yapılır. Lingua'nın ana işi takip etmektir:
müfredat ilerlemesi, kelime bankası, SRS ve istatistik. Kelime formundaki AI yalnızca veri
girişini hızlandıran bir form-doldurma yardımcısıdır; sohbet, öğretmen veya açık uçlu asistan
değildir.

## K2 — Tek kullanıcı, lokal, auth yok

Uygulama tek kişinin bilgisayarında çalışır. Kimlik doğrulama, kullanıcı tablosu ve deployment
altyapısı bilinçli olarak yoktur. SQLite tek dosya kullanılır; yedek almak için
tutarlı SQLite snapshot kullanılır. Otomatik kopyalar en az 24 saat arayla alınır, son beşi korunur. Düz dosya kopyası için backend önce kapatılmalıdır.

## K3 — Backend portu 8010

Kullanıcının 8000 portunda başka bir kalıcı uygulaması vardır. Backend her zaman 8010'da
çalışır. `frontend/.env` (`VITE_API_URL`) ve `api/client.ts` default'u buna göre ayarlıdır.

## K4 — Alembic yerine `ensure_schema()`

Projede Alembic yok. Şema değişikliği gerektiğinde model güncellenir ve
`backend/app/database.py::ensure_schema()` içine idempotent `ALTER TABLE` / tablo oluşturma
adımı eklenir. Mevcut `lingua.db` gerçek kullanıcı verisidir; migration kodu veriyi korumalıdır.

## K5 — Kurs modelinin evrimi

Başlangıçta `languages` tablosu doğrudan öğrenilen dili temsil ediyordu. Sonra hedef+ana+yardımcı
dil kombinasyonlarını desteklemek için kurs kavramı geldi. Güncel modelde dil kataloğu ve kurs
ayrıdır: `languages` saf dil kataloğudur, `courses` hedef dil + ana dil + yardımcı dilleri taşır.

Tarihsel uyumluluk nedeniyle API prefix'i hâlâ `/languages/{course_id}/...` biçimindedir.
Buradaki id bir `Course` id'sidir, `Language` id'si değildir.

## K6 — `Language` = saf katalog + ad-hoc diller

Standart 6 dil (`tr/en/it/es/de/fr`) idempotent seed edilir. Kullanıcının kurs kurulumunda eklediği
özel diller `is_catalog=False` ile FK hedefi olarak yaşayabilir ama standart dropdown kataloğuna
girmez.

## K7 — Anlamlar ayrı tablo

Kelime anlamı tek alan değildir. Kursun ana dili ve yardımcı dillerinin her biri için
`word_meanings` içinde ayrı satır tutulur: `(word_id, language_id, value)`. Böylece aynı kelimenin
TR/EN/DE gibi farklı dillerdeki karşılıkları kurs kombinasyonuna göre dinamik kalır.

## K8 — Kelime mükerrerliğine izin var

`words.term` üzerinde unique kısıt yoktur. Aynı kelime farklı bağlam/anlamlarla birden fazla kez
eklenebilir. Import akışı çakışmaları kendi seçenekleriyle yönetir.

## K9 — SRS: sabit aralıklar — TARİHSEL / GEÇERSİZ

> 23 Ekim 2026: Sabit aralıklar korunur; eski test/başarısızlık/karar akışı güncel değildir. Güncel tamamlanma ve takvim 13 numaralı sözleşmededir.
> Aşağıdaki eski açıklama tarihsel kayıttır.

SRS algoritması bilinçli olarak basittir: `INTERVALS = [1, 3, 7, 14, 30]`. SM-2/ease factor yoktur.
Eski `Biliyordum/Unuttum` öz değerlendirmesi K20 ile test tabanlı akışa çevrilmiştir. İki ilk test
başarılıysa sonraki aralığa geçilir; başarısızlıkta kullanıcı düzeltme sonrasında yarın aynı aşamadan
yeniden test veya programı baştan başlat kararını verir. Tüm aşamaları bitiren kelime mezun olur.

## K10 — `review_events` ayrı log tablosu — TARİHSEL / GEÇERSİZ

> 23 Ekim 2026: ReviewEvent tarihsel aktarım kaynağıdır. Güncel tamamlanma ve istatistiğin ana kaynağı study_activities tablosudur.
> Aşağıdaki eski açıklama tarihsel kayıttır.

Kelimenin anlık SRS durumu `words` üzerinde, tekrar geçmişi `review_events` tablosunda tutulur.
`course_id` istatistik sorguları kolaylaşsın diye denormalize edilmiştir.

## K11 — İstatistik hesabı client-side

Backend `GET .../stats/daily` ve `GET .../stats/activity` ile günlük aggregate ve gün ayrıntısını sunar. Özet kartlar, streak, haftalık/aylık
görünümler `StatsPage.tsx` içinde client-side türetilir.

## K12 — UI: sıcak çalışma defteri (21 Eylül 2026)

Kullanıcı eski violet/indigo tercihini değiştirerek kırık beyaz–adaçayı paletli defter mock'unu
onayladı. Sistem sans-serif arayüz, Georgia kelime/başlıklar, ince çizgili liste ve uygun ekranlarda dekoratif ayraç kullanılır; Çalışma merkezi başlığında ayraç yoktur. Koyu tema eklenmez. Detay: [08-notebook-design.md](08-notebook-design.md).

## K13 — i18n disiplini

UI metinleri 6 dilde tutulur: `en/tr/it/es/de/fr`. Bir anahtar eklenir veya değişirse 6 locale
dosyası birlikte güncellenir ve anahtar sayıları eşit kalır. Sabit sayım bu belgede tutulmaz; güncel locale anahtar kümeleri karşılaştırılır.

## K14 — Frontend mimari tercihleri

React Query sunucu durumu için ana kaynaktır. Backend şemaları `api/*.ts` ve `types/index.ts`
tarafında typed olarak yansıtılır. Sürükle-bırak için `dnd-kit`, onaylar için
`ConfirmProvider`/`useConfirm` kullanılır; `window.confirm` kullanılmaz.

## K15 — Öğrenme modu — TARİHSEL / GEÇERSİZ

> 23 Ekim 2026: Eski Learn mezuniyet seçimi güncel değildir. Güncel motor tanıma + 5 dizme + 5 yazma ve otomatik transaction ile ilerler.
> Aşağıdaki eski açıklama tarihsel kayıttır.

`learning` durumundaki kelimeler için Learn modu vardır. Oturum egzersiz merdiveni mantığıyla
çalışır ve mezuniyet otomatik değildir; kullanıcı onayıyla kelime `learned` durumuna geçip SRS'e
girer. Eski `mnemonic` fikri aynı gün iptal edilmiştir; formda/modelde aktif değildir.

## K16 — Kelime kartı seslendirmesi ve çalışma sesi ayrı yollardır

Kelime kartındaki SpeakButton, Web Speech API ile tarayıcı/işletim sistemi seslerini kullanır. Dış AI veya çeviri
servisi çağırmaz. İlgili dil için sistemde ses yoksa buton görünmeyebilir; bu bilinen bir ortam
kısıtıdır. Dinleme/çalışma TTS servisi ve canlı konuşma ise Gemini kullanır; bu karar bütün ses akışlarını yerel saymaz.

## K17 — Kelime formunda AI form-doldurma

Kullanıcı, kelime formunda boş alanların hızlı ve tutarlı dolmasını istedi. Saf sözlük verisi
ana dil anlamı, yardımcı dil anlamları, fonetik, kelime kökü ve örnek cümleleri yeterli kalitede
üretemediği için AI form-doldurma kabul edildi.

Güncel davranış:

- Backend `GEMINI_API_KEY` ile Gemini çağırır; key frontend'e gitmez.
- `/words/suggest` önce hafif anlam seçenekleri üretir.
- `/words/suggest/details` seçilen anlam için detay alanlarını doldurur.
- Her yetenekte tek kayıtlı model kullanılır. Eski liste env alanları uyumluluk içindir; otomatik model geçişi yoktur.
- HTTP 200 tek başına başarı sayılmaz; boş, eksik veya geçersiz cevap güvenli hata döndürür. Kullanıcının taslağı korunur.
- Formu dolduran model ve cache kaynağı UI'da gösterilir.

## K18 — GTx/sözlük fallback'i kaldırıldı

Önce Wiktionary/dictionaryapi.dev, sonra GTx tabanlı yedek yol denendi. Bu yollar çoğunlukla
sadece kısa anlam verebildiği, kursun çok dilli alanlarını ve kalite beklentisini karşılamadığı
için kaldırıldı.

Güncel ürün kararı: Gemini/cache sağlıklı sonuç verirse form doldurulur; aksi halde frontend
"öneri yok" mesajı gösterir. Düşük kaliteli sözlük/çeviri fallback'i yoktur.

## K19 — AI öneri cache'i

Gemini ücretsiz katman limitleri hızlı dolduğu için lokal SQLite cache eklendi.
`ai_suggestion_cache` tablosu `ensure_schema()` tarafından oluşturulur. Cache iki ayrı tür tutar:

- `senses`: terim + kurs dil kombinasyonu + prompt versiyonu için anlam seçenekleri.
- `details`: terim + kurs dilleri + seçilen anlam + tür + prompt versiyonu için detaylı form alanları.

Bu ayrım çok anlamlı kelimelerde yanlış anlamın detaylarının başka seçimle karışmasını engeller.
Yeni AI cevapları formda beklerken cache'e yazılmaz; kullanıcı kelimeyi başarıyla kaydedince
formdaki son hali `accepted/saved` kaynağı olarak cache'e yazılır. Böylece kaydedilmemiş veya
kullanıcının düzelttiği öneriler cache'i kirletmez. Düşük kaliteli sözlük fallback'i yoktur.

## K20 — Hugging Face şu an runtime'da yok

Hugging Face için değerlendirme script'i vardır ama uygulama runtime akışına bağlanmamıştır.
Güncel runtime Gemini + SQLite cache + "öneri yok" mesajından oluşur. Hugging Face ileride ancak
kalite, hız, limit ve bakım maliyeti açısından net avantaj sağlarsa provider katmanına eklenmelidir.

## K21 — Kalıcı öğrenme oturumu V1 — TARİHSEL / GEÇERSİZ

> 23 Ekim 2026: Eski kalıcı öğrenme V1 motoru üretimde emekliye ayrılmıştır; learning-sessions yolları 410 döner.
> Aşağıdaki eski açıklama tarihsel kayıttır.

Öğrenme partisinin frontend belleğinde kaybolmaması için kurs başına tek aktif, SQLite'ta kalıcı
session uygulanmıştır. Backend partinin, FIFO kuyruğun, güncel attempt token'ının ve choice
seçeneklerinin kaynak gerçeğidir. Henüz hiçbir cevap verilmemiş küçük bir parti, sonradan
`learning` yapılan kelimelerle en fazla 5'e tamamlanabilir; ilk cevaptan sonra parti sabitlenir.
Cevap olayı + item geçişi tek transaction'da işlenir;
aynı token idempotent replay, eski token stale attempt olarak ayrılır. Parti sonu mezuniyeti hâlâ
kullanıcı onayı gerektirir. `review_phase`, bakım tekrarı, FSRS ve gelişmiş normalizasyon bu V1'in
kapsamında değildir. Bağlayıcı ayrıntılar: [06-learning-sessions-contract.md](06-learning-sessions-contract.md).

## K22 — Öğrenme V2: açıklanabilir uyarlama, AI'sız değerlendirme — TARİHSEL / GEÇERSİZ

> 23 Ekim 2026: Eski V2 uyarlama/AI olmadan yanıt değerlendirme kararı güncel motor değildir. Güncel semantik değerlendirme ortak AI servisini de kullanır.
> Aşağıdaki eski açıklama tarihsel kayıttır.

Kalıcı `learning_events` verisi kullanılarak geçmişte yanlış yapılan kelimeler yeni partide öne
alınır. Choice çeldiricileri daha önce seçilmiş yanlışlar, aynı sözcük türü, yakın CEFR, ortak etiket
ve yazım benzerliğiyle açıklanabilir biçimde puanlanır; AI çağrısı yapılmaz. Kelimeye ait kullanıcı tanımlı alternatif cevap alanı 8 Ekim 2026 tarihinde kaldırıldı. Typing adımı, örnek cümlede
hedef terim geçiyorsa onu boşluğa çevirerek bağlamlı üretim sorusu gösterir; aksi halde anlam/tanım
prompt'u korunur. Morfoloji ve semantik-yakın cevap tespiti hâlâ kapsam dışıdır.

## K23 — Test tabanlı kalıcı tekrar V3 (uygulandı) — TARİHSEL / GEÇERSİZ

> 23 Ekim 2026: Eski tekrar V3 üretim motoru değildir. review-sessions ve word review yolları 410 döner. Güncel takvim 13 numaralı sözleşmededir.
> Aşağıdaki eski açıklama tarihsel kayıttır.

`Biliyordum/Unuttum` öz değerlendirmesi yerine anlamdan ve bağlamdan iki yazma testi kabul edildi.
Oturumlar 5'li ve kalıcıdır; gecikmiş due kelimeler cezalandırılmadan en eski tarihten alınır.
Başarısız kelimeler oturum sonunda tek tek düzeltilir ve kullanıcı `yarın yeniden test` veya
`programı baştan başlat` kararı verir. Normal gecikmiş başarı gerçek çalışma gününden, başarısızlık
telafisi asıl planlanan tarih çapasından hesaplanır. Program 30 günde biter; bakım tekrarı yoktur.
Öğren/Tekrar sayfalarındaki günlük paneller ile Stats günlük grupları aynı activity kaynağını
kullanır. Öğren ve Tekrar sekmelerinde ayrıca session başlamadan açılabilen `Öğrenilecekler` ve
`Tekrar edilecekler` panelleri vardır; aktif 5'li ile sonraki bekleyen kelimeleri ayrı gruplar ve
durum işaretleriyle gösterir. Kullanıcı tercihi gereği tekrar cevapları önceden maskelenmez.
Bağlayıcı sözleşme: [07-review-sessions-contract.md](07-review-sessions-contract.md).

Uygulama `review_sessions`, `review_session_items` ve `review_attempts` tablolarıyla kalıcıdır.
API katmanı `/review-sessions/current`, `answer`, `open-remediation`, `decision`, `cancel`,
`complete` ve `overview` uçlarını sunar. Gün ayrıntıları `stats/activity` üzerinden Learn,
Review ve Stats ekranlarında gösterilir. Bakım tekrarı, FSRS ve gelişmiş normalizasyon kapsam dışıdır.

## K24 — Kelime bankası sunucu taraflı sayfalanır

Kelime sayısının binlere çıkabilmesi nedeniyle bütün kelimeler frontend'e alınmaz. Liste için hafif
`WordListItem` DTO'su ve sunucu taraflı arama, filtreleme, sıralama ve sayfalama kullanılır. Varsayılan
sıra en eski eklenenden başlar; sayfa boyutu varsayılan 10 olmak üzere 5/10/25/50/100 seçeneklerinden
kullanıcı genelinde saklanır. Ayrıntılı kelime verisi yalnız görüntüleme açıldığında lazy yüklenir.
Görüntülemede sayfa sınırını geçen ileri/geri gezinme, kullanıcıyı listeden koparmadan komşu sayfayı alır.

Kelime ekleme, önizleme ve düzenleme masaüstünde aynı sağ çekmece, mobilde tam ekran panel diliyle
sunulur. Böylece büyük listede bağlam korunur; eski ortalanmış kelime formu tekrar kullanılmaz.

## K25 — Yükleme geri bildirimi gecikmeli ve doğrusal gösterilir

Hızlı yerel isteklerde titreşen yükleme göstergelerini önlemek için genel doğrusal ilerleme göstergesi
150 ms eşikten sonra görünür; isteğe yapay gecikme eklenmez. Sayfa yüklerinde görünür "Yükleniyor"
metni yerine erişilebilir ekran okuyucu duyurusu kullanılır. Mutasyonlarda eylem etiketi korunur ve
buton içi doğrusal ilerleme gösterilir; dışa aktarma ise işlemin niteliğini anlatan ayrı mikro animasyona
sahiptir. Spinner kullanılmaz.


## K26 — Güncel ürün ve güvenilirlik kararları — 23 Ekim 2026

- Ana ürün kişisel dil defteridir; hazır müfredat/ön koşul, Günlük dil ve eski
  genel açıklama/arşiv akışları etkin değildir. AI destekli dokuz çalışma alanı vardır.
- Kurs dilleri ve kapak oluşturma sonrasında değiştirilemez; yönetim sıralama/silmedir.
- Kelime/konu UID'si korunur; tamamlanma study_activities ile aynı transaction'dadır.
- Yarım ders devam eder; Baştan başla ortalanmış ortak onayla yalnız denemeyi sıfırlar.
- Aktif içerik değişiminde koru/sıfırla seçilir; her iki yol güncel içeriği üretir.
- İlk tekrar +1; başarılı planlı tekrarlar +3/+7/+14/+30; son tamamlanma learned'dır.
  Eşikler ürün kurallarıdır; bilimsel hafıza testi veya kalıcılık puanı değildir.
- Geçici metin/ses DB geçmişi oluşturmaz. Kalıcı dinleme ayrı sözleşmedir.
  İçeriksiz 24 saatlik onay bitirmeyi yeniden denemeye yarar.
- Her AI yeteneğinde tek kayıtlı model; otomatik geçiş yoktur.
- Ayarlardaki Veri ve gizlilik kartı ve indirme/restore kontrolleri kaldırılmıştır.
  Teknik bakım API'leri ve kayıtlı istatistik tercihi korunur.
- Açılış ve bakım aynı 24 saatlik otomatik yedek kontrolünü kullanır; son beş kopya kalır.
- Güncel sözleşme [13](13-reliability-contract.md), ekran akışı [12](12-learning-path-contract.md),
  görsel sözleşme [08](08-notebook-design.md) içindedir. Eski karar yeni davranışı geri getirmez.

## K27 — Defter revizyonu ve ortak onay — 24 Ekim 2026

- Yeni dil formunda Kod ve Ad zorunlu, Yerel adı isteğe bağlıdır; hedef/ana/yardımcı
  alanlar aynı formda sırayla etkinleşir. Üst seçim değişince alt seçimler temizlenir.
- Yardımcı diller en az iki satır alan kaplar; uzun metinlerde ortak ölçüm ve eşit
  kart içerikleri menü/sayaç hizasını korur. Ek raf başlığı ve açıklamalar sadeleştirilir.
- İkili onaylar tek `ConfirmationDialog` ile Evet solda/Hayır sağda sunulur;
  ilk odak Hayır'dadır. Çok seçenekli kararlar kendi anlamlarını korur.
- Defter UI silmesi sunucuda 8 saniyelik geri alma penceresi kullanır. Kalıcı veri
  yerinde tutulur, bekleyen defter gizlenir/kapatılır. Yenileme ve sunucu yeniden
  açılışı token/deadline bilgisini kaybetmez. Süre sonunda yazma kapısıyla uyumlu
  bakım temizler. Teknik anında DELETE ve eski kayıtların kimlikleri korunur.
- Yeni ekler mevcut kullanıcı DB'sini sıfırlamaz. Yedekler geriye dönük temizlenmez.
  Kapsam, ekran ekran incelenip kararlaştırılmış gruplar hâlinde uygulanır; detaylı
  yerel revizyon durumu Git dışındaki `revision/` kaydındadır.
