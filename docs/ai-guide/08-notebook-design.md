# 08 — Güncel çalışma defteri tasarımı

Güncelleme: 23 Ekim 2026. Eski ekran ve günlük geliştirme notlarının yerine
bu aktif sözleşme kullanılır. Davranış ayrıntısı [13](13-reliability-contract.md).

## Görsel dil

- Zemin #F5F4EF, kâğıt #FFFEFA, ana metin #29332F, ikincil #66716B,
  ana vurgu #476653, ayırıcı #DEDFD7. Kırık beyaz–adaçayı tercihi esastır.
- Arayüz sistem sans-serif; ana başlıklar ve ilgili defter içeriği Georgia/serif.
  Harici font gerektirmez. Gösterişli gölge/rozet kalabalığı eklenmez.
- Logo `lingua`, dekoratif son nokta ve numaralı ana menü yoktur.
  Slogan footer'dadır. Çalışma merkezi başlığında dekoratif ayraç yoktur.
- Genel alanlarda odakta ikinci dış çerçeve eklenmez; klavye odak görünürlüğü
  korunur. Aramalarda soluk sabit alt çizgi ve ortak SearchField kullanılır.
- İlgili CSS kaynakları `index.css`, `learning-path.css`, `reading.css` dosyalarıdır;
  ölçü değiştirirken benzer yüzeyler ortak bileşenlerden güncellenir.

## Defterler ve ortak kayıt yüzeyleri

Kapak paleti sage/sand/blue'dur; diller ve renk yalnız oluştururken seçilir.
Düzenle kartı yoktur. Yönetim sürükleme tutamacı ve önce/sonra düğmeleriyle
sıralama, ayrıca onaylı silme sunar. Dil/kapak düzenleme formu geri eklenmez.

Defterler yüklenemediğinde ilk ekran, raf ve açık defter aynı kâğıt durum
kartını kullanır. Yeniden dene düğmesi defter listesini ve bağlantı durumunu
yeniler. Üst çubuk erişilemeyen servisi kısa, kum tonlu bildirimle gösterir.
Sol menü ayrıntılı hata mesajını tekrarlamaz. Kart dar ekranda tek sütundur.

Kelime ve konular aynı liste hiyerarşisini kullanır: başlık/ekleme,
arama/aktarım, filtreler, sonuç/temizleme, satırlar/sayfalama ve detay paneli.
Konu üst etiketi Konu defteri'dir. Başlangıç sayfa boyutu 10; seçenekler
5/10/25/50/100. Yalnız new/learning manuel seçilir; diğer durumlar rozetle gösterilir.

EntryDialog masaüstünde sağda 720px, 640px altında tam ekran yüzeydir;
32px içerik boşluğu, kaydırılan gövde ve sabit alt eylemler kullanır.
Görüntüle/düzenle/ekle aynı panel dilini paylaşır. Kelime ve konu alanları
ilgili ortak form ve NotebookDetail bileşenlerinden gelir. Yan panel ve büyük
görünüm iki ayrı bilgi tasarımı hâline getirilmez.

Temel bilgiler ve sınıflandırma görünür; ek telaffuz/diğer ayrıntılar disclosure
olarak açılır. Kaydet/İptal kaydırmadan bağımsız görünür. Kaydetme hatası
taslağı korur. Önceki/sonraki kayıt gezinmesi filtre/sayfa sınırlarında sürer.

## Dialog ve ders

Genel onay ConfirmProvider → Modal üzerinden ekranın ortasında açılır.
24 Ekim: İkili onaylar ortak `ConfirmationDialog` kullanır; solda Evet,
sağda Hayır vardır. Onay başlığı/metni hangi işlemin yapıldığını açıklar;
Baştan başla pencere başlığı olarak kalır. Başlangıç odağı Hayır'dadır.
Escape ve dış tıklama iptal eder; işlem sürerken kapatma engellenebilir.
İptalde ders/taslak korunur. Form kirliyken çıkış ortak taslak korumasını kullanır.
Modal odak sınırı ve açan elemana odak dönüşü korunur. Tarayıcı confirm'i
uygulama içi eylemlerde kullanılmaz; beforeunload ayrı tarayıcı davranışıdır.

NotebookLesson tanıma, 5 dizme ve 5 yazma bölümleri kullanır. Dizme alanında
seçilen parçalar sıra ve çıkarma simgesi taşır; kullanılan bankadaki parçanın
yeri korunur. Tekrarlanan sözcükler indeksleriyle ayrı kalır. Cümle yazma
alanı çizgili yüzey, 64px başlangıç ve içerikle 240px'e kadar büyüme kullanır;
daha uzun metin içeriden kayar.
Geliştirme geçişi yalnız Vite DEV ve LINGUA_DEV_STAGE_SWITCH=1 birlikteyken vardır.

16 Kasım: Çevrilecek cümle, etiketli ve sol çizgili ayrı yüzeydir. Yanıt
incelemesinde giriş/kelime bankası yerine sonuç kartı vardır. Doğru cevap
okunabilir kelime parçaları ve kısa onay çizimiyle görünür kalır; sonraki
cümleye açık devam düğmesi geçirir. Yanlışta kullanıcının sırası, özel
açıklama ve doğru ifade aynı karttadır. Cevabı göster, giriş sayacı/boş
yer tutucu/banka/ipucunu kaldırıp cevabı ve yeni soru eylemini gösterir.
İpucu Cümlenin yapısı başlığı taşır. Sonuç odağı programatik ve görünür
klavye odağıyla erişilebilirdir; azaltılmış harekette çizim/kelime giriş
animasyonu kaldırılır, onay işareti sabit görünür.

28 Kasım: İlk yanlışta düzenleme alanı ve kullanıcının cevabı korunur.
Kısa tüyo aynı soruda gösterilir ve bir düzeltme hakkı verilir. İkinci yanlışta
tam inceleme kartı açılır. Son doğru incelemesi, tamamlanma yazıldıktan sonra
okunabilir. Sağlayıcı hata eylemleri açık dersin içinde kalır. Geçici model
seçimi ve eksik defter alanını doldurma ortak Modal kullanır.
Açılış hatası kartında açıklama ve eylem grubu ortalanır. Model seçimi
gerektirmeyen hatalarda tek yeniden deneme düğmesi de ortada kalır.

## Çalışma hazırlığı ve okuma

21 Kasım: Kelime/konu seçicileri ContextStudyPage ile ortak yüzey kullanır.
Kullanıcının seçtiği Defter sekmeleri kâğıt yüzeye bağlanır.
Sekme gövdesi ve panel çizgisini örten alt birleşim aynı anda değişir; gölge ve
ayrı arka plan geçişi kullanılmaz. Yalnız yazı/simge rengi yumuşak geçer;
azaltılmış harekette bu geçiş de kaldırılır.
Defter fişi kartları kısa anlam/açıklama, seviye ve başlatma
eylemi taşır. Kelime ve konu seçicisinde satır başına iki kart vardır; 760px
ve altında tek sütuna iner, geniş ekranda üç sütuna çıkmaz. Sayfalı listede
ikinci iç kaydırma yoktur. Arama 300ms bekler;
q/page/size/mode URL'de korunur ve dersten dönüşte sıfırlanmaz. Yeni sonuç
beklerken eski satırın başlatılması engellenir. Tek sayfada gereksiz gezinme yoktur.

Aktif derste büyük seçici başlığı tekrar edilmez: kayıt adı h1, kısa kimlik ve
Tanı/5 dizme/5 yazma ilerlemesi ortak başlıktadır. Mobilde defter menüsü açılabilir
kontrolde korunur. Yapılandırılmış öğretim metni, kullanım biçimleri ve örnekler
farklı hiyerarşidedir; örnekler genişte iki, darda tek sütundur.
Seslendirme kontrolleri cümle/alıntı metninin içine yerleşmez; ayrı satırda
ortalanmış iki simge düğmesiyle gösterilir. Normal oynatma hoparlör, yavaş oynatma
yarısı kesikli çember içindeki oynatma üçgenini kullanır; simge sabittir ve
yüklenme animasyonu yapmaz. Kaplumbağa ve kalıcı metin etiketi yoktur.
Liste, kayıt okuyucusu ve çalışma aynı simgeleri paylaşır. Dinle/Yavaş dinle
açıklaması hover ve klavye odağında görünür; erişilebilir düğme adı metni de içerir.
Örnek satırındaki kontrol grupları alt kenarda hizalanır; çalışma varyantı
tanıma, örnekler ve sonuç/cevabı göster yüzeylerinde ortaktır.
Geri bildirim
özet + gerekli hata parçaları/düzeltmeler + doğal karşılık biçimindedir. Yazmada
Cümlen, dizme yanlışında Senin sıralaman kullanılır. Kabul edilen yazım hatası
ayrı kısa başarı başlığı ve düzeltilmiş metin taşır. Hedef metinlerde lang vardır.

İpucu/kontrol/yeni soru beklemesi ilgili eylemde görünür. Baştan başla sakin alt
eylemdir; mevcut onayı korunur. Kelime ekleme giriş animasyonu, bankadaki sabit
yerler ve sonuç animasyonu korunur; uzun cümlede art arda giriş gecikmesi sınırlıdır.
Klavye ile parça çıkarılınca odak komşu seçili parçaya veya kaynak parçaya döner.
Sonuç, açık devam ve azaltılmış hareket kuralları sürer. Tamamlanma özeti doğru,
yanlış, yazma yanıtı, ipucu ve gösterilen cevapları ayırır; tekrar tarihi locale'e
göre biçimlenir, mezun kayda tekrar ediliyor denmez.

ReadingSelect ortak yuvarlatılmış, klavye erişimli özel menüdür.
StudioInputChoice YZ hazırlasın/Kendi metnim girişini Shadowing ve
Telaffuz için paylaşır. Yazı atölyesi, Sohbet ve Konuşma başlığın hemen
altında hazırlık formunu gösterir. Yazı atölyesinin yeni editörü boş açılır.

ReadingNotebookSources Serbest çalışma/Defterimden yollarını, bağımsız kelime/
konu anahtarlarını ve auto/manual seçimi paylaşır. Varsayılan kaynak free;
grupların başlangıç seçimi auto'dur. Kullanıcı tercihi modlar arasında korunur.
Okuma metni doğal paragraflar, sınırlı okuma genişliği ve seçilebilir metinle
gösterilir. Masaüstünde Açıkla seçime 20px mesafe bırakır; mobilde alt eylem
kullanılır. Belirsiz seçim boş kayıt kartı yerine yeniden seçim önerir.
Kendi metni için isteğe bağlı Başlık ve yazılabilir/yapıştırılabilir metin
alanı vardır. Metin üretimindeki seviye, okuma kartının sağ üstündedir. Okuma
kaynak kartlarında otomatik kelime ve konu üst sınırları kısa etiketlerdir.
Okuma hazırlığında metin kaynağı, kelime çalışmasıyla aynı kâğıda bağlı
sekme görünümünü kullanır. Dar ekranda sekme başlıkları kırılabilir.
Başlık ve metin alanı aynı kâğıt yüzeyini, iç etiketi ve odak geçişini
kullanır. Başlık alanında tek çizgi, metin alanında tekrarlanan çizgiler vardır.
Okuma ve Dinleme'de Konu etiketi kutunun üstündedir. Konu kutusunun kenarlığı
odakta metin alanıyla aynı yeşil tonu alır.
Okumaya başla, metin, soru ve geçmiş kaydı aşamalarını hazırlık kartında gösterir.
Bu karttaki Geri, formdaki metni ve seçimleri koruyarak hazırlığa döner.
Okuma kartı geçmiş kaydı onaylandığında açılır. Sorular başlangıçta kapalıdır.
22 Kasım: Paragraf aralığı 1em'dir; kaynak ayırıcıları textContent içinde korunurken
ek boş satır kutuları oluşturmaz. Açıkla türü kendisi belirler. Kısa durum
metninden sonra başlık, anlam, kullanım ve kaynak örneği tek kartta görünür.
Topla altta sabittir ve geçici kayıt kuyruğuna ekler. Ayrı
sayaçlı Kayıtları incele eylemi kelimeleri ve konuları gruplar. Satırda başlık,
kısa anlam ve çıkarma yer alır. Ayırıcı yalnız aynı gruptaki satırların
arasında görünür. Deftere kaydet altta sabittir.
Sorular, her zaman açık olan okuma metninin altındaki tek ayrı kartta açılıp
gizlenebilir. Bu kart Dinleme ile aynı yükseklik ve saydamlık geçişini kullanır.
Açma düğmesiyle soru başlığı arasında boşluk vardır.
Her soru ayrı kontrol edilir. Yanlış seçim sıcak
renk, doğru seçenek adaçayı ile işaretlenir. Açıklama ve alıntı sorunun altında
görünür. Belge ve büyüteç simgeli Metinde göster geçişi vurgular ve Soruya dön eylemi aynı sonucu açar.
Dört soru kontrol edilince sonuç sayısı ve sıralı tik/çarpılar görünür.

Okuma geçmişi, Okuma başlığının yanındaki bağlantıdan açılır. Kâğıt yüzeyde
yerel tarihe göre gruplama, başlık araması, yeni/eski sıralaması ve gerektiğinde
sayfalama kullanır. Boş durumda arama gizlenir. Geri okuma hazırlığına döner.
Arama soluk alt çizgiyi kullanır ve sıralama açılır menüsüyle aynı satırı paylaşır.
Tarih masaüstünde grubun solunda, dar ekranda üstünde görünür.
İnce ayırıcı yalnız tarih gruplarının arasına yerleşir.
Satırda başlığın altında önce kelime sayısı ve varsa ardından seviye etiketi görünür.
Okuma satırına tıklamak metni açar. Satır, üzerine gelindiğinde ve klavye
odağında hafif adaçayı zemini alır. Satırın sağında Sil düğmesi yer alır.
Geri, yeni okumadan hazırlığa, geçmişten açılan okumadan aynı arama, sıralama ve sayfaya
döner. Hazır okuma otomatik kaydedilir. Kayıt beklerken veya deftere alınmamış
öğeler varken çıkış uyarısı vardır.

Kendi metni yüzeyi çizgilidir. Çok satırlı metin alanlarında elle boyutlandırma
kapalıdır ve taşan metin kutunun içinde kaydırılır. Form alanları ve Yazı atölyesi
taslağı yazarken yüksekliğini korur. Hazırlık ekranlarında scroll anchoring
devre dışıdır; seçenek açılması odağı yukarı sıçratmaz.
Shadowing ve telaffuz sis mavisi kart paletini, hover'da ortak adaçayını kullanır.
Dinleme geçmişi başlığın yanındaki bağlantıdan ayrı bir görünüm olarak açılır.
Okuma geçmişiyle aynı tarih gruplarını, tıklanabilir satırları ve adaçayı
vurgusunu kullanır. Başlık araması ve yeni/eski sıralaması yan yanadır. Satır başlığının altında
kayıtlı sesin süresi oynatıcıdaki dakika:saniye biçimiyle ve ardından varsa
seviye görünür. Sağda onaylı Sil eylemi yer alır.
Yeni kayıtlar üstte görünür. Sekiz kayıttan sonra sayfalama gösterilir.
Yazı atölyesi, Sohbet, Konuşma, Shadowing ve Telaffuz geçmişleri de kendi
başlıklarının yanından açılır ve aynı arama satırı, tarih grupları ve
adaçayı vurgulu satırları kullanır. Geri bağlantısı çalışma hazırlığına döner.
Kayıt satıra tıklanarak açılır. Yazı,
Shadowing ve Telaffuz için kelime sayısı, Sohbet için mesaj sayısı, Konuşma
için varsa tahmini aktif konuşma süresi başlığın altında yer alır. Yazı,
Shadowing ve Telaffuz satırlarında metin önizlemesi yoktur. Kayıt seçimi
bitirme penceresindedir.

## İstatistik ve ayarlar

İstatistikte aktivite kapsamı açıklaması kart grid'inin dışındadır. Masaüstünde
grafik doğal yüksekliğinde solda, kelime/konu özeti sağdadır. Takvim ve gün
ayrıntısı grafiğin 22px altında başlar; sağ özetin bitmesini beklemez.
Dar ekranda sıra grafik → ilerleme → takvim → gün ayrıntısıdır. 90 günlük
grafik kendi içinde kayar; sayfa yatay taşmaz.

Ayarlar doğrudan Çalışma yardımcın başlığıyla başlar. Üç yetenek sekmesi,
tek açık panel, kayıtlı model ve Kaydet/İptal eylemleri vardır. Veri ve
gizlilik kartı, checkbox, yedek paragrafı, indirme ve restore alanları yoktur.
Etkin yetenek sekmeleri, tıklanabilir kullanılan model kartı ve alternatif
model seçenekleri el imleci kullanır; seçenek bulunmayan statik kart kullanmaz.
Ortak işlem bildirimleri model ayarı tasarımını kullanır. Ekranın üst ortasında
kâğıt kart açılır. Başarıda önce adaçayı yeşili halka, ardından tik çizilir.
Uyarı ve hata kartları kendi renk ve simgesini kullanır. Hareket azaltma
tercihinde simge anında görünür. Deftere ekleme sonucu kelime ve konu sayılarını
aynı kartta ayrı satırlarda verir.
Geçici çalışma uyarısı içeriksiz 24 saatlik onayı sade bir cümleyle açıklar.

## Kontrol

### 29 Ekim — Defter listesi ve çalışma alanı geçişi

`/languages` menüsüz defter rafıdır; kartlar içerik genişliğine göre sütunlara
yerleşir. 30 Ekim: min 240px ile geniş masaüstünde beşli raf kullanılır;
daraldıkça dört/üç/iki/bir sütuna iner; raf aralığı 24px'dir. Kapak ve tek alt
sayfa iki katman oluşturur. Sağ/alt kenarda tek beyaz basamak ve ince sınır
vardır. Açık sağ sayfada basamaklar çözülür; yalnız yumuşak gölge kalır.
`/` son geçerli defterin Bugün sayfasını en üstten açar; kayıtlı/geçerli defter
yoksa listeye yönlenir. `/?create=1` liste/oluşturma bağlantısı olarak korunur.
Doğrudan `/languages` her zaman listedir. İkonlu `Defterlerim` düğmesi defter içindeki
sol bölümün en üstündedir; logo da listeye döner. Bugün bağlantısı daima
`/languages/{slug}/today` kullanır. Global Ayarlar bütün ekranlarda yalnız sağ
üsttedir; soldan sağa arayüz dili → Ayarlar sırası kullanılır. Sol menüde Ayarlar yoktur.

30 Ekim: Defterlerim, arayüz dili, Ayarlar ve Ayarlar geri düğmesi ortak
yuvarlatılmış kâğıt/adaçayı kontrolünü, ikon yuvasını ve görünür odağı kullanır.
Dar ekranda Ayarlar yalnız dişli ikonuyla görünür; erişilebilir adı korunur.

Defterlerim, arayüz dili ve Ayarlar kontrollerindeki ikonlar ayrı renkli
zemin/kutu kullanmaz; metnin rengini miras alır. Normal, hover ve açık/seçili
durumda kontrol tek zemin ve tek metin/ikon rengiyle görünür. İkon yuvasının
ölçüsü, düğme hizaları ve görünür klavye odağı korunur.
Bu üç kontrol ortak nav-control-label metin yuvasını kullanır: satır yüksekliği
1 ve -0.1em optik dikey düzeltme vardır. Sistem yazısının karakter alanı
simge merkezine dengelenir; düğme yüksekliği, simge yuvası ve yatay aralıklar
değişmez. Mobilde yalnız Ayarlar etiketi gizlenmeye devam eder.
Ayarlar içeriği ek 1080px sınırı olmadan ana sayfanın kullanılabilir genişliğine
yayılır. `Geri` düğmesi Ayarlar bağlantısında saklanan kaynak sayfaya history
POP ile döner; defter içinden veya listeden geliş ayrımı ve konum korunur.
Yenileme kaynak bilgisini korur; doğrudan Ayarlar URL'sinde kaynak yoksa
güvenli dönüş `/languages` olur. Aynı Ayarlar bağlantısına tekrar basmak
geçmişe yeni Ayarlar kaydı eklemez.

30 Ekim: Kart seçimiyle diğer içerik solar, kapak merkeze taşınır ve sol
sırtından açılır. İç sayfa sadedir; çalışma ekranının küçük kopyası yoktur.
Hareket eden kart, solan kaynak ekran kopyasında aynı slug ile gizlenir;
grid'deki yeri korunur, eski yerinde silüeti kalmaz. Kayıtlı ekran ve canlı
kart değiştirilmez; geçmiş geçişinde her seferinde yeni dekoratif kopya hazırlanır.
Kapak açılırken defter yumuşak ışık ve saydamlıkla kaybolur; gerçek boyutundaki
çalışma alanı, üst navbar ve footer arka planda birlikte belirir. Geçişte yalnız
orta içerik değil bütün `.notebook-app` saydamlığı yönetilir. Kaynak kopya da
tam ekranı içerir; navbar merkezdeki defterden önce görünmez.
Ekrana doğru büyütme/küçültme yoktur.
Dönüşte mevcut ekran solarken ortada açık defter belirir, kapanıp kartına döner. Kapak renkleri
ve kart bilgileri korunur. Animasyon yalnız kabul edilmiş liste↔defter
gezinmesinde çalışır; doğrudan URL/yenileme ve defter içi sekmelerde tekrarlanmaz.
Azaltılmış harekette gezinme anlıktır. Liste araması oturum belleğinde korunur.
Bağlantı/kartla yeni sayfaya girişte scroll sıfırdır; tarayıcı POP hareketinde
ilgili history key+URL'nin konumu geri yüklenir. Defterlerim düğmesi listeyi
en üstten açar; bu kural tarayıcının Geri düğmesinden farklıdır. Query ile
form/filtre açılışları mevcut konumu korur. Dönüş odağı karta verilir ve odağın
scroll'u değiştirmesi engellenir. Görsel kopyalar erişilebilirlik ağacından
gizlenir; animasyonun iptal/resize/yeniden gezinme temizliği etkileşimi geri açar.
`useNotebookNavigation` ve `notebookTransition.ts` bu geçişi yönetir.

25 Kasım istisnası: vocabulary/topics seçicisinden word/topic/lesson hedefi
açılması yeni çalışma yüzeyidir; query değişse de scroll sıfır ve odak main'dir.
POP/Forward ve yenilemeyle ders girişi de üsttendir. Seçici, history key+URL ile
kaynak konumunu saklar. Dersin Geri/sonuçtan dön eylemleri bu anahtarla listeyi,
yüksekliği hazır olunca eski konumuna getirir; tarayıcı Back de aynı liste girişini
geri yükler. Arama/filtre değişikliklerinin mevcut scroll davranışı korunur.
`NotebookNavigationBoundary.getSnapshotBeforeUpdate` kaynak DOM değişmeden
ekranı history entry key ile saklar; POP sonrasında DOM'dan kaynak tahmini yapılmaz.
Kaynak ekran ve kapak kopyaları sınırlı bellek önbelleğinde tutulur. Geçiş katmanı
aynı `.notebook-app` stil bağlamını taşır; başlıkların fontu ara karede değişmez.
Scroll yönetimi `scrollHistory.ts` içindedir: native restoration `manual`,
son 200 geçmiş kaydı sessionStorage/bellekte tutulur. Kaynak konum DOM değişmeden
kaydedilir; POP konumu içerik/yükseklik hazır olunca, animasyondan önce uygulanır.
Eksik yükseklik için bekleme 5 sn ile sınırlıdır; kullanıcı kaydırmaya başlarsa
geç restore uygulanmaz. Son defter URL ile girişte/POP'ta da güncellenir.
Kaydırma girdisi yalnız gecikmiş scroll geri yüklemesini keser; kabul edilmiş
liste↔defter POP hareketindeki açma/kapatma animasyonunu devre dışı bırakmaz.
Yavaş geçiş tercihi korunur: açılış yaklaşık 1.70 sn, kapanış 1.75 sn.
Hareket yavaş başlayıp hızlanır ve yavaşlayarak durur. Defterin oranları korunur;
iki kanadı açıkken dar ekrana sığacak merkez ölçüsü kullanılır.

UI metni değişirse altı locale birlikte güncellenir. Masaüstü ve dar ekran,
Tab/Escape, görünür odak, azaltılmış hareket ve taşma kontrol edilir.
`frontend/e2e/reliability.spec.ts` 7/30/90 gün yerleşimini ve ilgili kullanıcı
akışlarını kapsar. Gerçek dokunmatik cihaz kabulü ayrıca yapılır.

## 24 Ekim — Defterler revizyonu

Defterlerim açıklaması “Kendine ait bir çalışma alanı.”; oluşturma açıklaması
“Hangi dili öğreniyorsun?” olarak kısaltıldı. Düzenleme rafında ek Defter düzeni
başlığı ve sürükleme açıklaması yoktur; tutamaçların erişilebilir adları korunur.
Yardımcı bilgi alanı en az iki satır yer ayırır. Sol açık defter alanı mevcut
defterlerin tam kimlik gruplarını görünmez/aria-hidden ölçüm katmanında paylaşarak
uzun adlarda da menü konumunu korur; metin kırpılmaz. Görünen kapak, hedef dil,
ana dil ve varsa yardımcı diller bu ortak alanın içinde grup olarak dikey ortalanır.
Yardımcı yokken görünür bir boş alt satır eklenmez; boşluk üst ve alta dağılır.
Normal kapakların sayaçları
eşit yükseklikteki içerik alanının altından hizalanır.

Oluşturmada hedef → ana → yardımcı dil sırasıyla etkinleşir. Üst seçim değişince
ona bağlı seçimler temizlenir. Yeni dilde Kod ve Ad yıldızlı/zorunlu; Yerel adı
isteğe bağlıdır. Yardımcı dil eklememek geçerli bir oluşturma yoludur.

Defter silmede yerelleştirilmiş hedef/ana/yardımcı kombinasyonu gösterilir.
Üst ortada 8 saniyelik Geri al bildirimi vardır. Birden fazla işlem ayrı karttır.
Bildirim sayfa yenilense de sunucudan kalan süresiyle geri gelir. Dar ekranda
kenarlara 16px bırakır. Ortak ikili onay ve bu bildirimler mevcut kâğıt/adaçayı
temasını, sakin tehlike rengini ve görünür klavye odağını kullanır. Dinleme silme
ve geçici çalışmadan ayrılma da ortak ikili onay yüzeyine bağlandı. Üç seçenekli
kararlar gerçek seçeneklerini korur; tüm ekranların ürün analizi tamamlanmış değildir.

## 16–17 Kasım — Erişilebilirlik düzeltmeleri

Sözcük türü ve kelime/konu seviyesi ortak `SearchableSelect` kullanır.
Adlandırılmış yazılabilir combobox, yazılan metne göre mevcut seçenekleri
filtreler; yeni tür/seviye oluşturmaz. Arama arayüz dilindeki etiketlerde,
harf boyutu ve aksan farklarını normalleştirerek çalışır. Ok tuşları ve
Enter seçim yapar; Escape önce listeyi kapatıp kayıtlı seçimi korur.
Tab/dış odak geçişinde seçilmemiş arama metni bırakılmaz. Alanı boşaltmak
veya boş seçeneği seçmek değeri temizler.
Seçim yokken yazı alanı tamamen boştur; çizgi/placeholder gösterilmez. Açılır
listedeki boş değer yerelleştirilmiş “Seçilmedi” satırıyla gösterilir;
bu satır seçili değeri kaldırmak için de kullanılır. Eşleşme yoksa mevcut yerelleştirilmiş
sonuç-yok metni görünür. Liste form gövdesine sığacak yönde açılır; klavye
ile gezinirken yalnız liste içi kayar, arka sayfa kaydırılmaz.
HTML `lang` değeri ilk açılışta ve dil değişiminde arayüz diliyle eşleşir.
Bugün boş-durum metni kâğıt üzerinde mevcut ikincil metin rengi #66716B
kullanır. Kırık beyaz–adaçayı kimliği ve defter geçişleri korunur.

## 17 Kasım — Dönüş kontrolleri ve form odağı

### Defterlerim rafı, yönetim ve oluşturma revizyonu

Raf, yönetim ve oluşturma stilleri `frontend/src/notebook-library.css`
içindedir. Kırık beyaz/adaçayı/kum/sis mavisi, serif kapak başlıkları, renkli
sırt ve tek kâğıt basamağı korunur. Geniş ekranda min 240px ile beşli raf
ve 24px aralık sürer. Kapakta kod küçük, ince çerçeveli, hafif zeminli bir
dikdörtgen etikettir. Dil, varsa farklı yerel adı, ana/yardımcı dil bilgileri
sarılarak gösterilir. Yerel ad, yardımcı diller ve tekrar satırı boş olduğunda
da görünmez yerleri korunur; eksik bilgi diğer alanları yukarı taşımaz.
Tekrar alanında iki satırlık yer ayrılır, boş metin/işaret eklenmez. Sayaçlar ortak
alt hizadadır: yerelleştirilmiş kelime/konu sayıları tek satırda, yalnız
pozitif kelime tekrar sayısı ayrı satırdadır. İki içerik sayısı sıfırsa
Henüz kayıt yok gösterilir; yükleme ve hata gerçek sıfırla karıştırılmaz.
Son açılan etiketi yalnız kayıtlı/geçerli son defterde vardır; ilk defter
kendiliğinden son açılan sayılmaz. Kapaklar gerçek bağlantıdır; normal
tıklamada mevcut animasyon, değiştirici/yeni sekmede doğal bağlantı davranışı
korunur. Dönüş odağı `.desk-cover-open` bağlantısına verilir. Kapak stilleri
animasyonun dekoratif kopyasında da aynı kalmalıdır.

Üst eylemler Defterleri yönet / Yeni defter'dir. Bu bölümdeki Yeni defter ve
Tamam açık adaçayı #E3EBDF zemin, koyu #3F5B48 yazı ve ince iç sınır kullanır;
hover zemini #D7E3D1'dir. Koyu yeşil dolgu kullanılmaz; diğer sayfa/form
eylemlerinin stili bu değişiklikten etkilenmez. Yönetimde yalnız Tamam
gösterilir; Yeni defter bu modda yoktur. Büyük dış panel yerine aynı paletin kompakt kapakları kullanılır.
Sürükleme ve klavye desteğine ek önce/sonra düğmeleri vardır; kaydetme boyunca
çakışan işlemler kapalıdır. Kaydetme sonucu canlı bölgeden duyurulur; hatada
amaçlanan sıralama tekrar denenebilir. Silme kimliği ve sekiz saniyelik Geri al
mevcut sözleşmeyi korur. Arama harf/aksan/ı–i farklarını normalleştirir; arama
yokken toplam defter sayısı, aramada görünen/toplam sayısı gösterilir.

Sürüklemede imleç/kart kesişimi gerçek hedefi belirler; son satırdaki boş hücre
üst satırdaki bir karta yakınlık hedefi sayılmaz. Boş hücrede aynı satırın en
yakın kartı hedef alınır; satırın sonuna bırakma sona taşıma olarak çalışır.
Zaten son kart boş son hücreye taşınırsa diğer kartlar yerinde kalır ve sıra
değişmez. Aktif kart boş alanda da imleci izlemeye devam eder.
Klavye sıralaması mevcut koordinat hesabını korur. Yer değiştirme 750ms
yumuşak geçiş kullanır; kütüphanenin ölçüm sırasında verdiği 0ms geçişler
ezilmez. Azaltılmış harekette geçiş kapanır. Kayıt boyunca tek bir yerel sıra
gösterilir; ara sunucu yanıtları kartları tekrar tekrar oynatmaz. Durum satırının
yeri baştan ayrılır; kayıt bildirimi grid'i veya sayfa scroll'unu kaydırmaz.

Ortadaki CreateNotebookDialog: öğrenilen dil → ana dil → isteğe bağlı yardımcı
diller → kapak rengi. Mevcut katalog seçimleri önceki alanlarda kullanılan
dilleri dışlar; özel kodla girilen aynı dil de gönderimden önce engellenir.
Yeni dil alt formu kod/ad zorunluluğu ve isteğe bağlı kendi dilindeki adı
gösterir; Dil seçimine dön ile yardımcı satırını kaldırma ayrı eylemlerdir.
Özel alanların örnekleri ve hata metinleri altı locale'de bulunur. Kapak ve dil
seçimlerinin sonradan sabit olduğu bilgiyle İptal/Oluştur eylemleri sabit alt
bölümdedir; yalnız gövde kayar. Gönderim öncesinde düğme açıktır; ilk eksik
alan görünür hata ve odak alır. Kirli taslakta kapat/dış tıklama/Escape/SPA
gezinme ortak onay kullanır, beforeunload tarayıcı uyarısıdır. İptal taslağı
korur; onaylı çıkış bir kez onaylanır. Gönderimde kapanış ve alan değişimi
kilitlenir; hata verileri korur; başarılı oluşturma taslak uyarısına takılmaz.
Dil listesindeki Escape önce yalnız listeyi kapatır. Dar ekranda alt eylemler
görünür kalır ve giriş alanları 16px'dir.

Kelime ve konu çalışma ekranlarının `StudyModeChoice` kontrolü birleşik
seçicidir: kompakt adaçayı zemin üzerinde Tekrar et/Öğren, ince tekrar/kitap
ikonları, sistem sans yazı ve en az 44px düğme yüksekliği kullanılır.
Seçili bölüm kâğıt rengi ve hafif gölgeyle ayrılır. Kontrol içerik genişliğinde
kalır; eski iki büyük başlık kartı ve mobilde dikey kart düzeni kullanılmaz.
İki düğmenin `aria-pressed`, disabled ve görünür klavye odağı korunur;
mode query ve ders akışları korunur.

Kelime ve konu seçicileri ile çalışma geçmişleri ortak arama satırını kullanır.
Arama, filtre veya sıralama bulunan satırlarda grupla arasındaki 24px boşluğa
kadar genişler. Grup geniş ekranda sağ kenara, dar ekranda aramanın altına
yerleşir. Kontrol bulunmadığında arama satırın tamamını doldurur. Açılır
kontroller klavye erişimli `ReadingSelect` menüsünü kullanır. Kelime seçicisinde
lineer yükleme çizgisi ve günlük geçmiş yan paneli kullanılır. Bugün öğrenilenler
ve Bugün tekrar edilenler, liste boşken sağ üstte içerik yüksekliğinde açılır.
Mesaj ortalanır ve çalışma türünün adaçayı simgesiyle gösterilir. Kayıt bulunan
günler kaydırılabilen tam yükseklikte yan paneli kullanır.
Panel perdesi, sayfanın hizasını sabit tutan kaydırma çubuğu payını da kaplar.
Kelime ekle her iki sekmenin başlık eylemleri arasında bulunur.

Kelime formunda hedef dilde tanım, dil anlamlarından sonra Temel bilgiler
bölümünün sonunda yer alır. Kelime ilişkileri eş/zıt anlamları ve kelime
kökü ile bağlarını içerir. Öneri al düğmesi yükleme göstergesi görünürken
kendi ölçüsünü korur. Kirli kelime ekleme formunun onayı Kelime kaydedilmedi
başlığıyla Kaydetmeden çık ve Düzenlemeye devam et eylemlerini sunar.

Çalışma alanlarının üst sayfa dönüşleri, etiket sayfalarının Kelimeler/Konular
dönüşleri ve Ayarlar Geri kontrolü ortak `BackControl` kullanır. İnce SVG ok,
14px ikincil metin, en az 40px yükseklik, çerçevesiz/saydam normal durum ve
hover'da hafif adaçayı zemin kullanılır. Klavye odağı görünürdür; grid içinde
kontrol metin genişliğinde kalır. Hedef URL'ler ve Ayarlar'ın kaynak/geçmiş
davranışı değişmez. Defterlerim global kontrolü mevcut görünümünü korur.
Çalışma girişleri, geçmiş listeleri ve açılan çalışma kayıtları
`StudyBackControl` ile yerelleştirilmiş Geri metnini gösterir. Ortak çalışma
genişliğinin sol üst başlangıcı, açılan kayıt ve hazırlık ekranındaki durum
notlarından önce kullanılır. Geçmişten ilgili çalışmaya, oradan Çalışma
merkezine dönülür.
Bugün kart penceresinin Geri eylemi aynı ok ikonunu, açık kâğıt üzerinde
koyu adaçayı metin ve hafif hover zeminiyle kullanır.

EntryDialog ve Modal açılış/kapanış odak geçişleri `preventScroll` kullanır.
Bugün → Kelime/Konu ekle yeni sayfayı en üstte açar; boş alana tıklama,
Escape veya İptal ile kapanış arka sayfayı kaydırmaz. Zaten kaydırılmış
listede form açılıp kapanırsa mevcut sayfa konumu korunur. Odak açan elemana
dönmeye devam eder; formun kendi gövde kaydırması ayrı tutulur.

## 16 Kasım — Bugün başlangıç eylemleri

Kelime/Konu ekleme eylemleri Bugün gündeminin önündedir. Yüklenmesi başarıyla
tamamlanmış sıfır kayıtlı gündem kartları daha kısa iç boşluk ve çerçevesiz
boş-durum metni kullanır. Yüklenme/hata ve dolu kartların yerleşimi korunur.
Kâğıt #FFFEFA, zemin #F5F4EF, ana metin #29332F, ikincil #66716B, vurgu
#476653 ve sınır #DEDFD7 kullanımı; sistem sans/Georgia rolleri değişmez.
Yeni süsleme eklemek yerine eylem sırası ve boş durum yoğunluğu düzenlenir.

## 16 Kasım — Yazma görev sonucu

Görevli yazmada serbest model özeti yerine maddelerden hesaplanan durum
başlığı gösterilir. Her madde; durumu, açıklaması ve varsa öğrenci metninden
alıntısıyla kâğıt yüzeyinde ayrılır. Kâğıt/adaçayı ve mevcut başlık rolleri
korunur; mobilde uzun madde/kanıt metni sarılır. Eski geri bildirimlerde
requirements/task_status yoksa eski özet görünümü desteklenir.

## 16 Kasım — İlk Defterlerim dönüşünde yükleme parlaması

App içindeki kalıcı Suspense sınırı NotebookShell'in dışındadır. Böylece
başlangıçta son deftere doğrudan girildikten sonraki ilk Defterlerim
gezintisinde lazy LanguagesPage modülü beklenirken görünür defter yüzeyi
korunur. Shell'in liste/defter için farklı DOM ağacına geçmesi yükleme
sınırını yeniden oluşturarak çıplak Yükleniyor paragrafı göstermemelidir.
Modül hazır olduktan sonra mevcut kapanış animasyonu çalışır. Ağ yavaşlığını
sabit süre veya opacity ile gizlemek için ayrı bekleme eklenmez; ilk doğrudan
sayfa yüklemesinin normal yüklenme durumu korunur. Azaltılmış harekette de
modül beklenirken kaynak ekran kalır, ardından liste anlık açılır.


17 Kasım: Yazı görevinde Beklenenler listesi açıklamanın altında açık görünür.
Önceki sürüm ve olası yeni bilgi uyarıları mevcut studio-note görünümünü kullanır;
renk kimliği, kapak ve geçiş animasyonları değiştirilmez.

## 17 Kasım — Bugün masası ve kart desteleri

Bugün eylemleri gündemden önce, daha kompakt iki kâğıt kısayoldur. Sayfa
stilleri `today.css` içindedir. Mobilde yalnız Bugün shell'i defter kimliğini
Defterlerim yanında sıkıştırır; yardımcı dil ayrıntıları gizlenir, yatay
sayfa menüsü korunur. Diğer sayfaların defter kimliği düzeni değişmez.

Tekrar et/Öğren bölüm başlıkları 25–30px serif ve sağına uzanan tek ince
çizgiyle ayrılır. Tekrar çizgisi soluk adaçayı, öğrenme çizgisi sıcak taş
tonudur. Son yedi gün aynı başlık ailesini daha sakin 24px ölçekte kullanır;
ayrıca üst sınır çizgisi eklenmez. Kelimeler/Konular alt başlıkları 14–15px,
500 ağırlıkta sistem sans yazıdır. Sayaç başlığın yanında 28px yüksekliğinde,
7px köşeli açık renk kutudadır; tekrarda adaçayı, öğrenmede kum tonu ve 12px
metin kullanılır. Başlıklar ve kartların başlangıç çizgisi ortaktır. Bölümler arası
36px, ana/alt başlık arası 12px, alt başlık/deste arası 8px boşluk vardır.
Dar ekranda Çalışma günlüğü bağlantısı başlığın altına iner; bölüm çizgisi
ve başlık taşmaz. h2/h3 ve sayaç erişilebilir etiketleri korunur.

Tekrar et/Öğren içinde kelime/konu başlıkları, sayaç ve sessiz Tümünü gör
kontrolü vardır. Büyük dış panel kaldırılmıştır. Ön kart çalışmayı başlatır;
Tümünü gör ayrı dialog açar. Sıfır kayıtta kısa boş durum, bir kayıtta tek kart,
iki kayıtta iki katman, daha fazlasında en fazla üç görünür katman kullanılır.
Katman açıları sabittir. Kelime ve anlam ortalanır; seviye sağ üst köşededir.
Anlam başlangıçta görünürdür; eksik anlam aynı alanı korur. Konular uzun
açıklamaları için soldan hizalanır. Alt satırda tekrar bilgisi ve sade renkli
çalışma bağlantısı bulunur. Kartın gövdesi aynı bağlantının genişletilmiş
tıklama alanıdır; tarih düğmesi ayrı ve üst katmandadır, ders başlatmaz.
Hover hafif sınır/yükselme, klavye odağı görünür adaçayıdır. Sol menünün
hover'ı aktif sayfadan daha hafiftir.

Kart dialog'u kırık beyaz bir masa yüzeyidir; kayıt sayısı ile Öğren/Tekrar
bağlamı başlıkta korunur. Kayıt sayısından bağımsız en fazla 1080px genişlik
ve 820px yükseklik kullanılır; ekran sınırlarına uyarlanır. Az kayıtta pencere
daralmaz/kısalmaz ve kartlar boş sütunları doldurmak için genişlemez. Izgara
masaüstünde üç, tablette iki, mobilde bir sütundur. Konu açıklaması üç satırdır; yükseklik ekranı
doldurmak için 112px'e zorlanmaz. Gövde kayar, başlık ve geri kontrolü görünür
kalır. Beyaz metinli gri tam ekran görünüm kaldırılmıştır. API sınırına uygun
20 kayıtlık sabit sayfa kullanılır; 13 kayıt aynı kaydırılabilir destededir.

Açık kelime destesinde kartlar daha kompakttır: 14px dikey iç boşluk,
22px başlık ve 16px ızgara aralığı kullanılır. Kart yüksekliği kaydırılan
gövdenin kullanılabilir yüksekliğinden üç sıra için hesaplanır; 160–176px
aralığı hedeflenir; uzun metin için satırın içerik minimumu korunur. Sayfalama varsa onun alanı da hesapta ayrılır. Kısa
ekranlarda okunabilir minimum korunur ve gövde kayar. Ana sayfadaki önizleme
ve uzun açıklamalı konu kartları kendi içerik ölçülerini korur.

Bugün önizlemeleri, açık desteler ve çalışma seçicilerindeki tekrar kartları
planlanan tarihi göstermez. Kartta doğrudan Tekrar et eylemi yer alır.

Geçiş 280ms açılış ve 230ms kapanışla tek sıradadır: önce fon, sonra 6px
hareketli kâğıt yüzeyi, yüzey son konumundayken içerik belirir. Kapanışta
yüzey ilk %65'te kaybolur; fon son %35'te çözülür. Yazı ve kart kopyası
taşınmaz, metin ölçeklenmez. Erken kapanış o anki opacity/transform'dan
başlar. Reduced-motion'da açılış anlık, kapanış doğrudandır. Başlangıç odağı
pencere yerine başlıktadır; büyük dış odak çerçevesi oluşmaz. Tab ile kontrol
odağı ve görünür adaçayı göstergeleri korunur.
Son yedi gün özeti daha kompakttır; boş haftada açıklama, gün şeridinde bugünün
işareti vardır. Mikrofon/sağlayıcı veya öğrenme takvimi davranışı değişmez.

## 17 Kasım — Çalışma günlüğü

İstatistik menüsü altı dilde Çalışma günlüğü olarak adlandırılır. `/stats`
rotası korunur. Sayfa başlığı Çalışma günlüğün'dür; ayrı büyük harfli üst
etiket yoktur. Takvim ve Günün sayfası merkezde, grafik ve defter özeti
alt sıradadır. Mobil sıra takvim, gün ayrıntısı, grafik, defter özetidir.
Başlıklar serif ve sağa uzanan ince adaçayı çizgisiyle, alt etiketler sistem
sans yazıyla ayrılır. Dönem seçici açık adaçayı seçili yüzey ve farklı hover
kullanır; küçük yön okları 40px SVG düğmelerdir. Renkli ikon arkalıkları yoktur.

Kullanıcı tercihi: `0 önceki döneme göre` ve `0 / 7` biçimleri korunur.
Grafik, takvim ve özetler boşken de görünür; grafik alanı kayıt sayısına göre
küçülmez. 90 gün görünümü 90 ayrı günlük düğmedir; haftalık gruplanmaz.
Grafik ve takvim etiketleri öğrenme, tekrar ve diğer çalışmaları kapsar;
diğer çalışmalar ayrı mavi-gri seriyle gösterilir. Seçili gün ile hover ayrıdır.

Defterinde birikenler, yalnız son duruma dayalı yüzde yerine kelime/konu
sayıları ve dört durumun adet/dağılımını gösterir. Bu bölümün Defterinin tamamı
kapsamı açıktır; dönem filtresi bu özeti değiştirmez. Kelime ve konu bağlantıları
eşittir. Seri ikincildir, bugünü tamamlama baskısı içeren metin kullanılmaz.
Günün sayfasında kelime/konu öğrenme ve tekrar kayıtları ayrılır; iki tür de
salt okunur ayrıntı açar. Başka bir çalışma veya ders başlatılmaz. Boş gün
tek açıklama kullanır; içerik yokluğunu çizgiyle dolduran alanlar kaldırılmıştır.
Yükleme ve hata boş çalışma günü olarak sunulmaz; konu özeti ayrı yeniden deneme sunar.

Grafik/gün okları/Bugün seçimleri ortak gün seçimini kullanır ve takvimin ayını
eşler. Seçim sayfayı kaydırmaz. Grafik ve günü değiştirmek sağlayıcı isteği
oluşturmaz. Azaltılmış harekette geçişler kapalıdır; klavye odağı korunur.
Takvim altı haftalık sabit alan ayırır; dört/beş/altı haftalı aylar arasında
geçiş alttaki grafiğin konumunu değiştirmez. Gün seçimi ile hover ve klavye
odağı ayrı işaretlere sahiptir.

## 18 Kasım — Günlük grafik ve geçmiş ayrıntıları

Dönem seçici masaüstünde tarih aralığının sağındadır. 90 gün dahil grafik
alanına bütün günler sığar; 720px zorunlu minimum ve yatay kaydırma kaldırılmıştır.
Günler eşit grid sütunlarıdır. Yalnız pozitif serilerin çubukları birlikte
günün ortasına yerleşir; sıfır değerler boş bir seri yuvası ayırmaz. Boş grafik
ve 7/30/90 günlük ayrıntı korunur. Defter özetindeki iki inceleme bağlantısı
açık adaçayı yüzey, ince sınır, sağ ok ve ayrı hover/klavye odağı kullanır.

Günün sayfasında öğrenme ve tekrar grupları, kelimeleri/anlamlarını, konu
başlıklarını ve salt okunur ayrıntılarını gösterir. Diğer tamamlanan/kaydedilen
çalışmalar ayrı bölümdedir. Sakin bir sayfa yalnız hem günlük toplamlar hem
ayrıntılar boşsa görünür. Eski/silinmiş bağlantılar nedeniyle listelenemeyen
etkinlikler çalışma yapılmamış gibi sunulmaz: grup sayacı korunur ve erişilemeyen
geçmiş kayıt sayısı açıklanır. Legacy entry_uid değerleri sayısal ID tahminiyle
bugünkü kayıtlara bağlanmaz. Veritabanı, kayıt tercihleri ve sağlayıcı akışı değişmez.

18 Kasım: Kullanıcı tercihiyle 90 günlük grafikte seri genişliği 1px ince
çizgidir; tabanda gün başına ortalanmış 1px nokta kullanılır. 7/30 günlük
çubuk görünümü değişmez. İnce çizgi, seçili gün alanının ortasındadır;
90 günlük grid ve yatay taşmasız yerleşim korunur.

18 Kasım: Çalışma günlüğünün üst başlığındaki Çalışma alanına git bağlantısı
kullanıcı isteğiyle kaldırıldı. Defter özetinin Kelimelerini/Konularını incele
butonları tam genişlik yerine metin, 8px ikon aralığı ve iç boşluk kadar
yer kaplar; dar ekranda max-width sınırı ve klavye odağı korunur.

## 18 Kasım — Çalışma dizini

Çalışma merkezi PracticeHubPage + study-directory.css ile dört grubu iki
masaüstü sütununda sunar: Defterinden çalış, Oku ve dinle, Yaz ve konuş,
Ses ve telaffuz. Dar ekranda grup sırası aynı kalır ve tek sütuna iner.
Dokuz alan görünürdür; alan eklenmez/kaldırılmaz. Büyük gradient hero ve
tekrarlanan Çalışmaya gir metinleri kaldırılmıştır. Başlık Çalışma alanın,
açıklama mevcut serbest başlangıç mesajıdır. Grup başlıkları serif ve tek
ince sağ ayırıcı, seçenekler sade kâğıt yüzeyidir.

Her seçenek tek Link'tir: kutusuz 24px çizgi ikonu, başlık/kısa açıklama ve
sağ ok. Masaüstü minimum yükseklik 112px, mobil 104px'tir; uzun açıklamalar
kırpılmaz, gerekirse yükseklik artar. Dokuz ikon aynı 1.5px çizgi ailesinden
gelir. Hover hafif adaçayı zemin/sınır değişimidir; kart yükselmesi veya
kategori renginin değişmesi yoktur. Klavye odağı 2px adaçayıdır; azaltılmış
hareket korunur. Altı dilde studio.directory metinleri yalnız giriş sayfasına
aittir; çalışma içi studio.descriptions metinleri değiştirilmez. Ders,
hazırlık, mikrofon/sağlayıcı ve geri dönüş hedefleri korunur.


## 18 Kasım — Kelime ve konu defterlerinin ortak dizini

Kelimelerim / Konularım aynı liste ve sağ okuyucu ailesidir. Başlıkta tek ana
eylem eklemedir; etiket yönetimi sessiz bağlantı, içe/dışa aktarma ortak Aktarım
açılır kontrolüdür. Aktarım düğmesiyle arama alanı aynı satırdayken aralarında
24px boşluk bulunur. Durum filtreleri çoklu seçimli kalır; sayaçlar, arama,
sıralama, sayfa boyutları ve sonuç aralığı korunur. Etiket sayfasının geri
bağlantısı kaynak listenin URL filtrelerini taşır.

Satırın başlığı gerçek bir aria-pressed düğmesidir. Masaüstünde sağ ayrıntıyı,
dar ekranda okuma panelini açar. Tüm satırın fareyle seçilebilmesi korunur;
hover, seçili kayıt ve klavye odağı ayrı işaretlerdir. Durum rengi soluk kum,
mavi-gri, adaçayı ve nötr tondadır; durum metni/noktası birlikte gösterilir.
Düzenle görünür; geniş görüntüle ve sil, Diğer işlemler içindedir. Çizgi ses
simgeleri ve kayda özel erişilebilir adlar emojilerin yerini alır. Etiketler
renkli soluk yüzey ve koyu metin kullanır; renk tek anlam taşıyıcısı değildir.

Geniş okuyucunun sabit başlığı kayıt adını ve listedeki konumunu taşır. Kelime
önizlemesi ve geniş okuyucu Temel bilgiler, Sınıflandırma, Örnekler, Telaffuz
ve Kelime ilişkileri sırasını kullanır. Hedef dilde tanım, anlamların altındadır.
Sınıflandırmada tür, seviye, etiketler ve öğrenme durumu bulunur. Ana dil anlamı birincildir; yardımcı anlamlar
geniş okuyucuda iki sütun, dar ekranda tek sütundur. Örnek alıntısının ince sol
çizgisi/italik yazısı korunur. Telaffuz ve Kelime ilişkileri formdaki gibi açılan
bölümlerdir. Telaffuz sırası okunuş, normal/yavaş seslendirme ve Nasıl okunur? notudur.
Silme metni Kelimeyi sil / Konuyu sil'dir. Görüntüleme etiket değiştirmez.

Her iki form da etiketleri seçip Kaydet ile kayda bağlar. Etiket adı alanının
içindeki sağ uçta renk düğmesi bulunur. Açıldığında küçük noktalar bu düğmenin
merkezinden arka plansız yarım çembere dağılır ve merkezdeki nokta gizlenir.
Kapanırken noktalar aynı yolu tersine izler ve merkezdeki seçili renk görünür.
Yayın uçları düğmenin merkeziyle aynı hizadadır. Azaltılmış harekette geçiş
anlıktır ve yay dar ekranlarda panelin görünür alanına sığdırılır.
Yeni etiket seçilen renkle hemen oluşturulur. Kayda atanması Kaydet ile tamamlanır.
Kelime/konu katalogları ayrıdır. Etiketlerin tik alanı seçimden önce ayrılır.
Konu formunda Seviye en çok 9rem genişler ve geniş ekranda Etiketler ile
aynı satırda durur. Seviye kutusu ve etiket düğmeleri 44px yüksekliğinde
hizalanır. Dar ekranda Etiketler alt satıra geçer.
Öneriler doğrudan alanlara yazılır. Başarısız istekte hata gösterilir ve
gecikmiş yanıt koruması uygulanır.
Öğrenme listeme ekle yalnız learning durumuna alır; ders açacağı iddia edilmez.
Etiket ekleme/düzenleme de EntryDialog taslak korumasını ve odağını kullanır.

Aktarım menüsünde İçe aktar ve Dışa aktar satırlarının simgesi metnin solunda
aynı boşlukla hizalanır. Aktarım pencereleri ortak serif başlık/kâğıt ailesindedir. Kelime şablonu aktif
defterin dillerini taşır. Başlıklar altı dilde tanınır; farklı sıralı sütunlar
başlık ve dile göre eşleştirilir. Bilinmeyen, çift veya başka dil şemasına ait
sütunlar engellenir. Önizleme sayfalıdır; anlamlar ve dolu ayrıntılar kaydetmeden
okunabilir. Mevcut kayıtlar varsayılan atlanır; aynı terimin birden fazla kaydı
varsa rastgele değiştirme yapılmaz. İşlem sürerken kapanış ve kontroller kilitlenir.


## 18 Kasım — Sabit merkezli açılır bölüm okları

Telaffuz/Kelime ilişkileri, Aktarım ve satır durumu okları font karakteri değil,
ortalanmış sabit SVG alanıdır (NotebookChevron). Açılır bölümde iki çizgi kendi
sabit orta ekseni etrafında scaleY ile 180ms içinde yansır; kapalı aşağı, açık
yukarı bakar. Okun kutusu ve merkezi değişmez; bütün simge döndürülmez. Aktarım
ve durum düğmelerinin oku flex merkezine oturur. Native details/summary ve
mevcut menü davranışı korunur; reduced-motion geçişi anlık yapar.

Doğrulama: Edge'de formun iki bölümü ve sağ okuyucunun açılıp kapanışı boyunca
SVG/çizgi merkez kayması 0px ölçüldü; ara animasyon kareleri ve iki uç yönü
kontrol edildi. Aktarım/durum okları kelime ve konu listelerinde 1440/320px'te
düğmenin dikey merkezindedir (0px fark). Reduced-motion geçişi 0s'dir.
Frontend build/lint ve 349 backend testi geçti; gerçek DB'ye yazılmadı.
Kanıt: output/playwright/chevron-result.txt ve chevron-form-{closed,open}.png.


18 Kasım inceltme: Kullanıcı tercihiyle bütün ortak oklar 16px sabit alanda,
8px çizim genişliği ve 1.3px çizgiyle gösterilir; bölüm oklarının eski 20px
ölçeği kaldırıldı. Tür/Seviye SearchableSelect da NotebookChevron kullanır;
açık durum aria-expanded üzerinden aynı 180ms sabit merkezli yansımayı sürer.
Select oku top:50% ve translateY(-50%) ile ortalanır; simge kutusunun dönüşü yoktur.
Edge'de 1440/320px'te iki select'in açılış/kapanış ara kareleri, form/okuyucu
bölümleri ve Aktarım/durum merkezleri doğrulandı. En büyük çizgi merkezi farkı
0.000016px altındadır; reduced-motion 0s'dir. Build/lint, hedefli select Edge
senaryosu ve 349 backend testi geçti. Kanıt: output/playwright/chevron-refinement-result.txt.


## 23 Kasım — Dinleme yüzeyi

Dinleme hazırlığı Okuma ile forma bitişik sekmeleri ve çizgili başlık/metin
alanlarını paylaşır. Seviye, Tema ve Metin türü, Konu ile Serbest çalışma /
Defterimden arasındaki üç sütunlu ayar ızgarasında yer alır. Dinleme süresi aynı
formda beş hedefle gösterilir. Mobilde açılır menüler tam genişliğe yayılır.
Üretim aşamaları ve Yeniden dene eylemi hazırlık kartında görünür.

Başlık, seviye ve oynatıcı tek karttadır. Kart geniş ve yüksek ekranlarda
kaydırma sırasında sabit kalır. Yüklü ses için tekrar yükle eylemi gösterilmez. Hız
kontrolü ve kayıt hatası oynatıcıdadır. Sorular kapalı başlar, Okuma ile tek
sütunlu şıkları, soru başına Kontrol et eylemini, dönüt kartını ve sıralı
tik/çarpı özetini paylaşır. Başarılı otomatik kayıt için durum yazısı gösterilmez.

Metin ve Sorular oynatıcının altında, bu sırayla ve ayrı kartlarda açılır.
Transkriptte kayıtlı başlık metnin hemen üstünde görünür. Arada ayırıcı çizgi yoktur.
İki kart aynı yükseklik ve saydamlık geçişini kullanır. Düğmeler sayfayı
kaydırmadan kendi bölümünü açar. Hareket azaltma tercihi geçişleri kapatır.
Metinde göster eylemi transkripti açar, doğrulanmış
alıntıyı vurgular ve odağı kaynağa taşır. Soruya dön aynı dönütü odaklar.
Transkript seçimi Okuma ile Açıkla, Topla ve Deftere kaydet akışını paylaşır.
Eski sorularda seçenek dönütü yoksa saklanan genel açıklama gösterilir.


## 23 Kasım — Yazı atölyesi çalışma yüzeyi

Görev masaüstünde dar sol alanda, editör/dönüt geniş sağ alandadır. 980px
altında tek sütun kullanılır; mobil ilk açılışta görev ayrıntısı katlıdır.
Editör 240–520px arasında içerikle büyür ve hedef dilde lang/dir taşır.
Kelime sayacı yerelleştirilir. Kayıt metni kalıcı kayıt izlenimi vermeden
bu oturumda tutulan taslağı anlatır. Geçicilik kısa not ve isteğe bağlı
saklama ayrıntılarıyla açıklanır; mevcut çıkış koruması sürer.

Dönüt kısa özet, ayrı görev durumu, somut dil başarıları ve en fazla üç
kaynak/öneri/açıklama düzenlemesi kullanır. Özgün ve önerilen ifade ayrı
etiketlidir; stil önerisi gerçek hatadan ayrılır. Ayrıntılı görev kontrolü
ikinci planda açılır. Eski dönüt uyarısı ve alternatif metin koruması korunur.
Yeni dönüt başlığı programatik odak alır ve durum aria-live ile bildirilir.
Değerlendirme geçmişi mevcut değerlendirmeyi de içerdiğini açık adıyla anlatır.


## 23 Kasım 2026 — Sohbet görünümü

Kırık beyaz–adaçayı paleti korunarak ChatWorkspace ayrı mesajlaşma yüzeyi oldu.
Küçük başlık, açık YZ kimliği, kullanıcı/asistan balonları, gerçek gönderim
durumları, kısa yazma alanı ve açılır dil notları kullanılır. Sahte çevrimiçi
veya okundu durumu yoktur. İç transkript kaydırması kullanıcının eski mesaj
okumasını kesmez; yeni mesaj düğmesi son mesaja döndürür. Klavye/IME, dir=auto
ve dil işaretleri korunur. Konuşma değerlendirmesi ayrı alandır; kaynak mesaja
dönüş, eski değerlendirme uyarısı ve önceki değerlendirmeler açılır. Kelime
seçimi mobilde de kullanılabilen açıklama ve defter inceleme penceresini açar.
Arşivde mesaj kutusu yerine salt okunur konuşma ve analiz bulunur.


## 23 Kasım 2026 — Konuşma

Büyük dekoratif mikrofon küresi yerine tek konuşma akışı, küçük gerçek ses
göstergesi ve ayrı mikrofon/yanıt sesini kesme/ara verme kontrolleri vardır.
Geçici ve kaydedilmiş döküm aynı mesaj kimliği üzerinden tek balonda görünür.
Bekleyen, başarısız, eksik, kesilmiş ve kullanıcı tarafından düzeltilmiş kayıtlar
anlaşılır metinlerle ayrılır. Kelime açıklaması görüşme duraklatıldığında veya
bittikten sonra açılabilir. Kısa gizlilik açıklaması sesin Google'a gittiğini,
dökümün isteğe bağlı arşivini ve sesin arşivlenmediğini anlatır. Live ve analiz
modeli teknik ayrıntılarda ayrı gösterilir. Genel analiz metin sınırını açıklar;
önceki değerlendirmeler ham veri yerine okunabilir metindir.

## 23 Kasım — Ses çalışma defteri

Shadowing ve Telaffuz kırık beyaz/adaçayı görünümünü korur. Ana yüzeyde metin,
seçili cümle vurgusu, Bütün metin/cümle düğmeleri, önceki/sonraki parça ve
tek örnek oynatıcı vardır. Hız, tekrar ve tekrarlar arası bekleme ayrı
kontrollerdir. Bütün metin ve tek cümle döngüsü aynı kapsam seçimini kullanır.
Metin gizlenebilir; görünürken kelime/kalıp seçimi Reading toplama hattına gider.
Kendi metni, içerikte tekrar eden uzun bir başlığa dönüştürülmez.

Telaffuzda yalnız seçili parçanın denemeleri gösterilir. Mikrofon izni,
kaydetme süresi, durdurma ve kullanılmamış önizleme açık durumlardır. Bu kaydı
kullan/Yeniden kaydet eylemleri ara adımı açıklar. Her oyuncunun erişilebilir
adı vardır; tek ses oynar. Kayıtta oynatma engellenir. İnceleme geldiğinde
odak sonuç başlığına taşınır. Ses gönderimi ve arşiv kapsamı eylem yanında
anlatılır. Arşiv geçici çalışma uyarısı göstermez. Mobil kontroller sarılır;
uzun metin taşmaz, parça seçici sınırlı yükseklikte kayar. Sürekli dekoratif
animasyon yoktur.

## 23 Kasım — Dinleme oynatıcı kontrolleri

Dinleme oynatıcısı tarayıcının yerel kontrol çubuğu yerine AudioPlayer kullanır. Hız, oynatıcının üstündeki yedi küçük düğmeden seçilir: 0,5 / 0,75 / 1 / 1,25 / 1,5 / 1,75 / 2. Seçili hız aria-pressed ve adaçayı dolguyla belirtilir. Özel oynat/duraklat, yerel range tabanlı zaman çizgisi, geçen/toplam süre, 5 saniye geri/ileri ve ses kapatma vardır. Dar mobilde hızlar iki satıra bölünür, yardımcı kontroller ikinci satıra geçer; ikonların altı dilde erişilebilir adları vardır.


## 23 Kasım — Uygulama genelinde ortak ses kontrolleri

Dinleme, Shadowing/Telaffuz örnekleri, kaydedilmemiş önizlemeler ve arşivdeki
denemeler AudioPlayer kullanır. Her birinde aynı yedi hız düğmesi, oynat/duraklat,
zaman çizgisi, süreler, beş saniye geri/ileri ve hoparlör kontrolü vardır.
25 Kasım güncellemesi: tek kelime/cümle seslendirmesi iki simgeden doğrudan
başlar: normal 1× ve normalin yarısı olan yavaş 0,5×. Ek ses paneli açılmaz.
SpeakButton'un liste, ayrıntı, büyütülmüş görünüm, ders ve çalışma günlüğü
varyantları aynı SPEECH_BUTTON_RATES sabitini kullanır. Çalan simge durdurmaya
dönüşür; aynı düğme durdurur, diğeri metni kendi hızında baştan başlatır.
Erişilebilir ad/tooltip/aria-pressed korunur; görünür Normal/Yavaş etiketi yoktur.
Cihaz sesinin 0,55 tabanı değişmez: normal 0,55, yavaş 0,275 rate gönderir.

Canlı konuşma da aynı hız seçiciyi ve ayrı hoparlör susturmayı sunar. Hız sonraki
yanıttan itibaren geçerlidir; aktif yanıtın parçaları tek hızda kalır. Canlı PCM
hızlandırması ses perdesini de değiştirir; bu sınır kontrol yanında açıklanır.
Mikrofon durdurma, yanıt kesme ve görüşmeyi duraklatma ayrı eylemler olarak kalır.


## 25 Kasım — Kelime dersleri

Tanı, Kelime dizme, Cümle kurma ve Tamamlandı eşit genişlikte dört sıralı
duraktır; tamamlananlarda onay, geçerli durakta adaçayı dolgu ve küçük sayaç
vardır. Mobil dar görünümde 2×2 sarılır; ileri aşamaya atlama sekmesi değildir.
Sonuçta 5+5 özeti ve Kelime çalışmasına dön ana eylemdir.

Açılış boş çizgi yerine başlık + görünür hazırlık metni olan tek kâğıt yüzeydir.
Kayıtlı eski içerik seçeneği yalnız Tanı'da kapalı details içinde sunulur;
sürekli hata bandı yoktur. Baştan başla simgeli, çerçeveli ikincil düğmedir.
Taslak saklama açıklaması ve genel ipucu fallback cümlesi kaldırılmıştır.

Ders varyantındaki kelime/örnek/yanıt sesleri iki doğrudan normal/yavaş
düğmesidir; oynarken durdur simgesi ve aria-pressed vardır. Yeni ses veya
sayfadan ayrılma oynatmayı kapatır. Kelime ayrıntılarındaki mevcut ses
diyalogları korunur; listedeki kompakt kontroller aşağıdaki ek kararı kullanır.


25 Kasım — Yavaş ses simgesi: merkezinde dolu oynat üçgeni, solda sürekli ve
sağda kesik çember bulunan ortak slow SVG simgesi kullanılır. Kelime listesinde
normal hoparlörün yanında aynı simgeli yavaş düğmesi vardır; iki düğme de
pencere açmadan okur. Dersin kelime/örnek/yanıt ve kelime ayrıntılarının yavaş
düğmeleri aynı simgeyi paylaşır. 0,75× hız, erişilebilir adlar, oynatırken
durdur simgesi ve ses sahipliği korunur. Listeye özgü kompakt görünüm diğer
ikon ses bileşenlerinin mevcut diyalog davranışını değiştirmez.

Simge değişikliği doğrulaması: frontend build, değişen dosyaların ESLint
kontrolü ve 446 backend testi geçti. Kelime çalışma E2E senaryosu geçti;
kompakt liste/ayrıntı ses testi yeni görünüm ve viewport akışına uyarlandıktan
sonra geçti. Liste düğmelerinde pencere açılmaması, 1×/0,75× hız ve satır
seçiminin yanlışlıkla tetiklenmemesi kontrol edildi. 320px liste ekranı
output/playwright/word-list-slow-icon.png içindedir.


## 25 Kasım — Adım halkaları

Adım numaralarının merkezi saydamdır; geçerli aşamanın açık adaçayı arka
planı korunur. Kenar SVG halkası 12 yönünden saat yönüne #476653 ile dolar.
Tanı ve Tamamlandı'da o aşamada aşağı kaydırılarak görülen en ileri noktaya
göre dolar; yukarı dönmek okunan kısmı geri almaz. Tamamı ilk ekranda
görünen kısa içerik dolu kabul edilir. Bu gösterim yalnız görseldir; öğrenme
puanı, tekrar takvimi veya aşama geçişi için koşul değildir.

Tanı halkası dolsa da 1, Alıştırmaya geç basılana kadar kalır; sonraki
aşamada tik ve tam halka olur. Dizme ve yazma halkaları kendi doğru/5
oranlarıyla %20 adımlarda dolar; beş doğruda tik görünür. Tamamlandı
halkası sonuç bölümünün sonu göründüğünde dolar ve tik olur. Her yeni
aşamada okuma halkası yerel olarak sıfırlanır; kalıcı kayıt yapılmaz.

Kaydırma pasif dinleyici + requestAnimationFrame ile ölçülür, içerik boyutu
ResizeObserver ile izlenir; çıkışta tüm dinleyiciler temizlenir. Dolu çevre
yumuşak stroke-dashoffset geçişi kullanır; reduced-motion geçişi kaldırır.
Sürekli dönen veya zamana bağlı sahte ilerleme animasyonu yoktur.

Halka doğrulaması: 446 backend testi, frontend build ve değişen kaynak/E2E
dosyalarında ESLint geçti. İki ilgili Edge senaryosu geçti: okuma yarı/tam
dolumu, yukarı dönüşte korunma, Tanı'dan geçişte tik, her doğru için %20,
restart'ta boş halka, sonuç okuma halkası ve reduced-motion transition:none
kontrol edildi; konu dil değişimi ek ders isteği göndermedi. 320px görüntü ve
word-progress-half-read.png görsel olarak incelendi. Testler geçici DB ve
sentetik sağlayıcı kullanır; uygulama DB'sine müdahale yoktur.


25 Kasım — Ses düğmeleri yalnız simgedir: dersin kelime/örnek/yanıt ve
kelime ayrıntılarındaki Normal/Yavaş görünür etiketleri kaldırılmıştır.
Ders düğmeleri 40×40px eşit ölçüdedir. Seslendir/Yavaş seslendir tooltip
ve aria-label metinleri altı dilde mevcut anahtarlarla korunur.


## 25 Kasım — Tanı bölümü yerleşimi

Telaffuz ile Kullanım aynı lesson-discovery grubunda her genişlikte alt
altadır: önce açık adaçayı telaffuz alanı, 28px sonra Kullanım bölümü.
Kullanıcının son tercihiyle masaüstü yan yana düzeni ve container query
kaldırılmıştır. Başlık yalnız Kullanım'dır; altı dilde aynı sade anlam
kullanılır (Usage / Uso / Verwendung / Utilisation). Konu dersinde telaffuz
alanı yoktur.
Fonetik/yaklaşık okunuş ve iki ses simgesi aynı başlık grubundadır; ses grubu
en sağa hizalanır. Yer yetmezse aşağı sarılırken de sağ hizasını korur. Uzun telaffuz
notu kutuda akar. Telaffuz açıklaması ve Kullanım metni kendi alanının tam
genişliğini kullanır; önceki 68ch/76ch sınırları bu iki bölümden kaldırılmıştır.
Metin sola hizalı, normal satır akışındadır; mevcut kalıp,
isteğe bağlı kullanım notu ve dikkat alanları Kullanım bölümünde kalır.

Altı örnek iki sütunda (mobilde bir sütun) gösterilir. Kullanım ifadesi ve
ses simgeleri aynı üst satırdadır; cümle ve çeviri hemen altında yer alır.
Kelime dersinde kayıtlı terimin tam sözcük/kalıp eşleşmesi, harf sınırları
korunarak yumuşak adaçayı mark ile vurgulanır. Çekim/benzer sözcük tahmini
yapılmaz; konu başlığı cümlede hedef kelime sayılmaz. Metin değişmez.
Alıştırmaya geç, son örneklerden sonra çizgisiz ve sağa hizalı ortak alt eylemdir. İlerleme
halkaları ve doğrudan normal/yavaş ses davranışı korunur; yeni locale
anahtarı gerekmez, Telaffuz başlığı mevcut altı dil çevirisini kullanır.

Tanı tasarımı doğrulaması: 446 backend testi, frontend build ve değişen
kaynak/E2E dosyalarının ESLint kontrolü geçti. İki ilgili Edge senaryosu
geçti; vurgu cümle metnini değiştirmedi, played içinde play vurgulanmadı,
sesler ve halkalar korundu. Sağ hizalı tooltiplerin 320px taşması kapsamlı
CSS ile düzeltildi. CLI'de uzun telaffuz notu ve and örnekleriyle altı dil ×
320/1440px taşmasız doğrulandı; altı cümlenin metni ve hedef vurguları
kontrol edildi. Görseller output/playwright/introduction-redesign-* içindedir.
Kullanıcı DB'si ve 8010/5173 süreçleri korunur; geçici test servisleri kapatıldı.


25 Kasım — Ders açılış hatası: boş sayfa + üstte tam genişlikte Kapat ve
ayrı uyarı bandı yerine ortalanmış tek kâğıt yüzey kullanılır. Üstte kitap/
uyarı çizimi, altında Çalışma açılamadı başlığı, gerçek hata kodunun açıklaması
ve en altta doğal genişlikte Kapat düğmesi vardır. Simge dekoratif aria-hidden,
alan role=alert ve başlığına bağlıdır. Kapat seçicinin mode/arama/filtrelerini
korur. Güvenli hata kodu saklandığı için UI dili değiştirilince açıklama da
çevrilir; yeni ders isteği gönderilmez. Başlık altı locale'e eklenmiştir.

Hata yüzeyi doğrulaması: 446 backend testi, frontend build, iki ilgili Edge
senaryosu ve değişen TSX dosyasının ESLint kontrolü geçti. CLI'de dört hata
kodu (bağlantı/kota/eksik anlam/geçersiz yanıt) yapay yanıtlarla kontrol edildi.
Altı dil × 320/1440px: taşma yok, Kapat açıklamanın altında ve 112px genişlikte;
dil/resize ek açılış isteği göndermedi. Kapat mode, q ve level filtrelerini
korudu. Altı locale 1329 eşit anahtardır. Görseller lesson-open-error-* ve
kontrol betiği output/playwright/ içindedir; gerçek Gemini çağrısı yapılmadı.


25 Kasım — İsim çoğulu vurgusu: İngilizce, tek sözcüklü noun kayıtlarında
yalnız tam biçim değil çoğulu da vurgulanır; goat/goats/Goats ve child/children
gibi. pluralize yerel İngilizce çoğul kurallarını sağlar; YZ isteği veya ders
yeniden üretimi yapılmaz. Harf/işaret/sayı sınırları korunur: goatskin ve
scapegoats goat diye işaretlenmez. Diğer diller, fiiller ve çok sözcüklü
kalıplar mevcut tam eşleşme davranışını sürdürür. Cümle metni değişmez.
Bu bölüm önceki yalnız tam sözcük eşleşmesi kararını İngilizce isimler için
günceller. Şema/veri göçü yoktur.

25 Kasım — Ders çıkışı tek Geri bağlantısıyla yapılır. NotebookLesson
başlığındaki ve açılış hatası kâğıdındaki Kapat düğmeleri kaldırıldı;
üstteki Geri mevcut Öğren/Tekrar et seçicisine ve filtrelerine döner.
Bu karar önceki hata yüzeyinin alt Kapat düğmesi kararını günceller.
26 Kasım — Açılış hatasında mesajın altında Yeniden dene düğmesi bulunur.
İstek sürerken mevcut Hazırlanıyor ekranı gösterilir.
Sonuçtaki Kelime/konu çalışmasına dön ana eylemi korunur. Yeni UI metni yoktur.

Doğrulama: frontend build, değişen TSX dosyalarında ESLint, mevcut kelime
çalışması Edge senaryosu ve 446 backend testi geçti. CLI tarayıcı kontrolü
kelime/konu × öğren/tekrar için seçiciden açılış, doğrudan ders bağlantısı,
başarılı/yüklenen/hatalı açılışta Geri dönüşünü; arama, filtre, sayfa ve sayfa
boyutunun korunmasını doğruladı. Modsuz doğrudan dersin iki dönüş sekmesi,
seçiciden ana çalışma sayfasına dönüş ve 390px taşmasız görünüm de kontrol
edildi. Kanıt output/lesson-back-check.js ve output/playwright/lesson-back-mobile.png.
Geçici DB ve yapay yanıtlar kullanıldı; gerçek sağlayıcı çağrısı yapılmadı.

25 Kasım — Kayıtlı içerik/İçeriği yenile ayrıntısı kaldırıldı. Tanı kalıcıdır;
yeni kelime denemelerinde alıştırmalar okunurken hazırlanır. Hazırlık durum metni
veya güvenli hata + yeniden deneme, Alıştırmaya geç eyleminin yanında gösterilir;
Tanı okunabilir ve ses düğmeleri kullanılabilir kalır. Hazırlık bitene kadar geçiş
kapalıdır. Durum metni altı dilde vardır. Ders üstten açıldığı için okuma halkası
listenin aşağıdaki konumunu okunmuş bölüm saymaz. Önceki Kayıtlı içerik tasarım
kararının yerine geçer; konu devam/alıştırma üretim davranışı değişmez.

Yan yana Tanı düzeninin doğrulaması: 450 backend testi, frontend build,
NotebookLesson ESLint ve üç ilgili Edge senaryosu geçti. CLI'de uzun example
metniyle altı dil × 320/390/768/1024/1440/1900px için 36 yerleşim kontrolü yapıldı:
taşma yok, ses düğmeleri kutuda, uygun genişlikte iki sütun ve dar alanda
tek sütun, alt eylemin border-top değeri 0px. İki kullanım kalıbı ve konu
varyantı da kontrol edildi; dil/resize ek ders açılışı göndermedi. 320px ve
1440px görselleri incelendi. Kanıt output/discovery-layout-check.js ve
output/playwright/discovery-layout-* içindedir. İçerik yeniden üretilmedi;
testler yapay yanıt/geçici DB kullanır, gerçek YZ çağrısı yapılmadı.

Son tercih — Alt alta Tanı ve Kullanım: iki bölüm tüm ekran genişliklerinde
tek sütundur. Başlık lessonNotebook.usage anahtarında altı dilde sadeleştirildi.
Örnek cümlelerin mevcut duyarlı sütunları ve çizgisiz alt eylem korunur.
CLI'de altı dil × altı genişlik (320–1900px) için 36 kontrol; başlık, alt alta
sıra, taşmasız görünüm, ses düğmeleri ve çizgisiz footer doğrulandı. Kalıp ve
konu varyantları da geçti; UI dili/resize ek ders açmadı. 1330 locale anahtarı
altı dilde eşittir. Frontend build/NotebookLesson ESLint ve 450 backend testi
geçti. Kanıt output/discovery-stacked-check.js ve
output/playwright/discovery-stacked-* içindedir. Bu karar önceki yan yana
yerleşim tercihinin yerini alır; içerik yeniden üretilmez.

Tam genişlik düzeltmesi: alt alta düzen korunurken telaffuz notu, kullanım
açıklaması, kalıplar, kullanım notu ve dikkat açıklamasının eski satır genişliği
sınırları kaldırıldı. Metin blokları kendi bölümünün kullanılabilir genişliğini
doldurur; başlık/ses düğmeleri ve çizgisiz alt eylem korunur. Altı dil × altı
genişlikte 36 CLI kontrolü hem iki ana paragrafın bölüm genişliğini kullandığını
hem taşmasız alt alta düzeni doğruladı; 1440px görüntüsü incelendi. Frontend
build geçti. Kanıt output/discovery-fullwidth-check.js ve
output/playwright/discovery-fullwidth-* içindedir. Kullanıcı DB'si ve çalışan
8010/5173 servisleri korunur; YZ içerik üretimi yapılmadı.

Telaffuz seslerinin son hizası: başlık grubundaki lesson-audio için
margin-inline-start:auto kullanılır; normal/yavaş düğmeleri alanın en
sağındadır. Dar alanda alt satıra geçtiklerinde de sağ hizayı korurlar.
Altı dil × altı genişlikte (320–1900px) son ses düğmesinin sağ kenarı başlık
alanının sağ kenarıyla ölçülerek doğrulandı; taşma yok, tam genişlikli alt alta
metin düzeni ve çizgisiz alt eylem korunur. 1440px görüntüsü incelendi ve
frontend build geçti. Kanıt output/pronunciation-audio-right-check.js ve
output/playwright/pronunciation-audio-right-* içindedir.

Doğrudan 1×/0,5× kelime seslendirmesi doğrulaması: 450 backend testi,
frontend build ve değişen kaynak/E2E dosyalarında ESLint geçti. Kelime çalışma
senaryosu ile liste/ayrıntı/büyütülmüş görünüm/günlük ses senaryosu geçti;
ikinci senaryo 320px ayrıntı panelini de kapsayacak şekilde güncellendikten
sonra tekrar geçti. Sentetik SpeechSynthesis'e normal 0,55 ve yavaş 0,275
gönderildiği, ek ses diyalogu açılmadığı, aynı düğmenin durdurduğu, diğerinin
metni baştan başlattığı, tek etkin ses ve çıkışta iptal doğrulandı. Yeni UI
metni yoktur. Görsel output/playwright/word-detail-direct-speech-mobile.png.
Gerçek ses motorunun duyulan süresi veya ses kalitesi ölçülmedi; testler
geçici DB ve sentetik ses/sağlayıcı kullanır. 8010/5173 süreçleri korunur.

25 Kasım — Dersin alt eylemleri aynı satırdadır: Sonraki cümle / sonraki
aşama / yeni soru solda, ikincil Baştan başla sağda kalır. Üç nokta veya
başlık eylemi eklenmez; arada ve üstlerinde ayırıcı çizgi yoktur. Dar ekranda
iki eşit alan metni gerektiğinde sarar; düğmeler aynı hizayı ve en az 44px
yüksekliği korur. Soru çözülürken Kontrol et / İpucu / Cevabı göster aynı
alt eylem satırının solunda, restart sağında yer alır. Dar ekranda yardımcı
eylemler sol grupta alta sarılabilir; restart ilk Kontrol et satırıyla hizalıdır. Ortak
iptal/onay davranışı değişmez. Boş dizme alanında Parçaları seç… metni yoktur;
alanın yüksekliği, sayaç ve parçaların çıkarma affordance'ları korunur.

Tanı örnekleri ve sonuç/cevabı göster cümlelerinde metin seçimi okuma
çalışmasının Açıkla ve koleksiyona ekleme inceleme penceresini kullanır.
Çözülmemiş parçalar ve kaynak dildeki yönerge/çeviri bu seçime dahil değildir.
Doğru sonuç parçalarının arasında gerçek boşluklar bulunur; birden fazla
parçaya yayılan seçim de tek cümle bağlamını korur.

Doğrulama: 462 backend testi, frontend build ve değişen TSX dosyalarında
ESLint; iki mevcut Edge kelime çalışması senaryosu geçti. CLI tarayıcı
kontrolünde Unicode seçim aralığı, parçalar arası seçim, açıklama/kaydetme
hatasından tekrar deneme, mevcut kayıt, ilerlemenin korunması ve geç gelen
yanıtın yeni soruda pencere açmaması doğrulandı. Altı dil × 320/390/1440px
alt düğmeler aynı satırda, çizgisiz ve taşmasızdır. Kanıtlar
output/lesson-lexicon-check.js, output/lesson-actions-locales.js ve
output/playwright/lesson-actions-* içindedir. Yeni akışın API yanıtları
tarayıcıda sentetiktir; gerçek Gemini kalitesi bu turda denenmedi.

Aynı gün hizalama takibi: önceki tur yalnız sonuç/cevabı göster satırını
kapsıyordu; soru çözme kontrolleri de ortak footer'a taşındı. Altı dil ×
dizme/yazma × 320/390/900/1440px toplam 48 durumda Kontrol et ile restart'ın
üst kenarları aynı, taşma/kırpılma yok; her dil ve aşamada sonuç satırı da
kontrol edildi. Build, ilgili ESLint ve 462 backend testi geçti. Kanıt:
output/lesson-answer-alignment.js ve output/playwright/lesson-answer-aligned-*.

25 Kasım — Kelime parçaları ve işlem düğmeleri görsel olarak ayrıdır. Kelime
bankası #F0F4ED adaçayı zeminli, 18×20px iç boşluklu tek bir çalışma alanıdır;
beyaz parçalar bu alanın içinde kalır. Eylem satırı kâğıt zemininde, bankanın
altında en az 32px boşlukla yer alır; çizgi eklenmez. Mobilde bankanın iç
boşluğu 16×14px ve eylem mesafesi 24px'tir. Kontrol/yardım ve restart'ın
ortak satır hizası, parça ekleme/çıkarma ve kullanılmış parça davranışı korunur.

Doğrulama: Edge'de altı dil × dizme/yazma × dört genişlikte 48 görünüm
kontrolü geçti; dizmede bankanın farklı zemini ve eylem satırına mesafesi
ölçüldü. Boş ve tüm parçaları seçilmiş masaüstü/mobil görselleri incelendi;
buton hizası ve taşmasız görünüm korundu. Frontend build geçti. Kanıt:
output/lesson-answer-alignment.js, output/playwright/word-bank-empty-* ve
output/playwright/lesson-answer-aligned-*.

25 Kasım — Ders açıklama penceresi: seçili ifade ve seviye üstte, bağlam
açıklaması altında, anlam/kullanım ve örnek ayrı adaçayı alandadır. Seçili
ifade aynı kanonik terimse ikinci bir terim başlığı tekrarlanmaz. Bağlantı
hatası simgeli, soluk sıcak zeminli bir uyarı ve tekrar dene eylemi kullanır.
Analiz ve kayıt ayrıntısı hazırlama durumları metin + küçük durum halkasıyla
görünür; azaltılmış harekette halka dönmez. Listeye ekle sabit alt bölümde
sağa hizalıdır. Açıkla seçim düğmesinin pointer imleci tüm kullanım yerlerinde
geçerlidir. Yeni UI metni yoktur; mevcut altı dil anahtarları korunur.

Ortak ReadingCollection incelemesinde kayıtlar ayrı, hafif adaçayı kâğıtlar
olarak sunulur; metadata normal harf düzenindedir. Telaffuz ve örnek açılan
ayrıntıda ayrı bölümlerdir. Kaydet sabit alt bölümde, düzenle/çıkar kayıt
başlığında kalır. Düzenleme seviyesi native select yerine ortak ReadingSelect
kullanır; menünün yönü/yüksekliği modalın kaydırılan gövdesine göre hesaplanır.
Escape önce seviye menüsünü kapatır; taslak, düzenlemeyi iptal ve kaydetme
hatasında koleksiyonun korunması sürer. Bu ortak yüzey Reading ve Chat'te de
aynı görünüme sahiptir; onların ayrı açıklama penceresi bu değişikliğe dahil değildir.

Tamamlandı'da 5+5 bilgisi ve sayaçlar korunur; sonraki tekrar/mezuniyet satırı,
bağımsız doğruların açıklama notu, metriklerin alt çizgisi ve Yeniden çalış
düğmesi gösterilmez. Yalnız ilgili kelime/konu seçicisine dönüş düğmesi vardır.
Tekrar takvimi ve tamamlanma işlemleri arka planda aynı şekilde hesaplanır.

Doğrulama: 476 backend testi, frontend build, ilgili dört TSX dosyasında
ESLint ve mevcut iki Edge kelime senaryosu geçti. CLI turu simgeli hata/retry,
pointer imleç, hazırlama durumu, terimin tekrar edilmemesi, örneğin altında
çeviri, ayrıntılar, C1 seviye düzenleme, menüde Escape, kaydetme hatasından
tekrar deneme ve ders ilerlemesinin korunmasını doğruladı. 320/390/1440px
açıklama/koleksiyon görselleri incelendi; seviye menüsü modal gövdesinde kalır.
Tamamlandı altı dil × üç genişlikte tek dönüş düğmesi, tarih/not/alt çizgi
olmadan ve taşmasız doğrulandı. Kanıtlar output/lexicon-summary-ui.js,
output/lexicon-final-mobile.js ve output/playwright/lexicon-* /
lesson-summary-simple-* içindedir. Yeni akışın API yanıtları sentetiktir;
bu tur gerçek Gemini çağrısı veya kullanıcı DB'sine yazma yapılmadı.

25 Kasım — Çevrilecek cümleyi kopyalama: seçim, cümlenin dışındaki bir sonraki
paragrafın başına uzanırsa Edge seçim metnine iki satır sonu ekleyebiliyor.
NotebookLesson yalnız seçimin temizlenmiş tam metni data-study-source cümlesiyle
eşleştiğinde bu kenar CR/LF'lerini kaldırıp düz metin kopyalar. Normal tam/kısmi
seçim, birden fazla gerçek metin bloğu ve input/textarea/contenteditable içindeki
satır sonları tarayıcının kendi kopyalama davranışını korur. Yeni düğme, UI metni
veya genel document copy dinleyicisi yoktur; kopyalama ders yüzeyiyle sınırlıdır.

Doğrulama: Edge'de paragraf başlangıcına taşan iki seçim türünde düzeltme
öncesi panoda cümle + CRLF CRLF, sonrasında yalnız cümle görüldü. Yedi seçim
türü ve çok satırlı textarea kopyası denendi; gerçek Ctrl+C → Ctrl+V ile
yapıştırılan değer tek cümle olarak doğrulandı. Kısmi seçim ve birden fazla
gerçek metin bloğunda doğal satır sonları korundu. Frontend build, ilgili
iki TSX dosyasında ESLint ve 476 backend testi geçti. Kanıt:
output/lesson-copy-check.js. Kontrol geçici DB'de, gerçek sağlayıcı çağrısı
olmadan yapıldı; kullanıcı süreçleri ve DB'si korunmuştur.

25 Kasım — Bugün öğrenilenler/tekrar edilenler: iki panel de semantik ol
listesi kullanır. Yerel biçimde 01'den başlayan numara adaçayı küçük alanda,
kelime 24px serif, anlam 14px ikincil metin ve tamamlanma saati sağda sunulur.
Numara mevcut son tamamlanma saatine göre sıralamayı izler; aynı saatteki
kayıtlar yine kelimeye göre sıralanır. Ayırıcı yalnız kayıtlar arasındadır;
son kaydın altında çizgi yoktur. Satırlar bağlantı/düğme gibi gösterilmez.

Yalnız bu günlük kelime paneli içerikle boylanır: masaüstünde en çok 560px
genişlik, viewport kenarından 16px; mobilde 12px boşluk ve içeride kaydırma
kullanır. Tek kayıtta tam boy boş panel oluşmaz; uzun listede başlık ve kapat
sabit, kayıtlar kaydırılabilir kalır. Yükleniyor/boş/hata durumları da aynı
ölçüleri paylaşır. Diğer EntryDialog yüzeylerinin geometrisi değişmez.

Doğrulama: frontend build, ContextStudyPage ESLint, mevcut kelime tamamlanma/
günlük liste E2E senaryosu ve 476 backend testi geçti. Altı dil × iki mod ×
320/390/1440px toplam 36 görünümde numara, sağdaki saat, tek kayıtta kısa
panel ve taşmasız görünüm kontrol edildi. 25 kayıtla iç kaydırma/son kayda
erişim; uzun terim/anlam; eksik saat; boş durum ve hata/retry ayrıca geçti.
Görseller incelendi. Kanıt output/daily-word-panel-check.js ve
output/playwright/word-today-* içindedir. Geçici DB ve sentetik aktivite
yanıtları kullanıldı; kullanıcı DB'si ve 8010/5173 servisleri korunur.

26 Kasım — Konu seçicisinde Kelime çalışmasıyla aynı yerleşimde Konu ekle ve günlük öğrenme/tekrar paneli vardır. Konu ekle ortak konu formunu sayfa üzerinde açar. Günlük konu satırlarında numara, başlık, açıklama ve saat kullanılır. Seçicide seviye filtresi bulunur.
