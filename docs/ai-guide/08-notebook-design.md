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
Düzenle kartı yoktur. Yönetim yalnız sürükleme tutamacıyla sıralama ve onaylı
silme sunar. Dil/kapak düzenleme formu geri eklenmez.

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
Baştan başla başlık ve onay etiketidir; İptal, Escape ve dış tıklama iptal eder.
İptalde ders/taslak korunur. Form kirliyken çıkış ortak taslak korumasını kullanır.
Modal odak sınırı ve açan elemana odak dönüşü korunur. Tarayıcı confirm'i
uygulama içi eylemlerde kullanılmaz; beforeunload ayrı tarayıcı davranışıdır.

NotebookLesson tanıma, 5 dizme ve 5 yazma bölümleri kullanır. Dizme alanında
seçilen parçalar sıra ve çıkarma simgesi taşır; kullanılan bankadaki parçanın
yeri korunur. Tekrarlanan sözcükler indeksleriyle ayrı kalır. Cümle yazma
alanı çizgili yüzey, iki satırlı sabit başlangıç ve içeriden kaydırma kullanır.
Geliştirme geçişi yalnız Vite DEV ve LINGUA_DEV_STAGE_SWITCH=1 birlikteyken vardır.

## Çalışma hazırlığı ve okuma

ReadingSelect ortak yuvarlatılmış, klavye erişimli özel menüdür.
StudioInputChoice YZ hazırlasın/Kendi metnim girişini paylaşır; dinlemede
ayrıca çalışma geçmişi vardır. Kendi metni alanında yalnız kullanıcı seçtiği
yolun verisi gönderilir; saklı diğer yolun taslağı üretime eklenmez.

ReadingNotebookSources Serbest çalışma/Defterimden yollarını, bağımsız kelime/
konu anahtarlarını ve auto/manual seçimi paylaşır. Varsayılan kaynak free;
grupların başlangıç seçimi auto'dur. Kullanıcı tercihi modlar arasında korunur.
Okuma metni doğal paragraflar, sınırlı okuma genişliği ve seçilebilir metinle
gösterilir. Masaüstünde Açıkla seçime 20px mesafe bırakır; mobilde alt eylem
kullanılır. Belirsiz seçim boş kayıt kartı yerine yeniden seçim önerir.

Kendi metni yüzeyi çizgilidir ve dikey boyutlandırılabilir. Hazırlık ekranlarında
scroll anchoring devre dışıdır; seçenek açılması odağı yukarı sıçratmaz.
Shadowing ve telaffuz sis mavisi kart paletini, hover'da ortak adaçayını kullanır.
Dinleme geçmişi yerel tarihler, filtre/arama, metin/ses bilgisi ve onaylı silme sunar.

## İstatistik ve ayarlar

İstatistikte aktivite kapsamı açıklaması kart grid'inin dışındadır. Masaüstünde
grafik doğal yüksekliğinde solda, kelime/konu özeti sağdadır. Takvim ve gün
ayrıntısı grafiğin 22px altında başlar; sağ özetin bitmesini beklemez.
Dar ekranda sıra grafik → ilerleme → takvim → gün ayrıntısıdır. 90 günlük
grafik kendi içinde kayar; sayfa yatay taşmaz.

Ayarlar doğrudan Çalışma yardımcın başlığıyla başlar. Üç yetenek sekmesi,
tek açık panel, kayıtlı model ve Kaydet/İptal eylemleri vardır. Veri ve
gizlilik kartı, checkbox, yedek paragrafı, indirme ve restore alanları yoktur.
Geçici çalışma uyarısı içeriksiz 24 saatlik onayı sade bir cümleyle açıklar.

## Kontrol

UI metni değişirse altı locale birlikte güncellenir. Masaüstü ve dar ekran,
Tab/Escape, görünür odak, azaltılmış hareket ve taşma kontrol edilir.
`frontend/e2e/reliability.spec.ts` 7/30/90 gün yerleşimini ve ilgili kullanıcı
akışlarını kapsar. Gerçek dokunmatik cihaz kabulü ayrıca yapılır.
