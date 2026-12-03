# 09 — Bağımsız çalışma alanları

Güncelleme: 23 Ekim 2026. Kelime/konu dersi için [12](12-learning-path-contract.md),
veri/tekrar/tamamlama için [13](13-reliability-contract.md) önceliklidir.

## Etkin alanlar ve saklama

| Alan | UI yolu | İçerik/ilerleme |
|---|---|---|
| Kelime | `study/vocabulary` | Kalıcı ContextLesson; bu belgenin bağımsız pratik motoru değildir |
| Konu | `study/topics` | Kalıcı kişisel konu dersi; eski toplu programlar etkin değildir |
| Okuma | `study/reading`, `study/reading/history` | Etkin çalışma geçici; bitirirken isteğe bağlı okuma geçmişi |
| Dinleme | `study/listening` | Kalıcı metin/soru/ses ve geçmiş |
| Yazı | `study/writing` | Etkin oturum geçici; metin, görev ve dönüt isteğe bağlı geçmişe eklenir |
| Sohbet | `study/chat` | Etkin oturum geçici; mesajlar ve dönüt isteğe bağlı geçmişe eklenir |
| Konuşma | `study/speaking` | Live oturumu geçici; mevcut transkript ve dönüt isteğe bağlı geçmişe eklenir |
| Shadowing | `study/shadowing` | Metin ve hazırlanmış model sesi isteğe bağlı geçmişe eklenir |
| Telaffuz | `study/pronunciation` | Metin, hazırlanmış model sesi ve eklenmiş kayıtlar isteğe bağlı geçmişe eklenir |

Çalışma merkezi dokuz alan gösterir; genel Son çalışmalarım paneli yoktur.
Günlük dil ve hazır grammar kataloğu kaldırılmıştır. Backend'deki `grammar`
adı bazı kişisel konu/uyumluluk yollarında kalır; hazır müfredat anlamına gelmez.

## Ortak hazırlık

Okuma, Dinleme, Shadowing ve Telaffuz'da YZ hazırlasın veya kendi metni seçilir.
Yazı atölyesi, Sohbet ve Konuşma doğrudan konu ve seviye formuyla başlar.
Varsayılan üretim kaynağı Serbest çalışma'dır. Defterimden seçeneği reviewing/learned kelime ve konuları auto veya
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

Bu beş alanda başlığın yanındaki geçmiş bağlantısı `study/<mode>/history`
görünümüne gider. Tamamlama penceresindeki Geçmişe ekle seçeneği varsayılan
olarak kapalıdır. Seçilirse `archive_finish` bir tamamlanmış PracticeSession ve
varsa telaffuz kayıtlarını onayla aynı işlemde saklar. Onay kayıt kimliğini
döndürür. İlgili alana özel geçmiş yerel güne göre gruplanır ve başlık araması,
sıralama, yeniden açma ve onaylı silme sunar. Arşiv açıldığında mikrofon,
Live bağlantısı ve yeni ses üretimi başlamaz. Konuşmada mevcut transkript ve
varsa tarayıcıda mikrofon seviyesinden tahmin edilen aktif konuşma süresi saklanır.
Kısa sözcük araları süreye katılır. Mikrofon kapalıyken ölçüm durur. Geçmiş
toplam süreyi milisaniye olarak saklar. Eski kayıtlarda süre alanı boş kalır.
Yazı kelime sayısını kaydedilen son taslaktan, Shadowing ve Telaffuz örnek
metinden alır. Sohbet sayısı kullanıcı ve YZ'nin kaydedilen mesajlarının toplamıdır.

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

Seçim `/explain` ile bağlamda açıklanır. UI iki kayıt hedefi sunar: Kelimeler ve
Konular. word/phrase aynı kelime defterine, topic konu defterine gider; API'deki
phrase eski istemciler için kelime defteri isteği olarak yorumlanır. Kalıp bilgisi
Word.lexical_kind ile korunur. Temel/yaygın kelimeler öğrenmeye değmez diye reddedilmez.
Seçim boşlukları konum doğrulamasından sonra temizlenir; kaynak örnek seçilen
kullanıma ait tam cümle olmalıdır. Açıklama, kısa kullanım notu ve örnek ayrı alanlardır.
Gerçek bağlam eksikliği ile desteklenmeyen kayıt hedefi ayrı reason değerleri taşır.
Belirsiz veya eksik seçim kayıt önermez. `/prepare` gerekli ayrıntıları
tamamlar. Geçici toplama listesi gözden geçirilir ve `/save` tek transaction'da
new kayıtlar oluşturur; başarısızlıkta liste korunur. Bu, öğrenme takvimini
tamamlanmış saymaz. Yeniden kayıtta anlam/konu açıklaması eşleşmesi gözetilir.

22 Kasım: Başarılı açıklamalar yalnız mevcut okumanın React belleğinde, seçim ve
kayıt hedefi başına korunur; otomatik sonucun uygun hedefi de aynı yanıtı kullanır.
Tür değişimi/sağlayıcı hatası önceki başarıyı silmez. Açıklama hazırlanırken pencere
kapatılabilir; kapanmış veya daha yeni seçime ait olmayan geç yanıt uygulanmaz.
Toplama penceresi hedef defteri gösterir, sabit kaldırma düğmesi ve görünür alt
kaydetme eylemi kullanır. `/revise` imzalı, hazırlanmış adayın başlık/anlam/açıklama/
seviyesini düzenler; kelime veya anlam değişiminde yardımcı çeviriler ve sözlük
ayrıntıları yeniden üretilir. Terim değişirse yeni örnek üretilir; özgün kaynak
örneği token içinde ayrı tutulur. Başarısız revizyon önceki adayı korur.
Bitirme, kaydedilmemiş adaylar için önce kaydet/at/geri dön kararı ister;
tamamlanma ve çıkış izni yalnız başarılı finish sonrasında kesinleşir.
Soru sonuçlarında seçilen yanlış/doğru seçenek etiketlenir; kanıttan kaynak metne
dönülebilir. Hedef içerik lang taşır; kaynak metnin DOM textContent'i değişmez.

Soru/aday token'ları imzalıdır; şifreleme veya kalıcı oturum değildir. İşlem
anahtarı backend yeniden başladığında değişir. Okumanın tamamlanması ayrı
UUID run_id ile `/reading/finish` üzerinden idempotent içeriksiz olay olabilir.
Bu token'lar, CompletionReceipt tablosundaki onayla aynı mekanizma değildir.

Okuma girişindeki **Okuma geçmişi** deftere ait kayıtları varsayılan olarak
en yeni önce gösterir. Liste başlık araması ve yeni/eski sıralaması sunar.
Satırda kelime sayısı ve varsa seviye görünür.
**Geçmişe ekle** bitirme penceresinde varsayılan olarak kapalıdır. Seçilirse
aynı UUID ile özgün metin, hazır sorular, seçili yanıtlar ve varsa sonuç korunur.
Kullanıcının kendi metninin başlığı ilk dolu satırdan alınır. Arşivde sorular ve
kanıtlar yeniden üretilmeden açılır; henüz değerlendirilmemiş soruların ilk
sonucu sonradan kaydedilebilir. Toplanan kayıtların deftere yazılması ayrı karardır.
Onaylı geçmiş silme kelime, konu ve çalışma günlüğü kayıtlarını etkilemez.

## Kalıcı dinleme

Dinleme girişindeki iki çalışma seçeneğinin üstünde Dinleme geçmişi bağlantısı
bulunur. Geçmiş `study/listening/history` görünümünde açılır; eski
`study/listening?view=history` bağlantıları bu görünüme yönlenir.
Tek başlangıç eylemi metin/soru ve ses hazırlığını yürütür. Yeni çalışmalar
ses kaydı tamamlanınca açılır ve geçmişte görünür. Hazırlık hatasında aynı
oturumun eksik adımı tekrar denenir. Geçmiş başlık araması, tarih grupları,
kayıtlı sesin gerçek süresi, seviye ve onaylı silme sunar. Sesi olmayan
kayıtların süre alanı görünmez. Çalışma satırdan açılır.
Geri, çalışmanın açıldığı hazırlık ekranına veya önceki arama, sıralama ve sayfaya döner.
Bu içerik ve ses DB yedeğine dahildir.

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

## 16 Kasım — Yazma bağlamı, kaynak seçimi ve geçiş hataları

Yazma değerlendirmesi saklanan gerçek assignment başlığını ve yönergesini
isteme referans veri olarak ekler. Kullanıcı kendi metniyle başlamış ve görev
üretilmemişse görev şartları uydurulmaması açıkça istenir. Bu, yanıtların
dilbilimsel kalitesini tek başına kanıtlamaz; canlı Gemini kabulü ayrıdır.

Manuel kelime seçimi 25 kayıtlık sayfalarla tüm sonuçlara ulaşır. Arama
sayfayı 1'e döndürür; seçilen kimlikler ve adlar sayfa/arama değişiminde
korunur. Yirmi kelime seçim sınırı değişmez. Konular yalnız Defterimden +
manuel konu seçimi gerektiğinde yüklenir. Serbest çalışma açıklaması
yazma/sohbet/konuşma modlarının gerçek işlevine göre yerelleştirilir.

Çalışmalar arası aktarım başarısız olduğunda mevcut taslak korunur, ortak
hata alanı ve aynı geçişi yeniden deneme sunulur. Terk edilmiş sayfanın geç
yanıtı yönlendirme yapmaz; açılmamış geçici oturum temizlenir.

## 16 Kasım — Serbest yazma geri bildirimi

Eski oturumlarda görev yok ve kullanıcı metni varsa gizli varsayılan yazı türü değerlendirme
bağlamından çıkarılır. Üretilmiş görevde gerçek başlık/yönerge korunur.
Değerlendirme, görev maddelerinin ancak öğrenci metnindeki açık kanıtla
karşılandığını belirtmeli; konuya değinmek soru sormak sayılmaz. Görev yoksa
deneme uzunluğu veya giriş/sonuç şartı dayatılmaz. Geçerli ifadelerin isteğe
bağlı geliştirmeleri gerçek hata düzeltmelerinden ayrılır; revizyonda
yazarın söylemediği olay/deneyim eklenmemesi istenir. Modelin bu kurallara
uyumu canlı kalite kabulünde ayrıca doğrulanmalıdır.

## 16 Kasım — Kanıtlı görev değerlendirmesi

Yeni yazma görevleri bağımsız yükümlülükleri requirements listesinde saklar;
eski title/prompt görevleri açılabilir. Yazma geri bildirimi requirements
satırlarında requirement/status/evidence/explanation döndürür. Yeni görevde
her kayıtlı madde tam bir kez yer almalıdır; eski görevler istemden ayrıştırılır
(tam madde kapsamı eski kayıtlar için aynı kesinlikte doğrulanamaz). Met
sonucu boş olmayan, öğrenci metninde birebir geçen alıntı gerektirir.

Görev sonucu backend'de incomplete/uncertain/complete olarak hesaplanır.
Görevli yazmada sağlayıcının serbest özeti atılır; frontend altı dilde bu
sonucu ve her madde/kanıtı gösterir. Bu durum, maddelerin anlamsal olarak
doğru değerlendirildiği garantisi değildir. İngilizce ask/inquire/request
maddelerinde düz bildirimin soru sayılması ek olarak engellenir; soru
biçimi sezgisel kontrolü başka dil yapılarına genellenmez.

İngilizce revizyonda kaynakta olmayan cümle içi büyük harfli adlar saptanırsa
revizyon gösterilmez; geri bildirim korunur. Bu dar koruma kapsamlı özel ad
tanıma veya bütün uydurma ayrıntıları yakalama garantisi değildir.

Yeni sağlayıcı WritingTask yanıtında requirements zorunlu ve en az bir
maddedir; eski oturumun JSON içeriği bu şemaya yeniden parse edilmediğinden
mevcut başlık/yönerge kaybolmaz. Görev incomplete/uncertain olduğunda
serbest övgü listesi de atılır; modelin maddelerle çelişen başarı iddiaları
bu alandan tekrar gösterilmez. Dilbilgisi geliştirme önerileri ve madde
kanıtları korunur. Bu kısıtlama geri bildirimin bazı olumlu yorumlarını da
saklayabilir; görev tamamlandı izlenimini önlemeyi tercih eder.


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

18 Kasım: Çalışma merkezinin dokuz girişi kompakt dört gruplu dizindir.
Her giriş hazırlık/seçim alanına gider; tıklamak otomatik ders/ses üretmez.
Gösterim metinleri studio.directory altında altı dilde ayrıdır; iç hazırlık
ve ders açıklamaları aynı kalır. Yeni geçmiş/önerilen sıra veya oturum
saklama davranışı eklenmemiştir.

Doğrulama: frontend build/lint ve 20 ilgili backend testi geçti. Edge'de altı
dilde 1440/1024/768/390/320px genişlikler, dokuz görünür alan, dört grup,
hover/klavye odağı ve azaltılmış hareket kontrol edildi. Dokuz bağlantının
her biri doğru hazırlık/seçim başlığını açtı; girişlerde POST/PUT/PATCH/DELETE
isteği gözlenmedi. UI/rota kontrolleri gerçek model veya mikrofon kabulü değildir.
Altı locale 994 eşleşen anahtar içerir. Çıktılar output/playwright/study-directory-*
içindedir. Kullanıcının DB'si ve çalışan 8010/5173 süreçleri korunmuştur.


## 23 Kasım — Dinleme doğruluğu ve çalışma yüzeyi

Yeni dinleme içeriği `services/listening_quality.py` üzerinden hazırlanır. Kendi
metninde sağlayıcı yalnız başlık/soruları döndürür; özgün metin boşluklarıyla
korunur. Yeni üretimde tam dört farklı soru, normalize edildiğinde farklı
seçenekler, kaynakta aynen bulunan kanıt ve her seçeneğe özgü kısa ana dil
dönütü gerekir. Ayrı editör incelemesi anlam/seviye ve doğal ana dil kullanımını
kontrol eder. Seçili modelde en fazla bir onarım vardır; doğrulanmayan içerik
kaydedilmez. Eski metin/soru/sesler yeniden üretilmez.

Kaynak bağlamı seçili kelimelerin ana dil anlamlarını içerir. Dinlemede otomatik
seviye kelime ve konu seviyelerinden seçilir; bilgi yoksa A2 kullanılır.
Kendi metni yolu saklı defter seçimlerini üretime taşımaz. Girilen isteğe bağlı
başlık model başlığının üzerine yazılır.

YZ ile hazırlanan dinlemede tema, metin türü ve yaklaşık süre seçilebilir.
Süre seçenekleri 30 saniye, 1, 2, 3 ve 5 dakikadır. Varsayılan süre 2 dakikadır.
Seçimler hem Serbest çalışma hem Defterimden ile kullanılır. Süre doğal okuma
hızı için bir hedeftir. Oynatıcı üretilen sesin gerçek süresini gösterir. Yeni
seslerde başlık önce okunur, ardından transkripte geçilir. Soruların kanıtı
transkript gövdesinden gelir.

2, 3 ve 5 dakikalık YZ üretiminde başlık ve metin, WAV ve sorular ayrı
aşamalarda saklanır. Süre hedefinden fark 30 saniyeyi veya hedefin %20'sini
geçiyorsa (hangisi büyükse) bir düzeltme denenir. Daha yakın kayıt seçilir.
Belirgin fark kalırsa hedef ve gerçek süre hazırlık ekranında gösterilir.
Bu sesle devam et son metnin sorularını hazırlar. Sorular hazır olana dek
çalışma geçmişte görünmez. Soru aşamasını yeniden denemek kayıtlı sesi kullanır.

Her soru kendi `listening_answer` eylemiyle kontrol edilip saklanır. İlk cevap
değişmez. Aynı cevap tekrar gönderilirse mevcut sonucu döner. Son cevapla
tamamlanma ve etkinlik aynı işlemde kaydedilir. Eski `finish` çağrıları
uyumluluk için korunur. İlerleme hızı
0.25–4 aralığında kabul edilir, native ve özel hız kontrolü aynı değeri paylaşır.
Kaydetme hatası görünürdür; yeniden deneme ve kaydedilmemiş ilerleme için çıkış
uyarısı vardır. Transkriptteki seçimin açıklaması ve deftere eklenmesi Okuma
API'sini kullanır.

Geçmiş `created_at` değerine göre tarihe gruplanır. En yeni veya en eski önce
gösterilebilir. `q`, `sort` ve `page` URL'de korunur. Eski durum ve sayfa boyutu parametreleri Dinleme
geçmişinde yok sayılır. Arama 300ms bekler ve önceki istek iptal edilebilir.
Boşalmış son sayfa backend'de geçerli sayfaya sıkıştırılır.

Doğrulama: 395 backend testi, 31 Edge E2E senaryosu ve frontend build geçti.
Son ses yükleme düzenlemesinden sonra üç dinleme senaryosu ve değişen TS/TSX
dosyalarında ESLint tekrar kontrol edildi. Altı locale 1099 eşit anahtar taşır.
Testler geçici DB/sentetik sağlayıcı kullanır; gerçek Gemini/TTS ve fiziksel
cihaz kabulü yapılmadı. Masaüstü/mobil görüntüler output/playwright/listening-*
altındadır. Kullanıcının DB dosyası değiştirilmedi.


## 23 Kasım — Yazı atölyesi görevi, dönütü ve editörü

Sayfamı aç işlemi yazma görevini hazırlar ve boş bir editör açar. Hata olursa
mevcut geçici oturumda yeniden deneme sunulur. Otomatik seviye mevcut kelime
seviyelerini, bilgi yoksa A2 kullanır.

Yeni görev `NewWritingTask` ile başlık, ana dil yönergesi, hedef okuyucu, amaç,
2–3 yönlendirici soru, atomik içerik beklentileri, min_words/max_words ve tam
olarak eşleşen length_requirement taşır. Eski görevler bu alanlar olmadan
okunabilir. Boş başlık/yönerge/beklenti reddedilir. `writing_quality` ayrı
systemInstruction/responseSchema ile görev ve değerlendirmeyi inceler.

Takıldım isteği gerçek assignment, en son kaydedilmiş draft ve son feedback'i
taşır. Yeni konu başlatmadan ana dilde tek uygulanabilir adım istenir.
Değerlendirmede hem met hem missing kararları editör çağrısıyla yeniden
incelenir; kaynakta bulunmayan kanıt/düzeltme alıntısı kaydedilmez. Kelime
aralığı backend'de boşlukla ayrılan sözcükler üzerinden hesaplanır. Eski
maddelerde yalnız açık iki sayılı kelime aralığı tanınır; yeni görevler typed
alanları kullanır. Belirsizlik korunur, resmî yeterlilik puanı üretilmez.

Alternatif metnin anlam/fakt koruması editör incelemesinde preserved olmalıdır;
changed/uncertain ise alternatif kaldırılır ve revision_withheld bildirilir.
İncelenmiş dönütte görev eksik olsa da somut dil başarıları korunabilir.
En fazla üç kaynak alıntılı düzeltme error/style ayrımı taşır. Yeni değerlendirme
başarısızsa önceki taslak/dönüt/sürümler korunur. Boş yazı sağlayıcıya gönderilmez.

WritingWorkshop görev/editör/dönüt ayrımını kullanır. Yeni değerlendirmede odak
sonuç başlığına gider. Görev ayrıntıları ve madde değerlendirmesi katlanabilir;
aynı yazıya tekrar değerlendirme düğmesi kapalıdır. Son on değerlendirme,
evaluation_count ile numaralanır ve geçmiş adıyla gösterilir. Arşiv mevcut son
taslak ile dönütleri korur; yeniden açma salt okunurdur. Eski kayıtlar göç edilmez.

Doğrulama: 407 backend testi ve 32 Edge E2E senaryosu geçti. Son hedef seviye
yönergesi değişikliği 47 ilgili backend testiyle tekrar doğrulandı. Frontend
build, değişen TS/TSX dosyalarında ESLint ve altı locale’in 1128 eşit anahtarı
kontrol edildi. Yazma akışı ayrıca dört hedefli E2E ve son görüntü kontrolünde
tekrar geçti. output/playwright/writing-workshop-* masaüstü/mobil görüntülerini
içerir. Testler geçici DB ve sentetik sağlayıcı kullanır; gerçek Gemini dil
kalitesi ve fiziksel cihaz kabulü yapılmadı. Kullanıcının DB’si değiştirilmedi.


## 23 Kasım 2026 — Sohbet mesajlaşma ve konuşma değerlendirmesi

Sohbet `ChatWorkspace` içinde ayrı bir mesajlaşma alanıdır. Gönderilen metin hemen
bekleyen balonda görünür; yanıt beklenirken yeni taslak yazılabilir. Başarısız
gönderim açıkça yeniden denenir; aynı request_id korunur. Enter gönderir,
Shift+Enter satır açar; IME composition gönderim yapmaz. Dil notları kullanıcı
mesajının altında kapalı başlar. Eski arşivlerin asistan üzerindeki notları da
okunur. Tamamlanmış arşivde düzenleme alanı yoktur; saklanmış gönderilmemiş
taslak ayrıca açılabilir. Son gönderilmiş mesaj başka bir çalışmaya taşınabilir.

Mesajların UUID kimlikleri, zamanları ve asistanın model bilgisi vardır. Eski
mesajlar sabit legacy-index kimlikleriyle okunur. Sohbet transkripti 100 mesajda
kesilmez; üretim bağlamına tüm gönderilmiş mesajlar girer. Gönderim öncesinde
transkript 400 mesaja ulaştıysa veya transkript + yeni mesaj 90.000 karakteri aşarsa chat_limit döner; mevcut
konuşma korunur, değerlendirme ve tamamlama kullanılabilir. Bu ürün sınırı
sessiz bağlam kaybını önler; sınırsız sohbet sözü verilmez.

Genel değerlendirme yalnız gönderilmiş kullanıcı mesajlarını beceri kanıtı
olarak kullanır; asistan mesajları bağlamdır. Taslak ve istemcinin evaluate.text
alanı değerlendirmeye katılmaz. Değerlendirme transkript hash'ine bağlıdır;
sonraki mesajlar stale göstergesini açar. Tamamlama penceresi önce değerlendirme
veya açıkça değerlendirmeden bitirme sunar. Değerlendirme başarısızken içerik
korunur. Arşivde evaluate yapılabilir, mesaj eklenemez. Arşiv başlığı gönderilmemiş
taslaktan türetilmez. Geçmişe ekleme varsayılan kapalı kalır.

`POST /languages/{course_id}/practice/{session_id}/explain`, message_id ve
Unicode kod noktası start/end ile seçimi sunucudaki gerçek mesaja bağlar.
Okuma'nın açıklama, anlam incelemesi, hazırlama, düzenleme ve atomik deftere
kaydetme akışı kullanılır. Yakın mesajlar bağlam olarak verilir; kaynak örnek
seçilen mesajdan alınır. UI açıklamaları sayfa belleğinde önbellekler, geç
yanıtları kapanmış pencereye uygulamaz. Kaydetmeden önce ortak ReadingCollection
inceleme/düzenleme penceresi açılır.


## 23 Kasım 2026 — Canlı konuşma çalışma alanı

Konuşma `SpeakingWorkspace` içinde tek transkript ve küçük sabit kontrol
alanıyla açılır. LivePractice yalnız kontrol yüzeyidir; LiveConversation
mikrofon, AudioWorklet, soket, transkript tamponu ve çalma saatinin sahibidir.
Mikrofon başlatma açık kullanıcı eylemidir. Mikrofon kapatma giriş sesini
durdurur; yanıt sesini kesmek ve görüşmeye ara vermek ayrı eylemlerdir.
Bağlanıyor/dinliyor/yanıt hazırlanıyor/konuşuyor/mikrofon kapalı/döküm
tamamlanıyor durumları gerçek olaylarla güncellenir. Sinyal göstergesi gerçek
giriş örneklerinden türetilir; sahte insan/çevrimiçi durumu yoktur.

Giriş transkripsiyonu finished ile model turundan bağımsız tamamlanır. Eski
finished göndermeyen modellerde yalnız model yanıtından önce başlamış kullanıcı
segmenti turnComplete ile tamamlanabilir; yeni örtüşen giriş bu şekilde
kapatılmaz. Durdurma audioStreamEnd gönderir ve son kullanıcı dökümünü en
fazla 1,5 saniye bekler; gelmeyen son parça partial kalır. Kesilen asistan
yanıtları işaretlenir; üretilmiş metnin tümünün duyulduğu varsayılmaz.

Her segment UUID, sıra, sürüm, algılanma zamanı ve model taşır. Backend upsert
yapar, sıralar, eski sürümü uygulamaz ve transkripti 100 kayıtta kesmez. İstemci
hatalı kayıtları yerel outbox'ta tutar; yeniden deneme aynı kimlik/sürüm ile
yapılır. Bitirme ve analiz kayıtlar doğrulanmadan ilerlemez. 400 kayıt veya
90.000 karakter civarında canlı görüşme durur; eldeki kayıtlar korunur ve yeni
Live başlangıcı açık sınır hatası verir.

Mikrofon kapalı/oturum durmuş ve döküm eşitlenmişken kelime seçimi ChatLexicon
üzerinden Okuma açıklama/hazırlama/inceleme/kayıt akışına gider. Seçim mesaj
kimliği, sürümü ve Unicode konumlarıyla sunucudaki metne bağlanır. Kullanıcı
kendi dökümünü düzeltebilir; özgün metin korunur. Geç gelen ASR kaydı elle
düzeltilmiş metni ezmez. Düzeltme eski genel analizi güncelliğini yitirmiş yapar.
Arşiv salt okunur transkript sunar, mikrofon açmaz; evaluate yeniden yapılabilir.
Önceki değerlendirmelerde ham JSON gösterilmez. Ses kaydı arşivlenmez.

## 23 Kasım — Shadowing / Telaffuz

Kurulumda seviye, isteğe bağlı konu/ifade ve ses/kelime vurgusu/cümle ritmi
odağı seçilir. Kendi metni en fazla 3000 karakterdir ve değiştirilmez. Ortak
ses altyapısının güncel detayı 05, medya/koruma sözleşmesi 13 içindedir.

Hazırlama güncel oturumu okur, eksik metni üretir, sonucu hemen korur ve
seçili parçanın sesini hazırlar. Ses hatası metni silmez; tekrar üretim yerine
eksik aşamadan devam edilir. Hazır ses GET ile yüklenir. Yeni parça sesi
POST /practice/{id}/audio?segment=<id> ile hazırlanır; varsayılan all tüm
metindir. Arşiv eksik parça sesi üretmez. Yeni çalışmaya geçiş parent_id ile
metni, odağı ve hazırlanmış referans seslerini kopyalar. Aktif Telaffuzdan
geçişte kayıtların silineceği ayrıca onaylanır; kayıtlar korunacaksa önce
geçmişe eklenir. İptal edilen geçiş yeni oturum oluşturmaz.

Kayıt yalnız seçili referans sesi hazırken başlar. 60 saniye ve 5 MB sınırı,
en fazla beş kabul edilmiş deneme vardır. Önizleme yerel tarayıcı belleğindedir;
kullanılmadıkça backend'e yüklenmez. Yüklemede X-Take-Id ile aynı deneme tekrar
çoğalmaz. segment/reference_id kanonik metne bağlanır. Kayıt gerçek medya olarak
çözülür ve 24 kHz mono WAV'a çevrilir. Kayıt almak veya yüklemek YZ çağrısı
yapmaz; Kaydı incele Google'a gönderen ayrı eylemdir. İnceleme ve referans
meta verisi seçili arşivle birlikte korunur. Kayıtlı arşiv yeni kayıt veya
tekil kayıt silme/inceleme kabul etmez; tüm çalışma onaylı silinebilir.

## 23 Kasım — Dinleme oynatıcı kontrolleri

AudioPlayer yalnız oynatma sunumunu yönetir; aynı HTMLAudioElement ve mevcut listening_progress API akışı korunur. Metadata yüklenince kayıtlı hız/konum uygulanır. Hız değişimi, duraklatma ve konum seçiminin tamamlanması ilerlemeyi kaydeder. UI dili değişimi ses kaynağını/konumu sıfırlamaz. Kaynak URL değişince oynatıcı yeniden kurulur; çıkışta oynatma durur. Hatalı oynatma yeniden yükleme sunar.


## 23 Kasım — Ortak oynatma bileşenleri

AudioPlayer dosya/blob oynatmanın ortak sunumudur; ClipPlayer deneme ve
önizlemelerde yerel hız ile yeniden yüklemeyi yönetir. PlaybackRates ve
PlayerIcon cihaz sesi ve Live için de kullanılır. lib/playback tek etkin
oynatmayı koordine eder: yeni oynatma önceki dosya, cihaz sesi veya Live
çıkışını durdurur; cümle tekrarındaki bekleme de iptal edilir. Telaffuz kaydı
başlarken tüm dosya oynatıcıları durur ve kayıt boyunca oynatma engellenir.

SpeakButton hedef dil sesini DeviceSpeech üzerinden doğrudan okur; ses paneli
açmaz. 25 Kasım: iki simge normal 1× ve yavaş 0,5× çarpanlarını aynı sabitten
alır. Mevcut 0.55 cihaz tabanına göre 0.55 ve 0.275 rate gönderilir. Aynı düğme
tekrar basılınca durur; diğer düğme metni baştan kendi hızında okur. DeviceSpeech'in
düşük seviye boundary/pause yetenekleri kalır, iki düğmeli UI'da hız paneli yoktur.
pagehide ve unmount utterance'ı iptal eder. Cihaz sesi ek YZ
isteği göndermez. Desteklenmeyen dilde hoparlör gizli kalır.
