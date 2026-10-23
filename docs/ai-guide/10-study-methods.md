# 10 — Tarihsel çalışma motorları ve göç kaydı

Gözden geçirme: 23 Ekim 2026. Aşağıdaki 28 Eylül çalışma programı ve eski
beşli oturum tarifleri tarihsel kayıttır. Aktif davranış [12](12-learning-path-contract.md)
ve [13](13-reliability-contract.md) tarafından belirlenir.

Güncel durumlar new/learning/reviewing/learned; üretim motoru ContextLesson ve
services/study.complete'dır. Öğrenme ve tekrarların sayımı study_activities
üzerinden yapılır. Eski not_started/in_progress/done ve learned geçişlerinin
göçü veri uyumluluğudur; kullanıcının güncel beş tekrar yaptığına kanıt değildir.

Eski topic-study ve learning/review session yolları üretimde 410 döner.
Güncel Çalışma merkezi dokuz alandır. Günlük dil ve hazır grammar kataloğu,
eski genel açıklama/arşiv akışları yoktur. Kalıcı dinleme haricindeki geçici
pratik içeriği yeniden açılabilir DB geçmişi değildir.

<details>
<summary>28 Eylül ve sonraki tarihsel geçiş notları</summary>

# Tarihsel çalışma motorları ve öğrenme programı — 28 Eylül 2026

> 4 Ekim: Çalışma merkezi artık on alan içerir. Yeni bağlamla kelime öğrenme,
> başlangıç müfredatı, baloncuk, Günlük dil ve ses çalışmaları için
> [12-learning-path-contract.md](12-learning-path-contract.md) davranış sözleşmesidir.
> Aşağıdaki SRS ve durum kuralları tarihsel kelime/konu motorları içindir.
> 5 Ekim: Bu motorların eski frontend ekranları kaldırıldı. Eski adresler güncel
> çalışmalara veya salt okunur arşive yönlenir; ayrıntı için 12 numaralı belgeye bakın.

> 3 Ekim tasarım kararı: Yeni öğrenme sistemi için önce
> [11-learning-redesign-decisions.md](11-learning-redesign-decisions.md) okunmalı.
> Kullanıcı veri modeli ve yöntemlerin yeniden tasarlanmasına yetki verdi. Bu
> dosya mevcut uygulamanın referansıdır; yeni kararların uygulandığını göstermez.

Bu sözleşme, 06/07 belgelerindeki eski `learned` başlangıcı ve retry-anchor
kurallarının yerini alır. Eski belgeler oturum/attempt geçmişinin teknik referansıdır.

## Öğrenme durumları ve takvim

- Kelime ve konu: `new → learning → reviewing → learned`.
- İlk öğrenmede doğru cevaplar gerekir. Eksik kelime anlamı otomatik başarı sayılmaz;
  kelime öğrenmede kalır. Başarıyla tamamlanan ilk çalışma `reviewing` yapar.
- Tekrar aralıkları başarılı çalışmanın gününden itibaren +1, +3, +7, +14, +30.
  Hatasız örnek: 0, 1, 4, 11, 25, 55. Gün 4 başarısız, gün 5 başarılıysa sıradaki gün 12.
- Soru sonucu tek başına takvimi ilerletmez. Kullanıcı başarılı / aynı aşama yarın /
  tekrarları baştan başlat seçeneklerinden birini seçer. Sıfırlama ilk öğrenmeyi
  tekrarlatmaz; `reviewing`, aşama 0, yarın olur. Kaçırılan gün aşamayı değiştirmez.
- Son başarılı tekrar `learned` yapar; sonraki tarih boşalır.
- Durum menüleri yeni/öğreniliyor seçimleri sağlar; reviewing/learned durumlarına
  menüden geçerek çalışmayı atlamak API tarafından da engellenir.
- Kelime durum menüsünde yalnız `new` ve `learning` seçenekleri bulunur. Mevcut
  durum `reviewing` veya `learned` olsa da menüye seçenek olarak eklenmez;
  kelimenin mevcut durumu satırdaki rozette gösterilir.

## Verinin korunması

`ensure_schema()` içindeki `learning_lifecycle_v2` tek seferlik, transaction içindeki
geçiştir. Eski `learned` ve tarihi dolu kelimeler `reviewing` olur. Aşama, tarih,
retry-anchor, anlam, etiket, kimlik, açık oturumlar ve cevaplar korunur. Anchor
yalnız tarihsel veridir; yeni takvim hesabında kullanılmaz.

Kelime `learned_at` alanının tarihsel ilk öğrenme anlamı korunur. Yeni
`review_completed_at` son tekrarın bitişidir; eski kayıtlara hayali tarih yazılmaz.
Konularda not_started→new, in_progress→learning, done→learned. Eski done tarihleri
`legacy_completed_at` içinde de korunur; bunlar beş tekrar yapıldığı iddiası değildir.

`scripts/check-study-migration.py` asıl DB'yi salt okunur açar, SQLite backup API ile
yedek ve test kopyası oluşturur. Kopyada iki geçiş, tüm eski kolonların beklenen
değerleri, FK ve integrity kontrolü yapılır. Her çalıştırmada farklı bir yedek ve test kopyası oluşturur.

## Günlük akış

Bugün tek bir plan gösterir: kelime öğrenme → kelime tekrarı → konu öğrenme → konu
tekrarı. Gruplar en fazla beş kayıttır. Kullanıcı aşama bağlantılarından serbestçe
geçer; gezinme tamamlandı sayılmaz. Aynı ekranlara Çalışma üzerinden erişilir.
Kelime tekrar grubu bitince kalan kelimeler veya konu öğrenme önerilir. Bugünkü
kelime/konu çalışmaları ve sonraki tarihler açılabilir günlükte gösterilir.

## Konu çalışması

`crud/topic_study.py` iş mantığı, `routers/topic_study.py` API katmanıdır.
`practice_sessions` JSON içinde `program=true`, `kind=learn|review`, beşli sabit
liste, içerik, cevap geçmişi ve kullanıcı kararları saklanır. Kurs ve çalışma türü
başına tek aktif oturum partial unique index ile korunur. Revision ve request_id
eski sekme/tekrar gönderme durumlarında ilerlemenin iki kez yazılmasını engeller.
Normal practice action endpoint'i program oturumlarını değiştiremez.

LLM ilk ders anlatımını ve kural/kullanım/tamamlama/hata düzeltme odaklı çoktan
seçmeli soruları üretir. İlk ders topic.lesson_json içinde saklanır; tekrar farklı
örnekler üretebilir. İlk öğrenmede bütün cevaplar doğru olmalıdır. Tekrarda son
karar kullanıcıya aittir. Geçmiş oturum doğrudan okunabilir; ders yanıtları cevap
gönderilmeden API görünümünden çıkarılır. Konular kursun etiket havuzunu paylaşır;
etiket kimlikleri kurs sahipliğiyle doğrulanır.

## Beş serbest yöntem

Okuma, dinleme, yazı atölyesi, sohbet ve konuşma bağımsız açılır. Seviye otomatik
veya A1–C2; kelime ve konu ayrı ayrı otomatik/elle/seçimsiz olabilir. Bağımsız
serbest kaynak da vardır. Defter seçiminde yalnız reviewing/learned kayıtlar hem
istemcide hem sunucuda kabul edilir. Otomatik seviye seçilen kelimelerde en sık
görülen seviyedir, veri yoksa A2. Bu bir seviye tespit sınavı değildir.

- Okuma/dinleme: içerik, kavrama soruları, açıklamalar; dinlemede ses ve transkript.
- Yazı: deneme, makale, günlük, mektup, görüş; görev önerisi ve metin değerlendirme.
  Geri bildirim görev, düzen, kelime ve dil bilgisi ölçütlerini içerir. Resmi IELTS
  puanı verilmez. Boşluk doldurma yazı formatı bu sürümde eklenmemiştir.
- Sohbet: A1–C2 konuşma, `? / ?? / ! / !!` ile küçük/anlamı etkileyen hatalar ve
  iyi/çok iyi kullanım notları. Notlar alıntı ve açıklama içerir.
- Konuşma: açık mikrofon başlatma, konuşurken geçici kullanıcı/bot transkripti,
  tur sonunda kalıcı kayıt ve mevcut outbox. Mikrofon yalnız açık kullanıcı eylemiyle.
- İçerikten metin seçimi kelime/konu kaydetme araçlarını açar; ayrıca elle ekleme var.
  Kaydetme ilk öğrenme sayılmaz. Sohbet geçmişi sınırlı yükseklikte kayar.

## Doğrulama sınırı

Backend testleri geçici SQLite kullanır. Gerçek DB değiştirilmez; çalışma sunucusu
reload olmadan başlatıldığı için yeni backend kodunun etkinleşmesi yeniden başlatma
gerektirir. Yerel tarayıcı doğrulaması 8011/5175 test kopyasında yapılır.
Gerçek konu içeriği üretimi ayrıca denenmiştir; mikrofon/hoparlör/echo ve barge-in
kabulü cihazda konuşma testi gerektirir. Seçilen AI modelinden otomatik geçiş yoktur.


</details>
