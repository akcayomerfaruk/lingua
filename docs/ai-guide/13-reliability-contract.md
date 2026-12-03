# 13 — Öğrenme, veri güvenliği ve devam sözleşmesi (23 Ekim 2026)

Bu belge 06/07/10 tarihsel motor belgelerinin ve 12 içindeki eski sıfırlama/takvim anlatımlarının önüne geçer. Ana ürün hâlâ kişisel dil defteridir; hazır müfredat dayatmaz.

## 21 Kasım — Ders içeriği ve belirsiz değerlendirme

25 Kasım ek kuralı: hata/düzeltme geri bildirimi kaynak soruya dayalı bağımsız
AnswerJudgementReview onayını bekler; kanonik cevaba özgü ayrıntılar öğrenciye
zorunlu tutulmaz. Onarılmayan çıktı uncertain olarak kalır; yanlış, ilk deneme
ve ilerleme sayaçları değişmez. Yeni cevap olayları asıl kaynak/ref/feedback
anlık görüntüsünü attempts JSON içinde korur; geçmiş kayıtlara bilgi eklenmez
ve bu değişiklik eski yanıtları yeniden puanlamaz. Şema göçü yoktur.

22 Kasım — Okuma kalıp niteliği: words.lexical_kind için ensure_schema() içinde
idempotent, varsayılanı word olan ek kolon vardır. Eski kayıtlar sezgisel olarak
yeniden sınıflandırılmaz; UID, anlam, durum ve takvim korunur. Yeni okuma kalıpları
phrase olarak kaydedilir; kelime liste ve detay DTO'su bu niteliği taşır.
Toplama revizyonu DB'ye yazmaz; imzalı aday güncellenir. Save transaction'ı ve
başarısızlıkta adayların korunması sürer. İptal edilmiş bitirme beforeunload
uyarısını kaldırmaz; istatistik yalnız kesinleştirilmiş bitirme isteğinde yazılır.

Güncel yapılandırılmış içerik/değerlendirme sözleşmesi 12 içindedir. Sağlayıcının
uncertain veya çözülemeyen çelişkisi doğru/yanlış, recall_attempts veya ilk deneme
sayacını etkilemez; kullanıcı aynı taslakla devam eder. Kalıcı sonuç/takvim yine
yalnız açık devam ve tek transaction üzerinden yazılır. İçerik politika yükseltmesi
başarıları, açık soru/sonucu ve takvimi korur; sağlayıcı hatası aktif eski dersi
kilitlemez. Doğrulanmamış eski kanonik yanıt da değerlendirme kontrolüne gider.
Yeni denemelerde yardım ve cevap gösterimi ayrı sayılır; eski aggregate değerlerden
ayrıntı tahmin edilmez. Kurs/ders/soruya bağlı frontend taslağı yalnız bu sekmede
saklanır; başka soruya veya denemeye taşınmaz. Uygulama DB'sine toplu göç yapılmaz.

## 17 Kasım — Bugün desteleri ve odak

Gündem önizlemesi her grup için yalnız ilk kaydı ister; Tümünü gör kontrolüne
hover/odakta ilk 20 kayıt önceden okunabilir. Bu GET'ler ders üretmez ve ilerleme
değiştirmez. Açık destenin sayfa boyutu 20 ile sabittir; viewport resize veri
sayfasını sıfırlamaz. Query anahtarına page_size dahildir. Sayfa değişirken
önceki kayıtlar istek boyunca korunur; hata yeniden deneme sunar. Boşalmış
son sayfa geçerli sayfaya sıkıştırılır. Bir grubun hatası diğerlerini kaldırmaz.

Sayfalama önce kalıcı grid'e odak verir; istek bittiğinde gövde yukarı alınır
ve grid odağı korunur. Sonraki Tab yeni kartlara girer. Modal odak sınırı,
tabIndex=-1 ile programatik odaklanmış içerikten doğal Tab sırasını engellemez.
Escape/Geri kapanışından sonra açan düğmeye preventScroll ile dönülür; arka
uygulamanın inert ve body overflow durumu geri yüklenir. Kart dialog'unda
başlangıç odağı başlıktadır; Tab/Shift+Tab başlıktan güvenli biçimde kontrollere
geçer. Ortak Modal, kart kapanışının yüzey animationend olayıyla bitmesini
bekler; alt içerik animasyonları bu callback'i tetiklemez. Erken Escape mevcut
görsel durumdan kapanır; reduced-motion'da doğrudan kapatır. Ayrı uçuş kopyası
ve onun viewport/kaydırma koordinatı hesabı yoktur. Genel form/onarım dialog'ları
mevcut açılış animasyonu ve taslak korumasını sürdürür.

Bugün kartında tek gezinme hedefi çalışma bağlantısıdır. Açık destede Escape
normal Modal kapanışını yürütür. Planlanan tarih, tekrar sırası belirlenirken
sunucuda kullanılır.

Doğrulama: 347 backend testi, 26 mevcut Edge E2E senaryosu, frontend build,
değişen TS/TSX dosyalarında ESLint ve altı locale'in 971 eşit anahtarı kontrol
edildi. İlk pytest çalışmasında Windows Temp/pytest-of-Omera erişim hatası
vardı; yeni ve projeye ait --basetemp ile tam tekrar geçti. Ek CLI kontrolü
2/13/45 kayıt, eksik anlam/seviye, uzun konu başlığı, gecikmeli ve cache'deki
sayfalama, resize sırasında sayfanın korunması, Tab/Escape/odak dönüşü,
280/230ms sıralı yüzey/fon geçişini, erken kapanışı ve reduced-motion
kapanışını kapsar. Altı dil 1536px/320px
boyutlarda incelendi. 390px görünümde ilk çalışma kartı yaklaşık 555px'de
başlar. Yeni 45 kayıt senaryosu yalnız GET yanıtı taklididir; gerçek kayıt
yazılmaz. E2E geçici DB/sentetik sağlayıcı kullanır. Fiziksel cihaz kabulü
yapılmadı; güncel görüntüler output/playwright/centered-* altındadır.

Ortalanmış kart revizyonunda 1536×728 görünümde normal 13 kelime üç tam sıra
olarak doğrulandı. Altı dilde uzun başlık/anlam ve eksik seviye/anlam ile
footer çakışması ve yatay taşma görülmedi; uzun içerikte okunabilir minimum
kart yüksekliği artabilir. 45 kayıtta sayfalama odağı ve resize
korundu. Dört hızlı aç/Escape kapanışından sonra arka uygulama inert kalmadı.
Geçişte ayrı metin kopyası yoktur; kapanış ara karesinde yüzey silikleşirken
fon opacity=1 kalır. Bu kontroller arayüz ve GET yanıtı taklididir; gerçek
kullanıcı kayıtlarına yazma yapılmadı.

## 16 Kasım — Yanıt inceleme ve açık devam

Kelime/konu dersinde doğru ve yanlış yanıt `run.result` ile kalıcı inceleme
durumuna geçer. Gerçek yanıt ve dizme indeksleri aynı soru/çeviriyle korunur;
doğru sayaç yalnız yanıt anında artar. `next` açık sonucu kapatır ve sonraki
soruya/bölüme geçirir. Son yazma sorusunun sonucu kapanmadan ders tamamlanmaz,
takvim/istatistik yazılmaz. Yinelenen yanıt ve yardım eylemleri incelemede
reddedilir; request_id ve revision korumaları sürer. Yanlış sorunun benzeri
yalnız kullanıcı devamında üretilir; sağlayıcı hatası incelemeyi bozmaz.
Belirsiz yanıtta soru ve frontend taslağı düzenlenebilir kalır. Bu durumlar
mevcut content JSON'unda tutulur; tablo şeması göçü gerekmez.

İlk ipucu seçili metin modelinden cümleye özel kuruluş sırasını ister,
aynı soruda saklanır ve yalnız başarılı üretimde yardım sayılır. Sonuç
incelemesi ve ipucu yeniden açılışta korunur; geliştirme bölüm geçişi
her bölümün sonucunu/ipuçlarını ayrı saklar. Cevabı göster doğru sayılmaz.
Yeni backend davranışı için çalışan 8010 sunucusu yeniden başlatılmalıdır.

16 Kasım doğrulaması: 301 backend testi, mevcut 11 Edge E2E senaryosu,
frontend build ve değişen TS/TSX dosyalarının ESLint kontrolü geçti.
Altı locale anahtar kümesi eşit (908). Ek CLI tarayıcı incelemesi doğru,
yanlış, ipucu, cevap gösterme ve açık devamı masaüstü/390px boyutta kapsadı;
yatay taşma görülmedi. Azaltılmış harekette sonuçta sıfır animasyon ve
görünür onay çizimi; Tab ile devam düğmesine erişim doğrulandı. Doğrulama
geçici DB ve sentetik sağlayıcıyladır; gerçek Gemini açıklama/ipucu kalitesi,
mikrofon ve fiziksel mobil cihaz kabulü yapılmadı. Görseller
`output/playwright/feedback-*.png` altındadır.

## 30 Ekim — Başlangıç ve scroll sözleşmesi

Ayarlar bağlantısı kaynak URL/history key bilgisini history state içinde taşır.
Ayarlar'ın ortak `Geri` düğmesi kaynak mevcutken history POP kullanır; kaynak
sayfanın entry bazlı scroll geri yüklemesi çalışır. Yenileme bu bilgiyi korur.
Doğrudan Ayarlar açılışında kaynak yoksa `/languages` yönüne replace yapılır.
Scroll beklemesini kesen wheel/touch/gezinti tuşu, kabul edilmiş liste↔defter
geçişinin animasyonunu kesme sebebi değildir. Reduced-motion tercihi korunur.

Ana adres `/`, son açılan geçerli defterin Bugün sayfasına en üstten yönlenir.
Son seçim yok/silinmişse Defterlerim açılır; veri yükleme hatası seçimi silmez,
yeniden deneme sunar. Doğrudan defter URL'si korunur ve son seçim olur.
Doğrudan `/languages` listedir; `/?create=1` oluşturma girişini korur.

Bağlantı/kartla yeni rota en üstten açılır. Tarayıcı Geri/İleri, aynı URL'nin
farklı ziyaretleri dahil, history entry key+URL başına scroll'u geri getirir.
`← Defterlerim` yeni liste girişi olduğundan sıfırdan başlar. Query ile form/filtre
açılması aynı sayfanın konumunu korur. Native scroll restoration `manual` olur;
200 kayıtla sınırlı oturum deposu ve bellek yedeği kullanılır. Sayfa yüklemesi/
yüksekliği hazır olana kadar sınırlı bekleme vardır; kullanıcı kaydırmaya
başlarsa gecikmiş geri yükleme onu geri çekmez. Geçiş animasyonu hedef scroll
uygulandıktan sonra başlar. Bu veri DB/öğrenme ilerlemesi değil UI oturum durumudur.

## Tek tamamlanma kaynağı

Güncel kelime/konu dersleri `services/study.complete` üzerinden durum, takvim ve `study_activities` olayını aynı transaction içinde yazar. Olay anahtarı ders + çalışma denemesi kimliğidir; benzersiz kısıt ve revision karşılaştırması çift tamamlamayı engeller. Günlük öğrenme/tekrar sayıları gün başına benzersiz kalıcı kelime/konu kimliğidir, geçici pratik sayısı tamamlanan oturumdur. Aktivite tarihleri UTC saklanır, yerel güne çevrilir. Kelime/konu `uid` alanı oluşturulurken üretilir, düzenlemede korunur ve yeniden oluşturulan kayıtta değişir. Olay `entry_uid` kullanır; sayısal `entry_id` yalnız tarihsel uyumluluk içindir. Kayıt silinince olayın sayısı korunur; silinmiş içerik ayrıntıda gösterilmez. UUID öncesi olayların sayısal bağlantıları kanıtlanamadığından `legacy:course:kind:id` olarak ayrılır; güncel kayda otomatik bağlanmaz. Eski günlük gruplama korunur; eskiden birleşmiş iki kaydın sayısını geriye dönük tahminle ayırmayız. Kurs silinirse o kursun olayları da silinir.

Eski learned_at ve ReviewEvent verilerinden yalnız kanıtlanabilen geçmiş başlangıçta idempotent aktarılır. Eskiden hiç kaydedilmeyen tekrar/pratik olayları geriye dönük uydurulmaz.

Öğrenme tamamlanınca +1; planlı tekrarlar +3, +7, +14, +30; son +30 tekrarı tamamlanınca learned, next_review_date=null. İleri tarihli ek çalışma takvimi hızlandırmaz. Learned kayda isteğe bağlı çalışma takvim zorunluluğu eklemez.

28 Kasım — Günü gelen tamamlanmış tekrar yanlış ve yardım kullanımından bağımsız normal basamağa ilerler. Takvim ve aktivite son gerekli doğru yanıtla birlikte kaydedilir. Son inceleme açık kalır ve özet geçişi kaydı yinelemez. Cevabı göster de yardım sayılır, doğru ilerleme sayılmaz. Yardım ve yanlış sayıları ilerleme özeti için korunur. İlk öğrenmede destekle ilerleme korunur. İpucu kullanımı açıldığı anda, aynı soruda bir kez sayılır. Yazma bölümünde ilk denemede ipucusuz doğru sayısı ve yanıt denemeleri ayrı tutulur; kelime dizme bağımsız hatırlama sayılmaz. Eski olaylarda bu ölçümler null kalır. Tamamlanmış ders arayüzden yeniden açıldığında yeni bir 5+5 alıştırma seti hazırlanır. Üretim başarısızsa önceki set sunulmaz. Bu oturum ölçümüdür, bilimsel kalıcılık puanı değildir.

## Ders ve defter değişiklikleri

### 24 Ekim — Geri alınabilir defter silme

UI silmesi POST `/languages/{course_id}/deletion` ile 8 saniyelik bekleyen silme
oluşturur. `course_deletions` tablosu `ensure_schema()` içinde checkfirst ile
eklenir; defter ve bağlı içerik bu sürede yerinde kalır. Liste defteri gizler;
ortak API bağımlılığı deftere ait yolları 404 ile kapatır. Aynı silme isteğinin
tekrarı/eşzamanlı iki istek aynı token'a çözülür. GET `/languages/deletions`
yenilemede kullanılacak henüz süresi dolmamış bildirimleri verir.

POST `/languages/deletions/{token}/undo` süre içinde aynı defter kimliğini açar;
kelime/konu UID, sıra, takvim, ders, ses ve aktiviteleri yeniden oluşturmaz.
Koşullu UPDATE süre ve çift isteği ayırır; başarılı undo kaydı 24 saat boyunca
güvenli tekrar için saklanır. Geç kalan undo 410, temizlenmiş token 404 dönebilir.
Sunucu saatine göre süre uzatılmaz. Tarayıcı zamanlayıcısı fiziksel silmenin
sorumlusu değildir. Açılışta başlayan saniyelik bakım, devam eden yazma veya
restore varsa bekler; uygun anda süresi dolmuş kursu ve bağlı veriyi siler.
Uygulama kapalıyken dolan süre sonraki açılışta işlenir. Undo süresi bitmesiyle
geri alma kapanır; başka yazmalar sürüyorsa fiziksel temizlik gecikebilir.

Kalıcı silmede ilgili backend işlem belleği de temizlenir. Bekleyen sürede
geçici içerik aynı süreçte korunur; backend yeniden başlatılması geçici içerik
için eski saklama sözleşmesini değiştirmez. Teknik DELETE `/languages/{id}`
uyumluluk için anında silmeye devam eder; UI onu kullanmaz. Önceden alınmış
yedekler bu işlemle değiştirilmez. Yeni davranış için backend yeniden başlatılmalıdır.

Yeni özel dil oluşturulurken boş/yalnız boşluk Kod ve Ad kabul edilmez;
Yerel adı boşsa Ad kullanılır. Mevcut ID/kod referanslarının yeniden ad
girmesi gerekmez. Önceden kayıtlı dil verileri otomatik yeniden adlandırılmaz.

24 Ekim doğrulaması: 297 backend testi geçti (8 yeni defter regresyonu dahil),
frontend build ve değişen dosyalarda ESLint geçti; altı locale 896 eşit anahtar.
Mevcut 11 Edge E2E geçti. Ek Playwright CLI, geçici DB/sentetik sağlayıcıyla
altı dilde 0–3 yardımcı dil hizasını, uzun özel yardımcı adını, 1280/390px
taşmayı, aşamalı yeni dil formunu, onay sırası/odağını, reload sonrası undo,
süre dolmasını ve iki ayrı undo bildirimini doğruladı. Gerçek kullanıcı DB'si,
mevcut 8010/5173 ve gerçek AI/mikrofon bu doğrulamada kullanılmadı.

### Önceki kurallar (yukarıdaki silme eklemesiyle birlikte)

Defter düzeni yalnız sürükleyerek sıralama ve onaylı silme içerir. Kursun hedef/ana/yardımcı dilleri ve kapak rengi oluşturulduktan sonra değiştirilemez; PATCH yalnız `order_index` kabul eder, diğer alanlar 422 döner. Kelime/konu düzenlemesi sürer. Telaffuz gösterim alanları açık derslere aynı transaction içinde, ilerleme korunarak ve revision artırılarak yansıtılır. Anlam/başlık/seviye ve örnek/tanım değişiklikleri içerik yenileme sözleşmesini izler.

PATCH alanı gönderilmezse değişmez. Opsiyonel metin ve seviye null ile temizlenir. Zorunlu başlık/terim, listeler, durum ve sıra null kabul etmez; listeyi temizlemek için [] gerekir. Var olmayan anlam dili 422 döner. Kelime ve konu YZ formları istek başladıktan sonraki kullanıcı değişikliklerini revision ile izler; değişmiş taslağa geç yanıt uygulanmaz.

Yarım ders arayüzden açıldığında yeni deneme başlar. Baştan başla, açık denemede ayrı ve onaylı bir işlemdir. Onay tarayıcının `window.confirm` penceresi yerine ortalanmış ortak `ConfirmProvider` / `Modal` üzerinden alınır; iptal ilerlemeyi ve yanıt taslağını korur, onay yalnız mevcut denemeyi sıfırlar. Tamamlanmış dersi yeniden çalışmak yeni deneme kimliği üretir. Aktif alıştırması olan kaydın anlam/başlık/seviye değişiminde 409 study_progress_choice gelir. İstemci ilerlemeyi koru/sıfırla seçimini PATCH ile tekrar gönderir; iptalde taslak kalır. Her iki seçimde içerik yenilenir; eski anlamla çalışma seçeneği yoktur. Yenileme başarısızsa eski içerik sunulmaz, tekrar denenebilir. Koruma, tamamlanmış doğru sayısını ve yardım/yanlış sayısını korur; henüz tamamlanmamış soru güncel içerikten gelir. Çalışma takvimi değişmez. CSV üzerine yazma da aynı geçersizleştirme kuralını uygular.

Üretim sürerken kaynak değişirse eski sonuç yayımlanmaz. Ders aksiyonlarında revision/CAS kullanılır. Düzenleme formlarının kapat, Escape, dış tıklama, iptal, SPA gezinme ve sekme kapatma yolları kirli taslağı korur. Başarılı kaydetme bu uyarıyı gerektirmez.

17 Kasım: Form ve onay pencerelerinde açılış/kapanış odağı sayfayı kaydırmadan
verilir (`preventScroll`). Bugün'den Kelime/Konu ekle yolu en üstte kalır;
mevcut listede açılan form kapanınca önceki kaydırma konumu korunur. Aranabilir
tür/seviye alanlarında yalnız seçilmiş seçenekler kaydedilir; eşleşmeyen arama
metni veri değildir. Escape açık seçenek listesini kapatır, formu kapatmaz;
liste kapalıyken normal taslak/çıkış koruması geçerlidir.

Defter oluşturma da CreateNotebookDialog/DraftContext ile aynı taslak
korumasına bağlıdır. Onaylı çıkış router engeline ikinci kez takılmaz;
başarılı kayıtta geçiş serbesttir. Gönderimde kapat/Escape/dış tıklama ve
alan değişimi engellenir; hata seçimleri korur. Geçersiz ve yinelenen özel
dil kodları frontend'de alan hatasıyla gösterilir; backend kuralları da sürer.
Sıralamada tüm yazma sonuçları beklenir; kısmi hata başarı gibi gösterilmez,
amaçlanan sıra tekrar gönderilebilir. Kullanıcı DB'si test amacıyla açılmaz.
Sıralama isteği sürerken amaçlanan ID sırası arayüzde sabit tutulur; ara
invalidation sonuçları grid'i başka sıralara taşımaz. Tüm sonuçlar beklenince
sunucu sırasına dönülür. Kayıt durum bölgesi önceden yer ayırır; ilk kayıtta
grid yüksekliği/konumu veya scroll değişmemelidir. Son satırdaki boş grid
hücresi üst satırdaki bir karta hedeflenmez; son kart aynı satırın sonundaki
boşluğa bırakıldığında gereksiz yeniden sıralama yazması yapılmaz.
Önceden yüklenmiş dil kataloğunun arka plan yenilemesi başarısız olduğunda
oluşturma formu yeniden bağlanmaz; seçilmiş diller ve kirli taslak korunur.

Cevapta NFKC, harf boyutu ve cümle sonu noktalaması normalleştirilir. Kesme, tire ve aksan korunur. Birebir olmayan yanıt ortak `answer_evaluation.judge` servisine gider. Referans kümesi `tests/fixtures/answer_reference.json`; çevrimdışı test semantik YZ kalitesini kanıtlamaz. `scripts/evaluate_answers.py --live --model MODEL` yalnız açıkça istendiğinde gerçek sağlayıcıyla çalışır; varsayılanı çevrimdışıdır.

## Geçici çalışmalar

Yazı, sohbet, konuşma, shadowing ve telaffuzun etkin oturumu işlem belleğinde kalır. Heartbeat 30 saniye, bağlantısız kalma sınırı 30 dakika. Backend yeniden başlatması, yenileme ve çıkış etkin oturumu geri getirmez. Uyanınca heartbeat yenilenir, süresi dolmuş oturum açıkça bildirilir. SPA çıkış ve beforeunload uyarıları vardır. Okuma kartı soruların ve otomatik geçmiş kaydının ardından açılır. Hazırlık ekranındaki Geri, geç gelen yanıtların ekranı açmasını engeller ve formu korur. Geçmiş kaydı hatasında aynı kimlik ve soru makbuzuyla kayıt yeniden denenir. Makbuz geçersizse sorular yeniden hazırlanır. 30 kelimeden kısa metin formda kalır. Kaydedilmemiş form taslağı ve deftere henüz alınmamış öğeler için çıkış uyarısı uygulanır.

Metin ve dört soru hazır olduğunda geçmiş kaydı kurs ve run_id ile tek kez
oluşturulur. İmzalı soru paketi kayıt sırasında metin ve kursla eşleşir. Kayıt
hatasında aynı paket yeniden denenebilir. 30 sözcükten kısa metin okunabilir
ve soru üretimine gönderilmez. Metin, sorular ve kontrol edilen cevaplar SQLite
yedeğine dahildir. Her kontrol yalnız o sorunun ilk kabul edilen yanıtını
yazar. Eski taslak seçimler ve tamamlanmış sonuçlar korunur. Bekleyen sorunun
doğru seçeneği açıklanmaz. Son soru, etkinse çalışma günlüğünü aynı işlemde
bir kez günceller. Geçmişi açmak yeni çalışma olayı oluşturmaz.
Arşivi silmek çalışma günlüğünden bağımsızdır. Kurs silinince geçmişi de silinir.

Yazı, sohbet, konuşma, shadowing ve telaffuzda `archive_finish` kullanıcının
bitirirken açık seçimiyle tamamlanmış içerik ve varsa saklanan sesleri,
tamamlama makbuzuyla aynı transaction'da yazar. Makbuz yalnız arşiv kimliği
taşır ve tekrar isteği ikinci arşiv üretmez. Kayıt sayfası kurs ve çalışma
türüne göre ayrıdır. Başlangıç bakımı eski geçici kayıtları temizlerken seçilmiş
arşivleri korur. Bu arşivler SQLite yedeğine dahildir.

Geçici çalışma istatistik tercihi varsayılan kapalıdır; 23 Ekim itibarıyla ayarlardaki Veri ve gizlilik kartı ve tercih kontrolü tamamen kaldırılmıştır. Mevcut kayıtlı tercih otomatik değiştirilmez; backend teknik tercih altyapısı korunur. Açılırsa bitirilen bağımsız çalışmada yalnız kurs/tarih/mod/tamamlanma kimliği tutulur; metin, ses veya taslak eklenmez. Okuma `/reading/finish` UUID ile tekrar gönderilebilir, tek olay üretir. Geçici oturumda DB kayıt hatası içeriği silmeden döner. Yazı/sohbet/konuşma/shadowing/telaffuz bitirme işlemi içerik silinmeden önce `completion_receipts` tablosuna içeriksiz teknik makbuz yazar. Makbuz 24 saat yeniden denemeye geçerlidir; backend yeniden başlatılsa da aynı revision ile Bitir aynı içeriksiz sonucu döndürür. Başlangıçta, saatlik bakımda ve yeni tamamlamada süresi dolan makbuzlar temizlenir. Bu teknik makbuz istatistik tercihinden bağımsızdır. Geçici çalışma uyarısı bunu iki kez sayılmayı önleyen, metin/ses içermeyen 24 saatlik onay kaydı olarak açıklar; ayarlarda teknik makbuz açıklaması gösterilmez. İstatistik kaydı metin, ses veya taslak içermez. İsteğe bağlı çalışma arşivi ile kalıcı dinleme geçmişi ayrı saklama sözleşmelerine tabidir. Tercihi kapatmak önceki istatistikleri silmez.

## Yedekleme ve geri yükleme

Ayarlar ekranında Veri ve gizlilik kartı, istatistik tercihi, yedek indirme, dosya seçme ve geri yükleme kontrolleri yoktur. Ekran doğrudan Çalışma yardımcın başlığıyla başlar. Teknik kurtarma için mevcut backend snapshot/geri yükleme altyapısı korunur. `/settings/backup` tutarlı SQLite snapshot indirir. Defterler, takvim, etkinlikler, DB ayarları ve DB'de saklanan dinleme verileri dahildir; .env/API anahtarı ve geçici içerikler dahil değildir. Açılış ve uygulama açıkken yapılan bakım aynı `periodic_snapshot` kontrolünü kullanır: son otomatik kopyadan en az 24 saat geçmeden yenisi alınmaz. Art arda açılışlar yeni kopya oluşturmaz ve eski günlerin kopyalarını döndürmez. Son beş otomatik snapshot backend/backups altında tutulur; manuel ve geri yükleme öncesi kopyalar otomatik silinmez. Bu klasör Git dışındadır. Disk arızasına karşı indirilen kopyanın başka bir konumda tutulması gerekir.

Dosya önce `/settings/restore/inspect` ile (en fazla 256 MiB) incelenir. SQLite integrity/FK, güncel bilinen tablo sütunları, ileri sürüm ve view/trigger kontrolü yapılır; bozuk/uyumsuz dosya kabul edilmez. Şema sürümü PRAGMA user_version=2 ile yazılır. Bilinen eski şemalar yüklenen ayrı kopyada, izole migration işlemiyle güncellenir ve tekrar bütünlük/şema kontrolünden geçirilir. İleri sürümler reddedilir. Geçerli dosya sayıları kullanıcıya gösterilir. Açık onaydan sonra `/settings/restore` yeni yazmaları durdurur, devam eden yazmaların tamamlanmasını bekler ve bir sonraki başlangıca hazırlar. Hazırlama başarısızsa yazma kapısı açılır. Başlangıçta geri yükleme kopyası önceden migrate/doğrulanır; mevcut DB’nin recovery snapshot’ı ve restore-journal kaydı alınır. SQLite backup API ile geri yüklenir; migration ve backfill başarılı olmadan journal kaldırılmaz. Yarım başlangıç veya migration hatasında recovery kopyası geri alınır ve başarısız istek otomatik tekrar edilmez. Otomatik yedek alma hatası loglanır, tek başına uygulama açılışını engellemez. Manuel ve recovery kopyaları kullanıcının kontrolünde tutulmaya devam eder. Dosya bağlantıları Windows'ta silmeden önce kapatılır. Gerçek kullanıcı DB'si otomatik testlerde kullanılmaz.

## Eski motor ve test sınırı

Üretimde learning-sessions/review-sessions/topic-study ve eski word review uçları OPTIONS dışındaki yöntemlerde 410 verir; geçmiş tablolar silinmez. Eski testler yalnız `legacy_study=True` ile uyumluluk kapsamını çalıştırır. Kelime düzenleme/silme/durum işlemleri eski motor uzlaştırıcılarını yalnız bu açık uyumluluk modunda çağırır; üretimde çağırmaz. `app.main` importu DB oluşturmaz; başlangıç lifespan'dadır. Testler DB ortamını importtan önce ayarlar. Geliştirme aşama atlama yalnız `LINGUA_DEV_STAGE_SWITCH=1` ile açılır.

`requirements-lock.txt` Windows Python 3.13 doğrulama ortamını sabitler; frontend npm ci ile package-lock kullanır. Sayfalar ve seçilmemiş UI dilleri lazy yüklenir; İngilizce fallback başlangıçta bulunur. Konu defteri arama/etiket/seviye/durum filtrelerini ve sıralamayı sayfalı API’ye gönderir; tam liste yalnız açıkça içe/dışa aktarmada alınır. Konu sayıları ayrı toplama sorgusudur ve istatistiklerde konu ilerlemesi gösterilir. Altı dilin bayrakları dışındaki CSS kaldırılmıştır; ContextTopicPage konu çalışma seçicisi `/topics/page` ile sunucu tarafında sayfalanır; ReadingNotebookSources gibi bazı kaynak seçicileri hâlâ tam konu listesini alır. Frontend API'de süre sınırı ve isteğe bağlı GET iptal sinyali bulunur.

`npm run test:e2e`: geçici DB + sentetik sağlayıcıyla 8012/5178, strict port ve Edge. Test sunucusu kendi geçici klasörünü kullanır; 8010/5173'e dokunmaz. Mikrofon, gerçek mobil dokunma, gerçek Gemini dilsel kalitesi ve üretim verisinde restore kabulü ayrı doğrulamalardır.


## Ek doğrulama kapsamı

Sil–yeniden oluştur ve aynı sayısal ID’nin yeniden kullanılması; UUID göçünün tekrar çalıştırılması; null/boş/gönderilmeyen alanlar; tamamlamanın içerik silindikten ve süreç belleği kaybolduktan sonra yeniden denenmesi; aktif ders telaffuz güncellemesi; üretim lifespan başlangıcı; yarıda kalan restore journal’ından dönüş; otomatik backup hatasında açılış; filtreli konu sayfalama; kelime/konu önerisi beklenirken taslak değişikliği senaryoları test kapsamındadır. 22 Ekim doğrulama kaydı yerel `output/hardening-2026-10-22.md` dosyasındadır; tarihli sonuç güncel testin yerine geçmez. `httpx2` test istemcisi sürümü kilit dosyasında sabitlenmiştir.


## 23 Ekim — Sade ayarlar ve günlük yedek doğrulaması

Veri ve gizlilik kartı ve DataSettings bileşeni tamamen kaldırıldı. Baştan başla
ortalanmış ortak onay kutusunu kullanır; iptal ilerlemeyi korur, onay tanıma
bölümüne döndürür. İstatistik grafiği doğal yüksekliğinde kalır; alt ayrıntılar
sağ özetin yüksekliğini beklemez. Otomatik yedeklerin açılış ve bakım sınırı
ortaktır: en az 24 saat arayla, son beş kopya.

Güncel doğrulama: backend 289 test geçti; frontend production build ve değişen
frontend dosyalarının ESLint kontrolü geçti. Altı locale 893 eşit anahtar içerir.
Geçici DB ve sentetik sağlayıcıyla Edge'de 11 tarayıcı senaryosu doğrulandı
(ilk çalıştırmada 10 geçti; yeniden başlatmanın mevcut tanıma bölümüne dönüşüne
göre test beklentisi düzeltildikten sonra kalan senaryo da geçti). Masaüstünde
7/30/90 gün, mobilde taşma ve kart sırası, ayarların doğrudan model başlığıyla
açılması, onayı iptal/uygulama ve ders tamamlama-istatistik akışı kapsandı.
Kullanıcının çalışan 8010/5173 servisleri yeniden başlatılmadı.


## Belge kapsamı — 23 Ekim 2026

README'ler ve 00/01/02/04/08/09/12 güncel akışa göre düzenlenmiştir.
03 karar kimliklerini korur ve geçersiz kararları bölümünde işaretler.
06/07/10 eski üretim motorlarını, 11 ve method/ geçmiş tasarım/araştırmayı
korur. Bunlar mevcut uygulamaya yönelik yeni talimat olarak okunmaz.
Yerel geçici içerik kuralı sağlayıcıya veri aktarılmadığı veya Google'ın
veri politikası hakkında garanti değildir. Teknik gizlilik/yedek API'lerinin
korunması, ayarlarda kullanıcı kontrolü olduğu anlamına gelmez.

## Belge güncellemesi doğrulaması — 23 Ekim 2026

Bu güncellemede uygulama kaynak kodu değiştirilmedi. 20 ana Markdown belgesi
önceki kopyasıyla karşılaştırılarak kontrol edildi; yerel Markdown bağlantı
hedeflerinde kırık bağlantı, kapanmamış kod/ayrıntı bloğu veya satır sonu
boşluğu bulunmadı. Başlıca API yolları router tanımlarından, durumlar ve takvim
ilgili kaynaklardan kontrol edildi. Altı locale 893 eşit anahtar içeriyor.

Yeniden çalıştırılan backend suite: 289 passed, 54.11s. Frontend production
build geçti. Playwright --list 11 senaryo buldu; bu belge değişikliği için
tarayıcı senaryoları yeniden çalıştırılmadı. Önceki tarihli E2E sonuçları
yukarıda ayrı kayıt olarak korunuyor; gerçek sağlayıcı/mikrofon kabulü değildir.

Önceki 20 belgenin yerel kopyası Git dışındaki
`output/documentation-before-2026-10-23.zip` dosyasındadır. Bu ZIP kullanıcı
veritabanını veya .env dosyasını içermez. Rehberler yerel Git dışlaması
nedeniyle normal add ile yayımlanmaz; GitHub'a eklenecekse ayrıca seçilmelidir.

## 16 Kasım — İnceleme sonrası güvenilirlik düzeltmeleri

- Yazma isteklerinde `Origin` varsa, yalnız `LINGUA_CORS_ORIGINS` içindeki tam
  kökenlere izin verilir. İzin verilmeyen ve `null` kökenler 403 alır; CORS
  tek başına yazma koruması sayılmaz. Origin göndermeyen teknik istemciler
  çalışır; bu kontrol kimlik doğrulaması veya kapsamlı güvenlik denetimi değildir.
  Wildcard köken kabul edilmez; özel frontend portu açıkça listeye eklenmelidir.
- Arayüz dilini değiştirmek konu dersini yeniden açmaz veya ilerlemeyi sıfırlamaz.
- Yazma/dinleme/okuma ve ses çalışması hazırlığında girilen metin, oturum
  başlamadan da ayrılma/yenileme uyarısına tabidir. İptal metni korur;
  onaylanan ayrılma taslağı bırakır. Taslaklar kalıcı depoya yazılmaz.
- Terk edilmiş hazırlık ekranının geç gelen yanıtı yönlendirme yapmaz.
  Açılmamış geçici oturum atılır; kalıcı dinleme geçmişi otomatik silinmez.
- Yeni defter bağlantıları `notebook-{id}` kullanır. Tek bir defteri tanımlayan
  eski dil-kodu bağlantıları desteklenir; belirsiz eski adres listeye döner.
  Yeni özel dil kodları en fazla 63 karakterli, harfle başlayan, tireyle
  ayrılan dil etiketleridir (en, pt-BR, zh-Hant-TW gibi). Mevcut kayıtlar göç
  edilmez; sabit kimlikli bağlantıyla erişilebilir kalır.

Doğrulama: 314 backend testi ve 17 Edge E2E senaryosu geçti; frontend
build/lint başarılı, altı locale 909 eşleşen anahtar içeriyor. E2E; hazırlık
taslağı iptal/onay ve beforeunload davranışını, geç yanıt sonrası geçici oturum
atılmasını, URL çakışmalarını, masaüstü/mobil klavye seçimini, tamamlanmış konu
dersinde dil değişimini ve gerçek tarayıcıdan basit cross-origin POST'u kapsar.
Bugün boş-durum metninin #FFFEFA üstündeki hesaplanan kontrastı 5,03:1'dir.
İlk E2E turunda mevcut sayfalama testi filtre sonucu gelmeden tıkladı; test
arama sonucunu bekleyecek şekilde düzeltildi ve tam takım tekrar geçti.
Testler geçici DB/sentetik sağlayıcıyla çalıştı. Gerçek Gemini yanıt kalitesi,
mikrofon ve fiziksel mobil cihaz kabulü bu paketin doğrulaması değildir.

## 16 Kasım — Ürün incelemesi sonrası ikinci paket doğrulaması

316 backend testi, 20 Edge E2E senaryosu, frontend build ve lint geçti.
Altı locale anahtar kümesi eşit (912). Yeni kontroller: yazma görevinin
başlık/yönergesinin değerlendirmeye verilmesi ve görev yokluğunun belirtilmesi;
390px Bugün ekranında ilk ekleme eyleminin 600px'den önce görünmesi ve boş
gündemin sıkıştırılması; 105 sonuçlu sentetik kelime listesinde son sayfaya
ulaşma ve sayfa/arama değişiminde seçimlerin korunması; çalışma aktarımında
503 hatasının görünmesi, yeniden deneme ve taslağın korunması.
Mobil görüntü `output/playwright/today-compact-mobile.png` ile incelendi.
Geçici DB ve sentetik sağlayıcı kullanıldı; gerçek Gemini çağrısı, mikrofon
ve fiziksel mobil cihaz kabulü yapılmadı. Gerçek kullanıcı DB'si değiştirilmedi.

## 16 Kasım — AI ipucu korumaları doğrulaması

Tam backend takımı 329 testle geçti; son apostrof normalleştirmesi sonrası
ilgili AI/ders/pratik takımı ayrıca 63 testle doğrulandı. Edge 20 senaryo,
frontend build ve lint geçti. Lint ilk turda E2E'nin test-results klasörünü
hazırlamasıyla yarıştı; E2E bittikten sonraki tam lint temizdir. Hedefli pytest
ilk turunda Windows varsayılan temp dizinine erişim hatası görüldü; workspace
altında ayrı basetemp ile tekrarlandı. Bunlar uygulama hatası sayılmadı.

Cevap sızıntısı denetimi yalnız izole test işleminin belleğinde devre dışı
bırakıldığında yeni test 200/503 farkını yakalayarak beklenen biçimde başarısız
oldu; normal denetimli takım geçti. Eski ipucu önbelleğinin gizlenmesi,
politika yenilenmesi ve yardımın ikinci kez sayılmaması da test edildi.
Canlı testte bozulan üç ipucu, output/audit-20261116/ai-guidance-offline-check.json
ile yerel, sağlayıcısız yeniden kontrol edildi. Yeni canlı Gemini çağrısı
yapılmadı; açıklama dili ve yazma istemlerinin gerçek model uyumu yeniden
canlı kabul gerektirir. Önceki canlı sonuçların iyileştiği iddia edilmez.

## 16 Kasım — Kanıtlı yazma değerlendirmesi kabulü

340 backend testi, 21 Edge E2E senaryosu, build/lint geçti. Altı locale
917 eşleşen anahtar içeriyor. E2E'de madde/kanıt gösterimi ve serbest çelişkili
özetin kullanılmaması, 390px taşmasız görünüm test edildi. İlk turdaki dil
regresyon testi tamamlanma POST'u bitmeden API okuması yapıyordu; tamamlanma
başlığını bekleyerek ölçüm yarışı giderildi, tüm E2E yeniden geçti.

Aynı gemini-3.5-flash-lite ile son turda 8 HTTP isteği yapıldı: 6 yanıt,
2 adet 503. Bir hata 30 saniye bekleme sonrası düzeldi; yeni WritingTask
üretiminin son 503'ü sınır nedeniyle tekrar edilmedi. Görevli yazmada eksik
soru complete sayılmadı; tam mektup kanıtlarla complete oldu. Ayrı model
ipucu ve kelime dersi üretim yanıtları alındı. Yeni zorunlu requirements
şemasının görev üretimi canlı kabulü 503 nedeniyle tamamlanamadı.

Sentetik veri ve in-memory DB kullanıldı; gerçek DB/model ayarları veya
mevcut kullanıcı süreçleri değiştirilmedi. Detay ve dilsel sınırlar
output/audit-20261116/writing-evidence-acceptance.md içindedir. Ham ders
ipucunda aşırı genelleme görüldü; bu ham ipucu güncel ders görünümünde
gösterilmez. Bütün AI yanıtlarının hatasız olduğu iddia edilmez.

## 16 Kasım — İlk liste dönüşü yükleme parlaması doğrulaması

App'te Suspense sınırı NotebookShell'in dışına taşındı; lazy Defterlerim
modülü ilk kez beklenirken mevcut defter DOM'u korunur. Yeni tarayıcı testi
modül isteğini bilerek bekletir. Düzeltmeden önce defter kaybolduğu için
başarısız, düzeltme sonrası başarılı oldu. Masaüstü, 390px mobil ve azaltılmış
harekette mevcut ekran/footer konumunun korunması ve normal harekette kapanış
animasyonunun çalışması doğrulandı. Footer ölçümü, başlangıç API yüklemesi
bitince alınır; yükleme sırasındaki doğal içerik büyümesi geçiş kusuruyla
karıştırılmaz. Son tam tur 24 Edge senaryosu ve 340 backend testi geçti;
frontend build başarılıdır. Testler geçici DB/sentetik sağlayıcı kullanır.
Gerçek kullanıcı verisi, mevcut süreçler veya Gemini API kullanılmadı.


## 17 Kasım — Yazı değerlendirme açıklığı ve ses devamlılığı

Yazı görevinin requirements listesi başlamadan önce Beklenenler alanında görünür;
eski görevlerde liste yoksa başlık/açıklama korunur. Geri bildirim son versions
metniyle karşılaştırılır; taslak farklıysa önceki sürüm uyarısı gösterilir,
geri bildirim silinmez. Yeniden değerlendirme veya aynı metne dönme uyarıyı kaldırır.
İngilizce rica kalıbı kontrolü artık kesin eksik kararı vermez: model met derken
kalıp doğrulanamıyorsa uncertain + verification_uncertain işareti kullanılır.
Çelişkili model açıklaması yerine altı dilde belirsizlik açıklaması gösterilir.
revision_needs_review yeni sayılarda ve İngilizcede cümle başı dahil yeni büyük
harfli sözcüklerde uyarı verir. Bu ihtiyatlı bir sinyaldir; sıradan yeni sözcükleri
de işaretleyebilir, diğer dillerdeki adları veya tüm anlamsal değişiklikleri yakalama
garantisi yoktur. Önceki cümle içi isim koruması korunur.
Dinleme ses yükleme effect'i UI çevirisinden bağımsızdır; dil değişimi blob URL'yi
ve ses kaynağını yenilemez. İlk yükleme hatası gösterim sırasında çevrilir.

Doğrulama: İngilizce dolaylı rica, cümle başında eklenen kişi/yer, değişen sayı
ve yalnız büyük harf düzeltmesi için yerel regresyonlar eklendi. Yazı servisinin
18 testi geçti. Edge'de ilk genel turdaki 24 senaryo geçti; yeni ses senaryosunun
ilk test verisi yanlış şemadaydı, sentetik WAV ve oturum yanıtıyla düzeltildi.
Son hedefli turda dört senaryo geçti (taslak korunması, eski geri bildirim,
dil değişiminde aynı ses kaynağı, değerlendirmeden önce ölçütler).
Build, lint ve diff kontrolü geçti; altı locale 921 eşleşen anahtar içeriyor.
Yeni Gemini/TTS isteği yapılmadı. Bu kontroller gerçek sağlayıcı yanıt kalitesinin
veya fiziksel ses çıkışının kabul testi değildir.

Tam backend tekrar turu: 347 test geçti. İlk turdaki 10 kurulum hatası eksik geçici üst klasörden kaynaklanıyordu; klasör hazırlanıp yeni basetemp ile tüm paket yeniden çalıştırıldı.

## 17 Kasım — Çalışma günlüğü arayüz sözleşmesi

Çalışma günlüğü yeniden düzenlemesi kayıt üretimini, SRS hesabını veya DB
şemasını değiştirmez. Seçilen dönemin öğrenme/tekrar toplamları, önceki dönem
farkı ve çalışılan gün / dönem gösterimi korunur. Boş grafikler görünürdür;
90 günlük görünüm günlük ayrıntıyı korur. Diğer çalışma oturumları grafik,
takvim erişilebilir adları ve gün özetinde görünür; ayrı bir üçüncü seridir.
Defter toplamı/durum dağılımı dönemden bağımsızdır ve beceri yüzdesi olarak sunulmaz.

Gün ayrıntısında kelime ve konular öğrenme/tekrar gruplarında, diğer çalışmalar
kendi bölümündedir. Kelime/konu ayrıntısı görüntülemek ders oluşturmaz.
Gün seçimi takvim ayıyla eşleşir ve scrollIntoView çağırmaz. Konu sayacı
beklerken sahte sıfır gösterilmez; hata yeniden denemeyle kurtarılabilir.

Doğrulama: 347 backend testi ve iki hedefli Edge E2E senaryosu geçti
(günlük yerleşimi/ay sınırı/kaydırma ve ders tamamlamanın istatistiklere yansıması).
Altı locale 978 eşleşen anahtar içerir. Edge'de 1440/390/320px, altı UI dili,
boş/dolu/yalnız pratik, yükleme, hata/yeniden deneme, konu sayacı hatası,
kelime/konu salt okunur ayrıntısı, klavye odağı ve azaltılmış hareket kontrol edildi.
Dolu/hatalı durumlar yalnız tarayıcı GET yanıtlarıyla temsil edildi; üretim
veritabanı veya model sağlayıcısı değiştirilmedi. Uygulama süreçleri 8010/5173'te
korundu. Çıktılar output/playwright/journal-*.png ve journal-*-check.js içindedir.

## 18 Kasım — Geçmiş kaydı ile boş gün ayrımı

Eski study_activities kayıtlarında legacy kimliği bulunabilir. Günlük toplam
bu kayıtları içerirken /stats/activity yalnız güvenilir, eşleşen entry_uid
ile mevcut kelime/konuyu döndürür. Günün sayfası bu iki kaynağı birlikte okur:
öğrenme/tekrar toplamından çözümlenen öğeler çıkarılarak erişilemeyen geçmiş
adetleri gösterilir. Özet pozitifken boş gün mesajı verilmez. Kimlik tahmini,
eski olayları yeniden yazma veya kullanıcı verisini değiştirme yapılmaz.
Yeni, UID bağlantısı mevcut etkinlikler normal ayrıntı listelerinde gösterilir;
silinmiş kayıtlar geçmiş sayaçlarını kaybetmez. Diğer çalışma oturumları yalnız
mevcut kayıt tercihi izin verip tamamlandıklarında günlüğe girer; tercih sessizce açılmaz.

Doğrulama: 347 backend testi ve genişletilen bir hedefli Edge E2E senaryosu
geçti. E2E; 7/30/90 gün sayıları, sağa hizalı dönem seçici, kaydırmasız grafik,
pozitif çubuğun merkezlenmesi ve ayrıntıları bulunamayan dört eski kaydın boş
gün sayılmamasını denetler. Gerçek yerel 8 Ekim verisi salt okunur olarak
incelendi: dört legacy olayın sayaçları korunur, mevcut UID eşleşmesi yoktur.
320/390/768/1024/1440/1900px genişliklerde tüm dönemler taşmasız; altı dil
320px'te kontrol edildi. Altı locale 979 eşleşen anahtar içerir. Ekranlar ve
ölçümler output/playwright/journal-followup-* içindedir. Üretim DB'sine yazılmadı;
mevcut 8010/5173 süreçleri yeniden başlatılmadı, gerçek AI isteği yapılmadı.

18 Kasım ince çizgi doğrulaması: frontend build geçti. Edge'de gerçek geçmiş
verisiyle 90 günlük görünümde seri 1px, merkez farkı 0.008px altında ve taban
noktası 1x1px olarak ölçüldü. 1440/390/320px'te grafik ve sayfa yatay taşması
sıfırdır. Görsel: output/playwright/journal-thin-90.png.


## 18 Kasım — Defter listeleri, etiket kaydı ve CSV doğrulaması

Konu arama/filtre/sıra/sayfa durumu URL'dedir; yazı araması 300ms bekler,
geçmiş dönüşü aramayı geri getirir. Önceki sayfa sonuçları korunurken güncelleme
bildirimi ve aria-busy gösterilir. Açılır liste kontrolleri Escape ile kapanır
ve açan düğmeye odağı döndürür. Kaydırma/normal Tab davranışı korunur.

WordCreate/WordUpdate label_ids kabul eder. CRUD, bütün etiketlerin aynı kursun
word kapsamına ait olduğunu metni değiştirmeden doğrular; tek commit ile içerik
ve atamaları kaydeder. PATCH'te alanı göndermemek korur, [] temizler, null
reddedilir. CSV WordImportRow sözleşmesi ayrı tutulur; parti etiketi korunur.
DB şeması/göçü veya kullanıcı içeriği dönüştürülmez. Reload'suz çalışan eski
backend yeni form alanını okuyamaz; kaynak güncellendikten sonra yeniden açılış gerekir.

Görüntüleme salt okunurdur; etiket atamaları düzenleme formundadır. Yeni etiket
kataloğu oluşturma ayrı ve görünür bir işlemdir. Form/etiket taslağı kapanış,
route ayrılışı ve beforeunload korumasını kullanır. Taslak durumu layout effect
ile eşitlenir; düzenleme sonrası hızlı Escape eski temiz durumu kullanmaz.
Panel açıkken arka uygulama inert ve aria-hidden olur; kapanış önceki değerleri
ve odağı geri getirir.

Kelime CSV başlıkları gerçek alan/dil kimliği olarak doğrulanır; konum tek başına
kimlik değildir. Şablon ve dışa aktarma aynı şemayı üretir. Arayüz dilinden
bağımsız altı dilin başlıkları kabul edilir. İçe aktarma önizlemesi kayıt alanlarını
gösterir; belirsiz aynı-terim değişimi engellenir ve tam liste yüklenmeden onay
açılamaz. Yeni dosya seçildiğinde eski dosya okuma yanıtı uygulanmaz. Konu aktarımı
kısmi başarı sayısını korur; yeniden deneme mevcut başlıkları atlar. Gerçek sağlayıcı
ve kullanıcı veritabanı bu arayüz doğrulamalarının parçası değildir.


Doğrulama — 18 Kasım: 349 backend testi, 26 Edge E2E senaryosu, frontend
build ve lint geçti. Altı locale 1016 eşleşen anahtar içerir. 320px'te altı
dilin kelime/konu listeleri ve ekleme formları yatay taşmasızdır; 390px okuma
panelleri de kontrol edildi. Filtreli listeden Etiketler'e gidip açık geri
kontrolüyle dönmek URL aramasını/seviyesini korur. Konu aramasında beş harf
tek debounced isteğe dönüşür. CSV altı dilde, ters sütun ve yardımcı dil
sırasıyla doğru eşleşir; bilinmeyen başlık engellenir. Kelime/etiket taslağında
kapatmayı reddetmek yazılanı korur. Geçici 8012/5178 ortamında formdan yeni
etiket oluşturup kelimeyle kaydetme, kaydedilmiş atamayı kaldırma ve konu
etiketlerinin ayrı kalması gerçek yerel API ile doğrulandı. Gerçek 8010 verisine
yazılmadı; gerçek AI/TTS çağrısı yapılmadı. Test servisleri kapatıldı; kullanıcı
8010/5173 süreçleri korundu. Kanıtlar output/playwright/entries-upgrade-*
ve entries-label-save-result.txt, backend sonucu output/pytest-entry-library/results.txt.


## 23 Kasım — Kalıcı dinleme sonuçları ve devam

Dinlemede her kontrol edilen yanıt hemen saklanır ve yalnız o sorunun cevap
anahtarı açılır. Aynı yanıt idempotenttir ve farklı seçenekle puan değiştirilemez.
Son yanıtta sonuç, tamamlanma ve varsa etkinlik birlikte kaydedilir. Hazırlanan
metin ve sorular ses hatasında korunur. Yeni kayıt ses tamamlanana kadar
geçmişte görünmez ve oynatıcı açılmaz. Hazırlıkta Geri, formu korur. Başlatılmış
ses isteği tamamlanırsa sonradan geçmişe kaydolabilir. Eski ses kaydı olmayan
tamamlanmış çalışmanın metni ve mevcut sonuçları açılabilir. Eski `finish`
çağrıları korunur. Geçmiş sırası oluşturma tarihine dayanır.
Tamamlanan kayıtta konum/hız kaydı sürer. Kaydetme hatası tekrar denenebilir.


## 23 Kasım — Yazma doğrulaması ve geriye uyumluluk

Yeni görev/dönüt ancak şema, kaynak alıntısı ve editör incelemesi başarılıysa
oturuma yazılır. Kelime aralığı sağlayıcının değerlendirmesinden bağımsız
hesaplanır. Olumsuz kararlar da kaynak metinle yeniden kontrol edilir.
Dönüt hatası mevcut taslak ve değerlendirmeleri silmez. İlk görev hazırlanırken
sayfadan ayrılma geç gelen oturumu yeniden açmaz. Mevcut negatif kimlik,
heartbeat, çıkış, archive_finish transaction'ı ve makbuz sözleşmeleri sürer.
Kendi metninde seviye dayatılmaz; açık hedef seviye seçimi korunur. Yeni metadata
JSON state içindedir; DB şema göçü veya eski kayıtları yeniden üretme yoktur.


## 23 Kasım 2026 — Sohbet kanıtı ve gönderim güvenilirliği

Sohbette gönderilmiş transkript ile gönderilmemiş taslak ayrıdır. Son analiz
sunucunun tüm transkriptinden çıkarılır; istemci metni veya taslak konuşmanın
yerine geçmez. Mesaj kimliği + gerçek kullanıcı alıntısı kontrolü yapılır;
analiz transkript hash'ine bağlı olduğundan yeni mesaj sonrası güncel sayılmaz.
Mesajlar sessizce düşürülmez; 400 mesaj veya 90.000 karakter giriş sınırı açık hata verir.
Tamamlanmış arşiv yalnız evaluate için değiştirilebilir, message/draft kabul
etmez. Sohbet kelime seçimi kurs, oturum, gerçek mesaj ve karakter aralığına
bağlıdır; deftere kayıt Okuma'nın imzalı aday ve işlem güvenliğini kullanır.
Geçmiş ve kullanıcı verileri için yeni tablo/migrasyon gerekmez; eski arşiv
alanları okunabilir. Etkin sohbet halen geçicidir ve isteğe bağlı arşivlenir.

Doğrulama: yeni backend testleri kaynak alıntısı reddi, tüm konuşma bağlamı,
taslak dışlama, eski analiz uyarısı, uzun transkript, açık sınır, arşiv analizi
ve kelime açıklaması → deftere kaydı kapsar. Edge E2E gönderim sırasında
yazma, aynı kimlikle yeniden deneme, dil notları, seçim, analiz, mobil taşma
ve arşiv açmayı kapsar. Geçici DB/sentetik sağlayıcı kullanılır; gerçek Gemini
yanıt kalitesi ve fiziksel mobil klavye kabulü ayrıca yapılmalıdır.

Bu değişikliğin son doğrulaması: 419 backend testi, 34 Edge E2E testi, frontend build ve değişen TypeScript dosyalarında ESLint geçti. Altı locale dosyasında 1168 eşleşen anahtar doğrulandı.


## 23 Kasım 2026 — Konuşma kaydı güvenilirliği

Konuşma kayıtları (id, sequence, message_revision) ile sıralı ve idempotent
upsert edilir. Geciken eski sürüm ve elle düzeltilmiş kaydı ezmeye çalışan ASR
güncellemesi uygulanmaz. Eski arşivler legacy-index kimliğiyle okunur; yeni
tablo veya şema migrasyonu gerekmez. Genel analiz yalnız final kullanıcı
transkriptinden kanıt alır, kullanıcı konuşmamışsa reddedilir. Analiz hash'i
metin, rol, kimlik, final/partial ve kesilme durumuna bağlıdır. Arşivde yalnız
analiz yenilenebilir; mesaj ekleme/düzeltme yapılamaz.

İstemci tek kaynak sahibiyle mikrofonu, çalma düğümlerini ve soketi temizler.
Eski çalma saati yeni oturuma taşınmaz. Kayıt kuyruğu başarısızsa tamamlamaya
ve analize geçilmez. Son ASR parçası bekleme süresinde tamamlanmazsa partial
olarak korunur ve otomatik beceri kanıtı sayılmaz; kullanıcı dökümü inceleyip
düzeltebilir. Fiziksel ses ve gerçek sağlayıcı kalitesi sentetik kabulden ayrıdır.

Son doğrulama: 428 backend testi ve tam 38 Edge E2E paketi geçti. Son konuşma kontrolleri ayrıca erken kapanma, ses saati, final ASR bekleme, kapalı mikrofonla GoAway/ağ yenileme, kayıp bitirme yanıtını aynı kimlikle tekrar deneme ve kelime seçimini kapsar. Altı locale dosyasında 1208 eşit anahtar vardır. Build ve değişen TypeScript dosyalarında ESLint doğrulanır; gerçek Gemini/mikrofon/hoparlör kabulü yapılmamıştır.

## 23 Kasım — Ses referansı, denemeler ve yaşam döngüsü

Sound referans kimliği tam kanonik metnin hash'idir. Cümle kimliği kaynak
konumuna bağlıdır; metin değiştirilmeden cümle sesleri hazırlanır. Yüklenen
sesin gerçek süresi decoder'dan gelir; MIME etiketi veya istemci süre beyanı
kanıt sayılmaz. FFmpeg, ağ/dosya protokolleri kapalı pipe girdisiyle, 12 saniye
zaman sınırında en fazla 61 saniye çözer. 0,4–60,2 saniye dışı, bozuk veya
5 MB üstü kayıt reddedilir. UI sınırı 60 saniyedir; 0,2 saniye kapanış payıdır.
Aynı X-Take-Id ve veri/kapsam tekrarı aynı kaydı döndürür; kimlik başka veriyle
kullanılırsa 409 döner. Beş kayıt sınırı tekrar isteğine uygulanmaz. Hazırlanmış
referans sesleri oturum başına toplam 50 MB sınırına sahiptir.

Tarayıcı mikrofon isteğini iptal edebilir. 30 saniyelik izin zaman aşımı,
geç gelen izin akışının kapatılması, 60 saniyelik kayıt ve 2,5 saniyelik
stop sınırı vardır. Track kaybı, çıkış, pagehide ve oturum süresinin dolması
mikrofonu ve oynatmayı kapatır. Tek oyuncu ve tek kayıt yaşam döngüsü vardır;
yenilenmiş nesne URL'leri ile önizleme URL'leri çıkışta serbest bırakılır.

Geçici kayıtlar tamamlanmada silinir; açık arşiv seçiminde yalnız kabul edilmiş
kayıtlar, metin, hazır örnek/cümle sesleri ve mevcut incelemeler aynı transaction'da
saklanır. Önizleme bitirmeden önce kullanılmalı veya silinmelidir. Bitirme isteği
başladıktan sonra arşiv kararı ve çalışma içeriği dondurulur; kayıp yanıt aynı
istek/revision ile yeniden denenir. Negatif oturumlar ve içeriksiz makbuzlar
önceki sözleşmeyi sürdürür. Arşiv geçici gibi etiketlenmez.

Yeni ses tabloları/kolonları idempotent göçle eklenir. Eski kayıtların sesi ve
kimliği değiştirilmez; metadata bilinmiyorsa uydurulmaz. Kullanıcı DB'sinde
toplu veri düzenleme yapılmaz. Testler bellekiçi/geçici DB ve sentetik ses/
sağlayıcı kullanır; gerçek mikrofon, hoparlör, aksan ve Gemini ses değerlendirme
kalitesi ayrı kabul gerektirir.


23 Kasım son doğrulaması: 437 backend testi ve 43 Edge E2E geçti. Frontend
build, değişen TypeScript dosyalarında ESLint ve altı locale'in 1299 eşit
anahtarı kontrol edildi. 320px'de altı dil, dil değişiminde örnek sesin
korunması, kayıp yükleme/bitirme yanıtı, cümle referansının taşınması, metin
seçimi, arşiv, geç izin ve mikrofonun kapanması sentetik tarayıcı akışlarıyla
kontrol edildi. FFmpeg ile gerçek WebM/Opus, Ogg/Opus ve MP4/AAC çözümü ve
uzun kayıt reddi ayrıca doğrulandı. Göç eski ses baytlarını koruyarak iki kez
çalıştırıldı. Kullanıcı DB'si değiştirilmedi; testler geçici DB kullandı.


Canlı sağlayıcı kontrolü: Kullanıcı kaydı yerine kısa TTS örneği kullanıldı.
Kayıtlı gemini-3.8-flash-lite-tts ile ses üretimi ve gemini-3.5-flash-lite ile
metin üretimi + editör incelemesi geçti. Yeni şemada ilk kontrolde bulunan
$defs/$ref uyumsuzluğu ortak response_schema() genişleticisi kullanılarak
giderildi ve regresyonla korundu. Gerçek ses girdisiyle ilk değerlendirme
200/uygun transkript döndürdü; bağımsız inceleme yoğunluk nedeniyle 503
UNAVAILABLE döndürdüğünden tam canlı ses incelemesi kabul edilmiş sayılmaz.
Böyle bir hatada ilk inceleme sonuç diye yayımlanmaz, kayıt korunur ve açık
tekrar deneme mümkündür. Fiziksel mikrofon/hoparlör veya farklı aksanların
kalitesi doğrulanmadı. Kanıtlar output/sound-audit/ altındadır.


## 23 Kasım — Ortak medya kontrolü yaşam döngüsü

Tüm dosya oynatıcıları AudioPlayer içindeki gizli HTMLAudioElement kullanır;
native controls sunan ikinci bir yol yoktur. Kaynak/unmount temizliğinde oynatma
ve ortak sahiplik bırakılır. Sayfa dışındaki cihaz sesleri de ortak sahipliği
kullanır; kapanmış utterance callback'leri yeni ses durumunu değiştiremez.
Shadowing tekrar beklemesi başka bir ses başladığında iptal olur. Live çıkışını
başka oynatma keserse mikrofon otomatik açılmaz/kapanmaz; mevcut kullanıcı
tercihi korunur. Ses kontrollerinin sentetik doğrulaması, fiziksel cihaz veya
sağlayıcının işitsel kalitesi kabulü anlamına gelmez.

Ortak oynatıcı son kontrolü: 437 backend testi, 14 ilgili Edge E2E testi,
frontend build ve değişen dosyaların ESLint kontrolü geçti. Altı locale 1315
birebir aynı anahtara sahiptir. Önceki geniş Edge turunda 43 senaryo geçti;
cihaz sesi testinin eksik sentetik utterance nesnesi tamamlandı ve Vite
reload sırasında kesilen iki senaryo dahil ilgili testler yeniden geçti.
Testler geçici DB ve sentetik mikrofon/sağlayıcı/cihaz sesi kullanır; fiziksel
cihaz kabulü bu UI kontrolünün kapsamına dahil değildir.


## 26 Kasım — Kelime ve konu çalışmalarında yeni deneme

Bu bölüm eski kaldığı yerden devam ve sekme taslağı hükümlerinin önüne
geçer. Öğren/Tekrar et kelime ve konu UI girişleri her açılışta (yenileme dahil) yeni
run, Tanı ve 0/5+0/5 başlatır. Açık çalışmada yanıt/sonuç ve ağ hatasında taslak
korunur; yeni girişe taşınmaz.

new_attempt=true Tanı'yı yeniden üretmeden denemeyi sıfırlar; takvim ve önceki
aktiviteler değişmez. Kayıtlı kelime veya konuda yeni run practice_pending=true taşır.
Ayrı prepare aksiyonu bu run'a ait 5+5 seti üretip denetler; hata halinde Tanı
okunur, eski sorulara düşülmez ve manuel retry yapılabilir. Aynı run'da prepare
başarılıysa tekrar çağrı üretim/revision değişikliği yapmaz. UI, run kimliğiyle
QueryClient üzerinden StrictMode çağrılarını tekilleştirir; otomatik retry,
focus/reconnect üretimi yoktur. Geç cevap revision/CAS ile reddedilir; yeni run'ı
ezemez. Soru geçmişi ve üretim modeli DTO'da gönderilmez. Baştan başla yeni
deneme kimliğiyle aynı soru setini kullanır ve Tanı'ya döner. Hazır soru seti
için prepare gerekmez. Eski refresh_content API'si teknik uyumluluk içindir, UI'da yoktur.
Kayıtlı anlam/terim/seviye/tür değişikliği denetimi sürer. Şema göçü veya kullanıcı
DB'sine toplu müdahale yoktur.

## 28 Kasım — Tamamlama ve sağlayıcı hatasında devam

Yanıt kaydı, çalışma denemesi, takvim ve benzersiz aktivite aynı transaction
içindedir. Kaydedilmiş isteğin yanıtı ağda kaybolursa aynı request_id ile
yeniden denemek mevcut sonucu döndürür. Kota ve model erişimi hatasında
alternatif model yalnız başarısız işlem içindir. Doğrulanamayan yanıt ya da
sağlayıcı kesintisi ilk yanlışın düzeltme hakkını tüketmez. Tam referans,
tam düzeltme ve hata maddeleri ilk yanlış DTO'sunda gönderilmez.
