# 12 — Güncel kelime ve kişisel konu çalışması

Güncelleme: 23 Ekim 2026. Durum/takvim, veri güvenliği ve tamamlanmada
[13](13-reliability-contract.md) önceliklidir. Bağımsız çalışmalar
[09](09-practice-studio.md), tasarım [08](08-notebook-design.md) içindedir.

## Kapsam ve girişler

Kelime/kısa kalıp ve kullanıcının kendi konu defteriyle çalışma vardır.
Hazır müfredat, bilgi beyanı, grammar kataloğu, genel açıklama baloncuğu ve
Günlük dil modu yoktur. Öğrenme sırası veya ön koşul dayatılmaz.

`study/vocabulary` ve `study/topics` seçicileri Öğren/Tekrar et ayrımını kullanır.
Modsuz liste girişinde Tekrar et varsayılandır. `?word=`, `?topic=` veya
`?lesson=` kayıt/ders açabilir; açık mode=learn korunur. Satır eylemi doğrudan
çalışmayı başlatır; altta ikinci seçim onayı yoktur.

Bugün gündemi learning-path/agenda ile word_review, topic_review,
word_learning, topic_learning gruplarını sayfalı alır. Gündem okumak ders
üretmez veya ilerleme değiştirmez. Kelime ve konu aynı NotebookLesson yüzeyini kullanır.

## Kaynak ve ders üretimi

POST `/languages/{course_id}/learning-path/lessons`, kayıtlı word_id veya
topic_id alır. Kelimenin kursun ana dilindeki anlamı, konunun açıklaması veya
başlığı kaynak olur. Kaynak kursa ait olmalıdır. Anlam/terim/seviye/tür uygun
mevcut ders varsa devam eder; gerekli içerik yenilenir. UI'dan anlam override
ile ayrı, kayıtsız bir ders kurulmaz.

Üretimde kayıt güncellenirse geç gelen eski sonuç yayımlanmaz. Ders kartının
kimlik, anlam ve telaffuz bilgileri kayıtlı defterden gelir; sağlayıcı tahmini
kalıcı kaydın üzerine geçirilmez. AI üretimi schema ve örnek/seviye kontrollerinden
geçer; bu kontroller tam dilbilimsel doğruluk garantisi değildir.

## Aşamalar

| Stage | Kullanıcı akışı |
|---|---|
| 0 | Tanıma: anlam, kullanım notu ve ilk altı örnek; eski uzun içerikte daha fazlası açılabilir |
| 1 | Beş doğru kelime dizme |
| 2 | Beş doğru cümle kurma |
| 3 | Tamamlandı: sonuç ve sonraki tekrar tarihi veya mezuniyet |
| 4 | Destek/yanlış eşiğinde tekrara ilişkin devam/önceki basamak seçimi |

Yanıt, ipucu, cevabı göster ve yeni soru ayrı aksiyonlardır. Cevabı göstermek
doğru ilerleme sayılmaz; yeni soruyla devam edilir. Aynı soruda ipucu bir kez
sayılır. Dizme bağımsız hatırlama kanıtı değildir. Yazmada ilk denemede ipucusuz
doğru ve toplam yanıt sayıları ayrı tutulur. Birebir olmayan cevap ortak
anlam değerlendirmesine gider; belirsizlik doğru varsayılmaz.

Üretimde iki bölümün beş doğrusu tamamlanmadan ders bitmez. Geliştirme
kolaylığı yalnız Vite DEV ve backend LINGUA_DEV_STAGE_SWITCH=1 birlikteyken
başlıkların bölüm değiştirmesidir; normal ürünün gereksinimi değildir.

## Devam, restart ve değişiklik

Yarım ders açılışta aynı ilerlemeyle devam eder. Baştan başla ortak ortalanmış
onay kutusunu açar. İptalde taslak/ilerleme korunur; onay denemeyi ve soru
ilerlemesini sıfırlayıp stage 0'a döndürür. Kelime/konunun tekrar takvimi korunur.
Tamamlanmış dersi tekrar çalışmak yeni deneme kimliği oluşturur; son yazma sorusu
yeni bağlamla hazırlanır. Üretim hatasında eski soru yeniymiş gibi sunulmaz.

Kaydın anlamı/başlığı/seviyesi değişince aktif çalışma için ilerlemeyi koru veya
sıfırla seçimi gerekir. Her iki yolda içerik güncellenir; eski anlamla çalışma
seçeneği yoktur. Telaffuz gösterim değişikliği ilerlemeyi koruyarak açık derse
yansır. Revision/CAS kontrolleri eşzamanlı veya geç aksiyonları reddeder.

## Takvim ve istatistik

Tamamlanma services/study.complete üzerinden kayıt, takvim ve study_activities
olayını tek transaction'da yazar. İlk tamamlanma reviewing ve +1 gündür.
Başarılı planlı tekrarlar +3/+7/+14/+30 gün sonra planlanır; son +30 tekrarı
tamamlanınca learned ve next_review_date=null olur. İleri tarihli ek çalışma
takvimi hızlandırmaz. Geçmişte bulunmayan aktivite sonradan uydurulmaz.

Tekrarda en az üç yanlış veya üç yardım varsa tamamlamadan önce devam/geri
basamak seçimi sunulur. +7 basamağından geri dönüş +3 gün planlar.
Bu eşik ve aralıklar ürün kuralıdır; bilimsel kalıcılık puanı değildir.

Günlük sayılar kelime/konu UID'leriyle benzersizdir; ayrı denemeler aynı
gün aynı kaydı çoğaltmaz. Eski learned_at/ReviewEvent verisi yalnız kanıtlanabilen
ölçüde aktarılır. Kalıcı öğrenme ile geçici pratik istatistiği farklıdır.

## API ve test referansı

Learning-path altında GET agenda/lessons/lesson, POST lessons/open/actions/speech
yolları vardır. `schemas/learning_path.py` aksiyon ve revision girişini tanımlar.
Eski öğrenme/tekrar/topic-study API'leri üretimde 410 döner; eski tablolar
uyumluluk içindir. UI'nin eski learn/review adresleri güncel seçiciye yönlenir.

`test_learning_path.py`, `test_reliability.py`, `test_word_alternatives_retirement.py`
ve Edge E2E bu alanın regresyon kaynaklarıdır. Kelime düzeyindeki accepted_answers
kaldırılmıştır; cümle alıştırmasındaki kabul edilen yanıtlar korunur.
Gerçek sağlayıcı kalitesi ve ses/mikrofon kabulü ayrı değerlendirilir.
