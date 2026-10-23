# 11 — 3 Ekim öğrenme tasarımı: tarihsel karar kaydı

Gözden geçirme: 23 Ekim 2026. Bu belge o tarihteki ürün yönünü ve seçenekleri
korur; aşağıdaki önerilerin tamamının uygulandığı veya hâlâ onaylı olduğu
anlamına gelmez. Güncel kapsam [00](00-overview.md), akış [12](12-learning-path-contract.md),
güvenilirlik [13](13-reliability-contract.md) içindedir.

## Sonraki değişiklikler

- Kelimeyi anlam/kullanım örnekleriyle tanıtıp dizme/yazma çalıştırma korunur.
- Hazır grammar paketi, zorunlu konu sırası ve kullanıcı bilgi profili kaldırılmıştır.
- Genel açıklama baloncuğu ve Günlük dil ayrı çalışma modu değildir.
- Shadowing ve Telaffuz ayrı kalır; merkezde toplam dokuz alan vardır.
- Spotify/YouTube Music, eşleştirme ve bağımsız çeviri sekmesi uygulanmış
  özellik diye belgelenmez.
- Veri koruma, kopyada göç doğrulaması ve mevcut emeği silmeme ilkesi korunur.
- Tasarım önerisi, sağlayıcı kalitesi veya öğrenme etkililiği kanıtı değildir.

<details>
<summary>3 Ekim tarihli özgün karar ve kabul ölçütleri</summary>

# Öğrenme sisteminin yeniden tasarımı — karar kaydı

Tarih: 3 Ekim 2026.
Durum: Kullanıcıyla netleştirilen ürün yönü ve uygulama ölçütleri. 4 Ekim ilk uygulama, doğrulama ve kalan sınırlar [12-learning-path-contract.md](12-learning-path-contract.md) içindedir; bu karar listesi tek başına tam kabul kaydı değildir.

## Yetki, kapsam ve belge önceliği

Kullanıcı konu veritabanının tutulma biçimi dahil veri modelinin, ekranların ve çalışma yöntemlerinin gerektiğinde tamamen değiştirilmesine açıkça yetki verdi. Eski yedi yöntemi ve geçici öğretim akışlarını korumak zorunlu değil. Rutin tasarım ve uygulama kararları için yeniden izin istenmemeli. Hedef mümkün olduğunca premium ve kullanıcı dostu bir deneyim.

Mevcut kullanıcı verileri, anlamlar, örnekler, notlar ve çalışma geçmişi korunacak. Geniş tasarım yetkisi veri silme gereksinimi değildir. Şema geçişleri yedek ve test kopyasında, tekrar uygulanabilir biçimde doğrulanacak. Önceden var olan çalışma ağacı değişiklikleri geri alınmayacak.

Bu belge gelecekteki tasarım için önceki analizlerdeki çelişen önerilerin yerini alır. `10-study-methods.md` mevcut uygulamanın davranış referansıdır; bu belgeyle yeni davranışın uygulanmış olduğu varsayılmaz. Araştırma ve PDF bulguları `method/` altındaki iki analizde bulunur.

## Kelimeyi bağlamıyla öğretme

- İlk adım kullanıcıdan kendi cümlesini üretmesini veya bir cümleyi dönüştürmesini istemek değildir. Sistem anlamı ve doğal kullanım örneklerini önce öğretir.
- Kelime, seçilen anlam, doğal eşleşme, kullanım kalıbı ve karşılaşılan bağlam ayrı temsil edilir. `play football` ve `play the guitar` kullanımlarına ait öğrenme kanıtları birbirini otomatik tamamlamaz.
- Akış: anlam ve eşleşme → uygun cümleleri okuma/dinleme → yönlendirilmiş tekrar → destek azaltılmış hatırlama → başka bağlamlar ve sonraki tekrarlar. Serbest üretim daha sonra veya isteğe bağlıdır.
- Kullanıcının mevcut on kelime türü için ihtiyacı karşılanır: isim, fiil, sıfat, zarf, zamir, edat, bağlaç, ünlem, artikel, sayı. Motor dilsel ayrımları bu listeye zorla sıkıştırmaz; çok sözcüklü hedefler ve belirleyiciler gerektiğinde ayrıca modellenir. Türkçe etiket Artikel'dir.
- Hedefin anlamı ve seviyesi kadar yardımcı kelimeler ve dil bilgisi yapıları da kontrol edilir. A2 kelimeyi C2 destek söz varlığıyla öğretmek kabul edilmez. Yalnız AI'a bir seviye etiketi vermek yeterli doğrulama değildir.
- Boş kelime defteri, sıfır kelime bilgisi demek değildir. Kullanıcı beyanı, gözlenen başarı, yardım kullanımı ve belirsizlik ayrı tutulur.
- Bütün zaman ve kişi kombinasyonları tek oturuma yığılmaz. Yeni öğrenilen yapılar, önceki kelimelerle ilerleyen oturumlarda kullanılabilir.

## Konu modeli ve ilk içerik kapsamı

Üç ayrı sorumluluk tutulur: hedef dile özgü sistem konu kataloğu; kullanıcının küçük öğrenme hedeflerine ilişkin bilgisi ve çalışma kanıtları; kişisel konu, not ve örnekleri. Kesin SQL şeması uygulama tasarımında hazırlanacak.

İlk sürümün kapsamı tam grammar müfredatı değil, kelime öğrenmeyi destekleyen küçük ve kontrol edilmiş temel pakettir. Paket sistemde varsayılan bulunabilir; bu, kullanıcının hepsini bildiği veya baştan çalışması gerektiği anlamına gelmez.

Başlangıç kapsamı önerisi:

- Özne zamirleri, özel isimler, basit isim öbekleri ve birleşik özneler; temel cümle dizilişi, `be`, nesne zamirleri.
- Artikeller, tekil/çoğul, iyelik, temel sıfat kullanımı, yaygın yer ve zaman edatları.
- Geniş, şimdiki ve geçmiş zamanın temel kullanımları; `going to` ve `will` için sınırlı kullanım hedefleri; temel soru ve olumsuzluk.
- Önce `can/can't`; ihtiyaçla `should`, `must`, `have to`; yaygın `it/there` yapıları.
- Gerund/infinitive ve yan cümlelerin özne görevindeki bütün çeşitleri başlangıca yığılmaz. İleride ilgili konularla genişletilir.

Bu liste kesin CEFR eşleştirmesi veya bitmiş içerik paketi değildir. Konu başlıkları küçük hedeflere ayrılır: örneğin geniş zamanda olumlu cümle, üçüncü tekil kişi, olumsuzluk ve soru ayrı gözlenebilir. Kelime türü, öbek/yan cümle biçimi ve cümledeki görev aynı sınıflandırma kabul edilmez.

Konular ana sayfası kayıtları, müfredatı, notları ve ilerlemeyi yönetir. Çalışma → Dil bilgisi aynı kayıtlarla öğrenme oturumu açar. İki bağımsız konu sistemi kurulmaz. Hazır paket güncellemeleri kararlı kimliklerle yapılır; tekrar ekleme çoğaltmaz, gizleme geçmişi silmez, güncelleme kişisel notları ezmez.

`method/English_Grammar_in_Use.pdf` bu aşamada analiz edilmeyecek. Daha sonraki müfredat genişlemesine kaynak olabilir; kitabın sırası zorunlu ürün akışı kabul edilmeyecek. Önceki `Speak English.pdf` analizindeki bulgular kullanılabilir; işaretlenen dil bilgisi hataları içerik olarak çoğaltılmayacak.

## Başlangıç ve bilgi profili

- “Biraz biliyorum” kullanıcı tarafından ölçülemez bulundu; başlangıç seçeneği olarak kullanılmayacak.
- Somut yollar: temelden başlama; kısa ve atlanabilir başlangıç kontrolü; konuları örnekleriyle görerek bildiklerini seçme.
- Yalnız terim bilgisi sorulmaz: “Present simple” yanında `I work every day`, `She doesn't work on Sundays`, `Do you work here?` gibi kullanımlar gösterilir.
- Kısa kontrol tüm İngilizce düzeyini kesin ölçtüğünü iddia etmez. Kullanıcı beyanı ile görev başarısı ayrı kaydedilir. Seviye etiketi tek başına bütün alt konularda ustalık sayılmaz.
- Bilinen dersler zorunlu tekrarlanmaz. Sonraki çalışmada belirli bir eksiklik görülürse yalnız ilgili kullanım önerilir.
- Açıklamayla anlama, bağımsız anlama ve bağımsız üretim ayrı değerlendirilir. Bilinmeyen yardımcı yapı varsa önce daha sade örnek seçilir. Yapının kendisi öğrenme hedefiyse çevresindeki dil basitleştirilir.
- Kullanıcı `be used to` bilmiyor diye sıradan bir kelime çalışması veya diğer bağımsız çalışmalar kilitlenmez.

## Kelime öbekleri ve kalıplar

`the reason why ... is ...` gibi kalıplar, değişebilir bölümleri ve örneğiyle bir ifade olarak saklanabilir. `reason` kelimesi, kalıbın kullanımı ve yapının dil bilgisi açıklaması birbirine bağlanır; aynı şey sayılmaz.

Kelime bankası kelime ve ifadeleri tür filtresiyle barındırabilir. Kalıp Günlük dil çalışmasında öğretilebilir; yapısal açıklaması Konular'a bağlanır. Kayıt yeri ile çalışma alanı farklı sorumluluklardır. Kullanıcıdan her kayıtta dilsel sınıflandırmayı kendisinin çözmesi beklenmez.

## Ortak açıklama baloncuğu

- Bütün çalışma alanlarında kelimeye tıklama veya metni seçip Açıkla eylemi desteklenir. Kelime, öbek, cümle veya yapı bulunduğu bağlamda kısa açıklanır.
- Asıl işlev karşılaşılan şeyi anlaşılır kılmaktır. Bağımsız çeviri sekmesiyle birleştirilmez. Gerekli Türkçe/ana dil karşılığı açıklamanın parçası olabilir.
- İlk görünüm kısa tutulur; ayrıntı isteğe bağlı açılır. Mobil ve klavye kullanımı desteklenir; yalnız hover'a bağlı olmaz.
- İsteğe bağlı kelime/kalıp kaydı, mevcut kayda kullanım ekleme veya ilgili konuyu çalışma listesine alma vardır. Açıklamayı görmek otomatik kayıt veya öğrenme başarısı değildir.
- `playing` → `play` gibi çekim/kök ve `used` seçildiğinde bağlamdaki `be used to` bütünü dikkate alınır. Kullanıcı gerektiğinde seçimi ve önerilen kaydı düzeltebilir.
- Aynı kelime farklı anlamda kullanılmışsa önceki açıklama körlemesine tekrar kullanılmaz. Kayıtlar çoğaltılmaz, mevcut anlam ve ilerleme ezilmez.
- Baloncuk kapanınca kullanıcı aynı çalışma, soru ve metin konumunda devam eder. Yardım ekranları yeni bir uzun form doldurma yüküne dönüşmez.

## Çalışma alanları ve sonraki fazlar

| Grup | Alanlar |
|---|---|
| Temel öğrenme | Kelimeler · Dil bilgisi · Günlük dil |
| Anlama | Okuma · Dinleme |
| Üretim | Yazı · Sohbet · Konuşma |
| Ses çalışması | Shadowing · Telaffuz |

Günlük dil yaygın ifadeleri, doğal kalıpları, doldurucuları ve bunların bağlamlarını içerir. Rol yapma Sohbet/Konuşma içinde kullanılabilir. İngilizce düşünme ayrı bir zorunlu çalışma sekmesi değildir; görselden ifadeye geçme ve kendi kendine kısa anlatma gibi pratiklere katılabilir.

Shadowing ses sürerken kısa gecikmeyle takip çalışmasıdır; mikrofon, kayıt veya otomatik puan gerektirmez. Duraklatıp tekrar etme isteğe bağlı bir hazırlık olabilir. Telaffuzda örnek sesi dinleme, açık kullanıcı eylemiyle kayıt, kendi sesiyle örneği karşılaştırma ve yeniden deneme bulunur. Yalnız kayıtlı shadowing ile sınırlı değildir. Otomatik telaffuz değerlendirmesi ayrı doğrulanacak bir yetenektir; transkript doğruluğu telaffuz puanı değildir.

Çeviri, sonraki fazda ana menüde Çalışma, Kelimeler ve Konular ile aynı seviyede ayrı sayfa/sekme olacak. Serbest metin yazma/yapıştırma ve çevirme aracıdır; on çalışma alanından biri değildir. Açıklama baloncuğundan bağımsızdır. Müzik/dış içerik platformları ve hesaplarla insanlarla etkileşim de sonraki fazlardadır.

## Değerlendirme, kalite ve uygulama sırası

Geçerli alternatifler yanlış sayılmaz. Dilsel doğruluk ile hedef kullanımın gösterilmesi ayrı değerlendirilir; belirsizlik kesin hata diye sunulmaz. Kalıbı görmek, ekrandan tekrarlamak, kaydetmek veya oturumu açmak tek başına kalıcı öğrenme kanıtı değildir. Tekrar planı anlam/kullanım ve küçük konu hedeflerini destekleyecek şekilde geliştirilebilir; eski geçmişten hayali alt beceri başarıları üretilmez.

Premium hedefinin ölçütleri: mevcut kırık beyaz/adaçayı defter görünümüyle tutarlılık, dengeli tipografi ve boşluklar, az adım, açık ana eylem, ayrıntıyı gerektiğinde açma, ortak bileşenler, mobil/klavye erişimi, taslak ve konumun korunması. Gereksiz etiketler, teknik hata metinleri, tekrar eden formlar ve dekoratif kalabalık eklenmez. Altı locale birlikte korunur.

Kayıtlı AI modeline sadık kalınır, otomatik sağlayıcı/model değişimi yapılmaz. Üretim başarısızsa taslak ve ilerleme korunur. Doğrulanmış örnekler ve bağlama uygun önbellek kullanılabilir; AI çıktısı sırf üretildi diye güvenilir kabul edilmez.

Uygulama sırası: ortak veri modeli ve küçük temel paket → kelime/konu öğrenme ve başlangıç bilgisi → ortak açıklama/kayıt akışı → Günlük dil, ses alanları ve diğer çalışma alanlarının ortak profile bağlanması. Kesin şema, soru bankası, değerlendirme eşikleri ve ekran ayrıntıları henüz hazırlanacak uygulama işleridir; kullanıcıdan beklenen açık bir karar değildir.

Kabul kontrolleri: temel/ileri kullanıcı senaryoları; on sözcük türü ve çok sözcüklü hedefler; bilinmeyen yardımcı yapıyla karşılaşma; geçerli alternatif cevap; tekrar kayıt/paket; kayıt sonrası kaldığı yerden devam; idempotent veri geçişi; altı dil ve dar ekran; ses kaydı cihaz testi. Backend testleri ve frontend build, gerçek kullanım ve cihaz doğrulamasıyla karıştırılmadan raporlanır.


</details>
