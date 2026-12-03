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

25 Kasım — Açık kelime/konu dersindeki Geri, aynı seçicinin Öğren veya
Tekrar et sekmesine döner; mode, arama, seviye, tür ve sayfa/ölçek URL
parametreleri korunur. Yalnız lesson/word/topic hedefi kaldırılır. Açık mode
yoksa yüklenmiş dersin review_stage değeri dönüş sekmesini belirler.
Hazırlanıyor ve açılış hatası ekranları da aynı Geri hedefini kullanır.
Açılış hatasında Yeniden dene, aynı kelime veya konu için yeniden açılış
isteği gönderir. URL ve seçiciye dönüş bilgileri korunur.
Seçicideki Geri ise Çalışma ana sayfasına gider. Ayrı Kapat eylemi yoktur;
sonuç ekranının listeye dönüş eylemi aynı seçici parametrelerini kullanır.

Kelime seçicisinde Öğren listesi yeni/öğreniliyor kelimeleri, Tekrar et listesi
yalnız yerel güne göre zamanı gelen kelimeleri gösterir. Seviye ve kelime türü
filtreleri arama ile birlikte sunucuda sayfalamadan önce uygulanır. Tamamlanan
ders seçiciyi günceller. Tekrarlanan kelime sonraki tekrar günü yeniden görünür.
İki sekmede de Kelime ekle bulunur. Bugün öğrenilenler ve Bugün tekrar edilenler
panelleri kursun günlük aktivitesinden beslenir. Aynı kelime için o çalışma
türünün son tamamlanma saatini gösterir.

Bugünün iki kelime listesi numaralı ve içerik yüksekliğine göre boylanır;
uzun listeler panelin içinde kayar. Numara var olan sıralamayı izler; saat,
anlam seçimi, günlük aktivite kaynağı ve kayıt tekilleştirmesi değişmez.

Bugün gündemi learning-path/agenda ile word_review, topic_review,
word_learning, topic_learning gruplarını sayfalı alır. Gündem okumak ders
üretmez veya ilerleme değiştirmez. Bugün ve Tekrar et listelerinde zamanı gelmiş
ve bekleyen kayıtlar gösterilir, planlanan tarih kartta yer almaz. Kelime ve konu
aynı NotebookLesson yüzeyini kullanır.

## Kaynak ve ders üretimi

POST `/languages/{course_id}/learning-path/lessons`, kayıtlı word_id veya
topic_id alır. Kelimenin kursun ana dilindeki anlamı, konunun zorunlu
açıklaması ve başlığı çalışma kaynağıdır. Kaynak kursa ait olmalıdır. Anlam/terim/seviye/tür uygun
mevcut ders içeriği yeniden kullanılır. Kelime ve konu UI girişleri new_attempt=true ile yeni deneme açar. Kaynak değişmişse gerekli içerik yenilenir. UI'dan anlam override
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
| 3 | Tamamlandı: çalışma özeti ve ilgili seçiciye dönüş |

Yanıt, ipucu, cevabı göster ve yeni soru ayrı aksiyonlardır. Cevabı göstermek
doğru ilerleme sayılmaz; yeni soruyla devam edilir. Aynı soruda ipucu bir kez
sayılır. Dizme bağımsız hatırlama kanıtı değildir. Yazmada ilk denemede ipucusuz
doğru ve toplam yanıt sayıları ayrı tutulur. Birebir olmayan cevap ortak
anlam değerlendirmesine gider; belirsizlik doğru varsayılmaz.

İlk yanlışta soru ve giriş aynı kalır, kısa düzeltme tüyosu gösterilir ve
tek bir puanlanabilir yeniden deneme sunulur. Tam referans ve düzeltme ilk
yanlışın DTO'sundan çıkarılır. İkinci yanlış sonuç kartı açar. Benzer yeni
soru yalnız `next` ile üretilir. Belirsiz karar veya sağlayıcı hatası hakkı
tüketmez. Doğru yanıt incelemesi `next` basılana kadar korunur. Beşinci yazma
doğrusu iki bölümü tamamladığı anda takvim ve aktivite yazılır. Son incelemeden
sonraki `next` yalnızca özet aşamasına geçer. Sayfayı yenilemek veya yeniden
girmek yeni deneme açar.

İpucu, ilk `help` sırasında her soru için seçili modelden o cümlenin
dilbilgisel kuruluş sırasını ister. `run.hint_text` aynı soruda yeniden kullanılır.
Güncel ipucu politikası 4'tür. Tam cevabı
vermez. Yanlış açıklaması kullanıcının gerçek cümlesindeki belirli sırayı
ele alır, olası düşünceyi yalnız ihtimal olarak belirtir ve doğru yapının
ilişkilerini açıklar; düşünceyi bildiğini iddia etmez. Bu istem sözleşmesi
gerçek sağlayıcı dilsel kalite garantisi değildir.

Üretimde iki bölümün beş doğrusu tamamlanmadan ders bitmez. Geliştirme
kolaylığı yalnız Vite DEV ve backend LINGUA_DEV_STAGE_SWITCH=1 birlikteyken
başlıkların bölüm değiştirmesidir; normal ürünün gereksinimi değildir.

## Devam, restart ve değişiklik

25 Kasım: Yarım kelime ve konu çalışması yeni girişte devam etmez. Öğren ve Tekrar et
girişleri, doğrudan word/topic/lesson bağlantıları ve sayfa yenilemesi Tanı + 0/5 + 0/5
ile yeni run açar; kayıtlı içerik, tamamlanmış aktiviteler ve tekrar takvimi korunur.
Baştan başla ortak ortalanmış
onay kutusunu açar. İptalde taslak/ilerleme korunur; onay denemeyi ve soru
ilerlemesini sıfırlayıp stage 0'a döndürür. Kelime/konunun tekrar takvimi korunur.
Kelime ve konu çalışmasında Baştan başla, mevcut 5+5 soru setini koruyup
ilerlemeyi sıfırlar ve Tanı'ya döner. Hazır set için sağlayıcı çağrısı yapılmaz.
Onay penceresi yalnız denemedeki ilerlemenin sıfırlanacağını sorar.
Yeni giriş ayrı bir denemedir. İlk oluşturma Tanı ve ilk 5+5 setini birlikte üretir.
Belirli bir hedef dil kalıbını adlandıran konu başlığı dersin kapsamını belirler.
Kayıtlı açıklama bağlam sağlar. Tanı, örnekler ve alıştırmalar başlıktaki yapıyı
işler. İngilizce `reason why` derslerinde bu kalıbı kullanmayan eski ders
materyali ilgili ders tekrar açıldığında yeniden üretilir.
Kayıtlı derste yeni deneme practice_pending=true ile hemen açılır; UI Tanı
okunurken prepare aksiyonuyla yalnız 5+5 alıştırmayı üretir ve editör kontrolünden
geçirir. Açıklama/kalıp/örnek/telaffuz aynı kalır. Son 200 alıştırma cümlesi ve
Tanı örnekleri yeni set için tekrar dışlama bağlamıdır; kalıcı ömür boyu benzersizlik
garantisi değildir. Aynı denemede hazır set yeniden üretilmez. Başarısız hazırlık
Tanı'yı, denemeyi ve takvimi korur; yalnız açık yeniden deneme vardır ve eski
sorularla devam edilmez. Hazır olmadan next kabul edilmez. Kayıtlı içerik/İçeriği
yenile UI'si kaldırılmıştır; eski teknik refresh_content API'si uyumluluk için kalır.
Açıkça yeni deneme istemeyen teknik API çağrıları uyumluluk davranışını kullanır.

25 Kasım ayrımının doğrulaması: 450 backend testi, frontend build ve değişen
TS/TSX/E2E dosyalarının ESLint kontrolü geçti. Üç ders regresyonu ve üç genel
gezinme Edge senaryosu geçti. CLI, Öğren/Tekrar et için kayıtlı Tanı'nın sabit
kalmasını, gecikmiş hazırlıkta okuma/ses erişimini, kota hatası/açık retry'ı,
tek hazırlık isteğini, altı UI dilinde ek üretim olmamasını ve 320px taşmasız
hata görünümünü kontrol etti. Liste 1102px'deyken ders scroll=0 açıldı; uygulama
Geri ve tarayıcı Back listeyi 1102px'ye döndürdü, Forward dersi yine üstten açtı.
Modsuz varsayılan Tekrar et listesi de aynı konuma döndü. Okuma halkası başlangıçta
boştu. Kanıtlar output/study-split-check.js, output/study-default-scroll-check.js
ve output/playwright/practice-preparation-* içindedir. Testler geçici DB/sentetik
sağlayıcıyla yapıldı; gerçek Gemini kalitesi denenmedi, kullanıcı DB'si ve
8010/5173 süreçleri korunmuştur. Çalışan backend reload kullanmadığı için bu
değişikliğin etkinleşmesi Lingua'nın bir kez yeniden açılmasını gerektirir.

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

Günü gelen tamamlanmış tekrar, yanlış ve yardım sayısından bağımsız olarak
normal basamağa ilerler. İstatistikler yardım ve performansı özette gösterir.
Eski seçim aşamasında kalmış denemede tek tamamlama eylemi normal planı uygular.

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

## 21 Kasım — Yapılandırılmış içerik ve değerlendirme

Yeni dersler content_policy=3 taşır. LessonTeaching; kısa overview, 1–4 kullanım
yapısı ve gerektiğinde usage_note/common_mistake içerir. Altı örnek ve 5+5
alıştırma sayısı korunur. Örnekler, iki alıştırma kümesi ve önceki yeni-soru
geçmişi arasında birebir tekrar reddedilir. Üretimden sonra aynı seçili model
native çevirilerin doğallığını/yazımını, tam anlamı, hedef anlam/çekimleri,
konu yapısını ve alternatifleri LessonQualityReview ile inceler. İnceleme,
aynı sıradaki native_texts listesinin son düzeltilmiş metinlerini
de döndürür. Yalnız öğretim açıklaması ve çevirilerin izin verilen alanlarına
uygulanır; hedef cümle, kayıtlı kullanıcı anlamı veya alıştırma şartları
değiştirilemez. Alan sayısı ve son metinler tekrar şema kontrolünden geçer.
Küçük ana dil yazım düzeltmesi doğrudan uygulanabilir; anlam/yapı kusuru
geçerli sayılmaz. Başarısız
şema/incelemede en fazla bir yeniden üretim vardır; ikinci başarısızlıkta
ders veya soru yayımlanmaz. Seviye, sözcük/yapı yasağına dönüştürülmez.

AnswerJudgement; verdict, explanation, checks (meaning/grammar/focus), en
fazla üç somut issue ve corrected döndürür. Anlamın eksik/farklı olması,
odak yapısının bulunmaması veya dilbilgisel hata doğru sayılamaz. Dilbilgisi
cümleyi kendi içinde değerlendirir; yanlış konu yapısı ayrıca focus/anlam
uyuşmazlığıdır. Anlamı, yapıyı ve odağı tam olan yalnız yazım sorunları sunucu
politikasıyla not sayılır; anlam değiştiren yazım hataları bu kapsama girmez.
Çelişkili değerlendirme aynı modelle bir kez onarılır; çözülmezse uncertain
döner. Belirsizlik yanlış/deneme/ilk doğru sayısını etkilemez.

25 Kasım — Kaynak temelli geri bildirim: ana dildeki soru, örnek İngilizce
cevabın önündedir. Referanstaki yaş/alt tür/cinsiyet veya başka bir ayrıntı,
kaynakta yoksa zorunlu değildir; Türkçe O tek başına he/she tercihini dayatmaz.
Gerçek eylem/durum farkı veya açık kaynak ayrıntısı yine değerlendirilir.
try_again kararı ve düzeltilmiş metin önerisi AnswerJudgementReview ile aynı
seçili model tarafından ayrıca incelenir. Bu denetim kanonik cevabı almaz;
yalnız kaynak soru, öğrenci cevabı, çalışma odağı ve önerilen geri bildirimi
görür. Desteksiz iddia varsa en fazla bir onarım yapılır; hâlâ doğrulanamıyorsa
uncertain döner, hatalı öneri yayımlanmaz ve yanlış sayacı artmaz. İnceleme
hatasında doğrulanmamış ilk cevaba düşülmez. Bu, YZ dilsel doğruluk garantisi
değildir; sabit sözlük/eşanlam listesi kullanılmaz.

Yeni answer girişlerinin attempts JSON kaydında soru aşaması/run kimliği,
Türkçe kaynak, referans, çalışma bağlamı ve verilen feedback anlık kopyası
vardır. Dizmede gerçek oluşturulan cümle saklanır. Next/replace/restart bu
kaydı değiştirmez. Eski kayıtların kaybolmuş kaynak/feedback bilgisi uydurulmaz
ve geçmiş yanıtlar yeniden puanlanmaz. Tablo şeması değişikliği yoktur.

Kaynak denetimi doğrulaması: 460 backend testi, son istem açıklamasından sonra
31 odak testi, frontend build ve mevcut kelime çalışma Edge senaryosu geçti.
10 yeni kaynak denetimi testi referanstaki yaş/cinsiyet dayatması, gerçek
owned/adopted anlam farkının korunması, açık yavru köpek ayrıntısı, doğru
alternatife onarım, bozuk/çelişkili denetim, kota hatası ve uncertain sayaçlarını
kapsar. Denetim devre dışıyken ilk regresyon başarısız oldu; tekrar etkinleşince
geçti. Kaynak/ref/feedback anlık kaydı restart sonrasında değişmeden kaldı.
Testler in-memory/geçici DB ve sentetik sağlayıcı kullandı; gerçek Gemini
değerlendirme kalitesi bu turda denenmedi. Kullanıcı DB'si yalnız mode=ro ile
incelendi. Yeni backend davranışı için çalışan Lingua bir kez yeniden açılır.

Ek iki zamir regresyonu: Türkçe O ile verilen sandalye boyama ve parkta para
bulma örneklerinde, referansın tersindeki he/she tercihini zorunlu hata sayan
ilk çıktı kaynak denetiminde reddedilip valid_alternative olarak onarılır.
Anlam ve dilbilgisi hata türlerinin ikisi de kapsanır. 12 kaynak-denetim testi,
462 tam backend testi ve frontend build geçti. Bu kontroller sentetik sağlayıcı
kullanır; gerçek Gemini çıktısı bu turda yeniden üretilmedi.

Yalnız editör kontrolünden geçmiş quality_policy=3 alıştırmanın kanonik yanıtı
hızlı eşleşme kullanır. Üretilmiş accepted alternatifleri ve doğrulanmamış eski
kanonik yanıtlar gerçek anlam değerlendirmesini atlayamaz. Bu denetimler modelin
her dilsel kararını garanti etmez; gerçek sağlayıcı referansları ayrı ölçülür.

Eski v2 konu dersi açılırken, kelime dersinde ise yalnız açık refresh_content
isteğinde yeni içerik politikası uygulanır. Ders/run kimliği,
kazanılmış doğrular, sayaçlar, açık soru/kelime sırası/sonuç ve takvim korunur;
henüz açılmamış sorular ve tanıma içeriği yenilenir. Tarihsel yanıtlar yeniden
puanlanmaz. Sağlayıcı yoksa aktif ders erişilebilir kalır, content_upgrade_pending
yenileme eylemi sunar. Kullanıcı DB'sine toplu müdahale veya tablo göçü yoktur.

Yeni run'larda hints_used ve answers_revealed ayrı tutulur; assisted bunların
toplam desteğidir ve mevcut tekrar seçimi eşiğini korur. Eski toplam yardımın
hangi tür olduğu uydurulmaz; ayrıştırılamıyorsa özet yalnız toplamı gösterir.

## 21 Kasım — İpucu ve taslak yenileme

Yeni ipuçları run.hint_policy=3 ile saklanır. Kısa açıklama, isteğe bağlı
kuruluş adımları ve kritik not birlikte saklanır; tam cevap sızıntısı tüm bu
alanlar birleştirilerek kontrol edilir. Eski politikaya ait kayıtlı veya
üretimden gelen ham ipucu gösterilmez; kullanıcı İpucu dediğinde mevcut
soruya yeni rehber oluşturulur. Daha önce yardım sayılmışsa ikinci kez
sayılmaz. Bölüm geçişi önbelleği politika bilgisini de taşır. Şema göçü veya
mevcut kullanıcı DB'sine toplu müdahale yapılmaz.

Frontend, kelime ve konu yanıtlarını ve parça dizilimini yalnız açık sorunun
belleğinde tutar. Yeni deneme veya soruda eski taslak geri yüklenmez.
İpucu hazırlanırken yerel giriş düzenlenebilir;
aynı anda birden fazla sunucu aksiyonu gönderilmez. Soru/sonuç ve altı locale
arayüz dili birbirinden bağımsızdır. Dil değiştirmek dersi yeniden açmaz.

21 Kasım doğrulaması: 370 backend testi, 26 mevcut Edge E2E, frontend build,
değişen frontend dosyalarında ESLint ve altı locale'in 1053 eşit anahtarı geçti.
Ek CLI tarayıcı turunda 52 kontrol; taslak geri dönüşü/depo hatası, yeni soruya
taslak taşınmaması, ipucu sırasında düzenleme, odak, animasyon/azaltılmış hareket,
320/1440px altı dil ve yerel tarihleri kapsadı. Geçici DB/sentetik akışlar gerçek
DB'yi değiştirmedi; test servisleri kapatıldı. Seçili gemini-3.5-flash-lite ile
yapay veride 11 değerlendirme beklenen kararı verdi; kelime ve konu üretimi
native editör kontrolünden geçti. Önceki denemelerde ağ/kota ve reddedilmiş
içerik de görüldü. Bu sınırlı canlı örnekler her dil/yanıt için kalite garantisi
değildir. Kayıtlar output/ui-audit/practice-implementation-verification.json ve
practice-final-live.json içindedir. Yeni backend için Lingua bir kez yeniden açılır.


## 25 Kasım — Kelime çalışmasının açılışı ve yüzeyi

Seçici kartı önce word URL'sine gider; workspace yalnız bir POST lessons
(new_attempt=true) gönderir. Önce create sonra open zinciri yoktur. Doğrudan
lesson bağlantısı open(new_attempt=true) kullanır; açık içerik yenilemesi yeni deneme başlatmaz. StrictMode aynı workspace
açılış isteğini QueryClient üzerinden tekilleştirir. Yüklemede kelime başlığı
ve görünür Hazırlanıyor metni korunur.

Tanı / Kelime dizme / Cümle kurma / Tamamlandı dört duraklı ilerlemedir.
Sonuç 5+5 özetini, gerçek sayaçları ve kelime seçicisine
dönüşü gösterir. Genel ipucu alternatif-dizilim fallback metni ve taslak
saklandı metni gösterilmez; yalnız cümleye özel hint_note varsa görünür.
Ders sesleri normal ve 0,5× yavaş düğmeleriyle doğrudan okunur; diyalog
açılmaz, aynı düğme tekrar basılınca durur ve başka ses başlarsa bırakılır.

25 Kasım doğrulaması: 446 backend testi; frontend build ve değişen TS/TSX
dosyaları ile güncellenen E2E dosyasında ESLint geçti. Geniş Edge turunda
49 senaryodan 46 geçti; yeni sonuç adımı beklentisi düzeltilip sohbet odağı
ve yazma senaryosuyla birlikte başarısız üç senaryo tekrar çalıştırıldı, üçü
de geçti. Kelime senaryosu tek açılış POST'u, normal/0,75× doğrudan ses,
yenilemede yeni deneme, restart iptal/onay, 5+5 tamamlanma ve listeye dönüşü
kapsar. Ek CLI turunda altı dil × 320/1440px: taşma yok, dört aşama ve 14
ses düğmesi var; UI dili değişiminde sıfır ek ders-açılış isteği görüldü.
Altı locale 1328 eşit anahtardır. output/playwright/word-study-* görselleri
ve word-locales-check.js kanıttır. Testler geçici DB/sentetik sağlayıcı ve
sentetik cihaz sesi kullanır; gerçek sağlayıcı/donanım sesi denenmedi. Kullanıcı
8010/5173 süreçleri ve DB'si korunmuştur; geçici servisler kapatıldı. Backend
değişikliklerinin kullanımı için Lingua bir kez yeniden açılmalıdır.


25 Kasım — İlerleme halkaları: Tanı ve sonuçta aşağı kaydırılarak görülen
en ileri bölüm, dizme/yazmada ise doğru/5 oranı yalnız görsel çevre dolumu
üretir. Kaydırma doğru yanıt veya tamamlanma sayılmaz ve hiçbir sunucu aksiyonu
göndermez. Tanı'dan geçiş yine açık Alıştırmaya geç eylemidir. Bu yerel görsel
durum yeni aşama/yeni çalışmada sıfırlanır; reduced-motion animasyonu kaldırır.

25 Kasım — Ders içinden kelime toplama: Tanı örneklerinin ve inceleme/cevabı
göster sonuçlarının hedef dildeki cümlelerinde seçim → Açıkla → koleksiyona
ekle → incele/düzenle → kaydet hattı vardır. NotebookLesson içindeki
LessonLexicon, mevcut reading/explain, prepare, revise ve save uçlarını ve
ReadingCollection incelemesini kullanır. Açıklama yalnız açık kullanıcı
eylemiyle üretilir; her seçim değişiminde AI çağrılmaz. Bağlam, seçimin
yapıldığı tam cümledir; start/end Unicode kod noktası indeksleridir.
Çözülmemiş soru bankası, yazma girişi ve Türkçe kaynak bu kapsama girmez.
Kayıt doğrulaması, mevcut anlam/tekrar kontrolü ve imzalı token kuralları
Reading hattıyla aynıdır; ders yanıtı/sayaçları kaydetmeden etkilenmez.
Başarısız kaydetme incelemeyi korur; soru veya deneme değişince açıklama
durumu kaldırılır ve geç gelen yanıt yok sayılır. Mevcut altı dil anahtarları
yeniden kullanılır. Akış Öğren/Tekrar et ve ortak konu dersinde aynıdır.

Alt eylem satırında ilerleme solda, Baştan başla sağdadır; çizgi ve boş
parça alanındaki açıklama kaldırılmıştır. Restart mevcut ortak onayı açar.
Soru çözülürken de aynı satır kullanılır: Kontrol et / İpucu / Cevabı göster
solda, restart sağdadır; sonuçtan önce ayrı bir alt restart bölümü yoktur.

25 Kasım — Sonuç yüzeyi sadeleştirildi: tamamlanma başlığı, 5+5 açıklaması,
mevcut sayaçlar ve tek listeye dönüş eylemi görünür. Sonraki tekrar tarihi,
mezuniyet metni, sonuç ölçümüne ilişkin açıklama ve Yeniden çalış eylemi
bu sayfada gösterilmez. Backend'in tarih/durum/tamamlama sözleşmesi değişmez;
sonraki çalışmaya yine Öğren/Tekrar et seçicisinden girilir.

Çevrilecek kaynak cümle tam olarak seçilip kopyalandığında yalnız komşu
paragraf sınırından gelen baş/son satır sonları temizlenir. Yanıt taslağının
çok satırlı kopyası ve birden fazla gerçek paragraf seçimi değiştirilmez;
bu yerel clipboard davranışı sunucuya istek veya ders ilerlemesi üretmez.

26 Kasım — Konu ekle mevcut konu formunu Öğren ve Tekrar et seçicileri
üzerinde açar. Öğren'de kayıttan sonra yeni konu başlığı aramaya alınır.
Tekrar et'te yeni konu programa dahil olmadığı için görünüm korunur.
Konu seviye filtresi sayfalamadan önce sunucuda uygulanır. İki sekmenin
günlük konu paneli numaraları, başlığı, açıklamayı ve türüne göre son
tamamlanma saatini mevcut günlük etkinliklerden gösterir.

## 28 Kasım — Ortak alıştırma ve hata kurtarma

Kelime ekleme/düzenlemede ana dilde anlam, konu ekleme/düzenlemede açıklama
formda ve normal kayıt API'sinde doğrulanır. Eksik kaynaklı eski kayıtlar
açılışta kayıt kimliğiyle birlikte güvenli hata kodu alır. Ders içindeki kısa
düzenleme penceresi alanı kaydedip aynı derse döner.

Açılış, hazırlık, yanıt, ipucu ve yeni soru sağlayıcı hatası aynı işlemde
yeniden denenebilir. Kota ve model erişim hatasında işlem başına katalogdan
metin modeli seçilebilir. Ders aksiyonlarında istek kimliği ve taslak korunur. Kalıcı Ayarlar
tercihi değişmez. Aynı tamamlanma isteği, tekrar tarihini ikinci kez ilerletmez.

İlk üretimin yerel doğrulamasında bir kural takılırsa, mevcut tek onarım
turuna kuralın somut düzeltme tarifi ve ilgili alan konumu verilir.
İlk üretim ve onarım, editör dahil, aynı kalite kontrollerinden geçer.
Sağlayıcı zaman aşımı ayarı içerik üretiminde çağrı başına 45 saniye, editör
incelemesinde 30 saniyedir. Tarayıcı, tek onarım turuna da süre tanımak için
içerik üretebilen ders isteklerini 180 saniyeye kadar bekler.
Konsoldaki `AI_LESSON_REJECTED` anahtarları [05](05-ai-infrastructure.md)
rehberinde açıklanır.

Alıştırmanın referans cümlesi `sentence` alanından alınır ve editör
denetiminden önce backend tarafından `accepted` listesine konur. Model bu
listede isteğe bağlı eşdeğer alternatifler verir. Referansın listeye
eklenmemiş olması tek başına yeni üretim gerektirmez. Referans ve alternatifler
aynı editör ve tekrar kontrollerinden geçmeye devam eder.
