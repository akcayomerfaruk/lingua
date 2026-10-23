# Kelime, kullanım kalıbı ve müfredat: ikinci değerlendirme

> 23 Ekim 2026 durumu: Bu metin 3 Ekim tarihli araştırma/tasarım kaydıdır;
> güncel özellik veya doğrulama listesi değildir. Hazır müfredat/grammar
> paketi, bilgi profili, Günlük dil ve genel açıklama baloncuğu önerileri
> sonraki kararlarda kaldırılmıştır. Aktif merkezde dokuz alan vardır.
> Güncel ürün için `docs/ai-guide/00-overview.md`, ders için
> `docs/ai-guide/12-learning-path-contract.md`, güvenilirlik için
> `docs/ai-guide/13-reliability-contract.md` okunur. Bu yollar yerel rehberlerdir;
> Git'e eklenmediyse GitHub'da bulunmaz.
>
> Aşağıdaki PDF atıfları ve yöntem değerlendirmeleri bu güncellemede yeniden
> araştırılmadı; kaynak incelemesinin 3 Ekim tarihli sınırları korunur.
> Tasarım tercihi veya örnek cümle bilimsel öğrenme-etkililiği kanıtı değildir.

## Tarihsel analiz

Tarih: 3 Ekim 2026. Durum: ürün ve öğrenme tasarımı önerisi. Bu belge yeni öğrenme motorunun uygulandığını göstermez.

**Sonraki kararlar:** `docs/ai-guide/11-learning-redesign-decisions.md` tarihsel birleşik karar kaydı
bu analizdeki sonraki konuşmalarla değişen önerilerin yerini alır: Shadowing/Telaffuz
ayrımıyla on çalışma alanı, küçük varsayılan grammar paketi, somut başlangıç yolları,
ortak açıklama baloncuğu ve sonraki fazdaki bağımsız Çeviri ana menü sekmesi.

## 1. Düzeltilen anlayış ve ana karar

Kullanıcının istediği kelime çalışması, uygulamanın anlamlı örnekleri seçip öğretmesiyle başlar. Öğrenciden bilmediği bir kelimeyle kendi başına cümle bulması beklenmez. Hedef; sözcüğün anlamını, doğal eşleşmelerini, cümledeki yerini ve sesini birlikte öğrenmektir. Yazılı/sözlü hatırlama ve daha serbest kullanım bunun üzerine gelir.

Önceki raporda cümle dönüşümü ve bağımsız üretim gereğinden erken merkeze alınmıştı. Bunlar sonraki çalışma seçenekleri olabilir; kelime öğretiminin ilk adımı olmamalıdır. Eski yedi çalışma yönteminin sayısı, içerikleri veya tamamlanma kuralları korunması gereken sınırlar değildir. Kullanıcı bunların geçici olduğunu ve gerekirse yeniden kurulabileceğini belirtti. Korunacak şey kullanıcının verisi ve emeğidir; öğretim modeli yeniden değerlendirilebilir.

Öneri: bağlam içinde kelime öğretimini ana yetenek olarak kur; onu yapılandırılmış bir konu/müfredat kataloğu ve öğrencinin bilgi profiliyle besle. Günlük dil ve telaffuz çalışmalarını aynı altyapıyı kullanan ayrı deneyimler olarak planla. Spotify/YouTube Music ve insanlarla eşleştirmeyi sonraki fazlara bırak.

## 2. Play örneğinde uygulama ne öğretmeli?

İlk kullanım ailesi spor ve oyun olabilir: play football, play basketball, play chess. Diğer aile müzik olabilir: play the guitar, play the piano. Öğrenci isterse ikisini aynı kelimenin altında görebilir; ancak öğrenme kanıtları ayrı kullanım/anlam düzeyinde tutulmalıdır. Bir aileyi bilmek diğerini bildiği anlamına gelmez.

Doğal öğretim örnekleri:

- I play football.
- I play basketball.
- We play football at school.
- I play the guitar.
- She plays the piano.

Son örneğin kullanılabilmesi için öğrencinin she, üçüncü tekil şahıs biçimi ve ilgili kalıbı anlayabilmesi gerekir; bunlar bilinmiyorsa daha basit örnek seçilir veya açıkça öğretilir. Öğrenciye her örneğin dilbilgisi terimlerini ezberletmek gerekmez.

Sportif kullanımda oynamak, müzikte çalmak çevirisi değişir. Bu anlam farkı gizlenmemelidir. Enstrümanlarla başlangıçta play the guitar yaygın bir model olarak gösterilebilir; bağlama göre geçerli play guitar kullanımı otomatik yanlış sayılmamalıdır. Öğretilecek örnek model ile kabul edilebilen bütün geçerli kullanımlar ayrı tutulur. [Cambridge play maddesi](https://dictionary.cambridge.org/dictionary/english/play)

Sadece aynı cümlenin nesnesini değiştirmek yeterli değildir. Farklı eşleşmelerin doğal, anlamlı ve öğrenci için anlaşılabilir olması gerekir. Bütün özne × fiil biçimi × nesne × yer × zaman çarpımını üretmek amaç değildir.

## 3. Kelime öğrenme oturumunun önerilen akışı

| Basamak | Uygulamanın yaptığı | Öğrenciden beklenen |
|---|---|---|
| Anlamı tanıştır | Kısa açıklama, uygun görsel/durum ve model ses | Anlamı kavrama; yeni kelimeyi henüz üretmesi gerekmez |
| Eşleşmeleri göster | Birkaç doğal kullanım ailesi; anlam değişince belirt | play ile hangi sözcüklerin birlikte geldiğini fark etme |
| Bağlamda duyur | Bilinen yapılar içinde kısa cümleler ve ses | Cümleyi okuma/dinleme, gerekirse destek açma |
| Rehberli tekrar | Önce cümle, sonra kısa sesli tekrar alanı | İsterse söyleme; mikrofon zorunlu değil |
| Hafif hatırlama | Örneği gizle, görsel/durum veya eşleşme ipucu ver | Öğretilmiş kelimeyi/kalıbı hatırlama |
| Yakın bağlam | Aynı kalıbı bilinen başka destek sözcükleriyle sun | Öğrenilen örüntüyü başka bir örnekte tanıma/kullanma |
| Sonraki oturum | Uygun zamanda eski ve yeni bağlamı karıştır | Yardım azaldığında da hatırlama |

Başlangıç oturumunun örnek sayıları kullanıcı yüküyle ayarlanmalıdır; üç veya dört örnek evrensel bilimsel doz değildir. İlk sürümde küçük sayı bir ürün tercihi olarak denenebilir. Kelime çok anlamlıysa bütün anlamları tek oturumda yığmak yerine hangi kullanım ailelerinin çalışıldığı görünür olmalıdır.

Sesli tekrar bir öğrenme etkinliğidir; tek başına bağımsız öğrenme kanıtı değildir. Ekrandan okuyarak söyleme, örnek gizliyken hatırlama ve yeni cümlede kullanma ayrı tutulmalı. Serbest üretim daha sonra veya isteğe bağlı gelir; bütün kelimelerde zorunlu ilk sınav olmamalıdır.

## 4. Kelime türlerine göre farklı öğretim yolları

| Tür | Örnek | Öğretilecek ilişki | Uygun etkinlik |
|---|---|---|---|
| İsim | apple | a/an, tekil/çoğul, doğal fiil eşleşmeleri, seçilen anlam | Bir elma/iki elma; eat an apple; resim-ses eşleştirme |
| Fiil | play | Eşleşme, anlam, tamamlayıcı, bilinen çekimler | Spor ve müzik kullanım ailelerini dinleyip ayırt etme |
| Sıfat | cold | İsimle ve be ile kullanım; ilgili anlam | cold water / The water is cold; bağlam karşılaştırması |
| Zarf | slowly | Eylemi nasıl değiştirdiği, cümledeki doğal yeri | Walk slowly; hızlı/yavaş hareketi eşleme |
| Zamir | she | Kime gönderimde bulunduğu, özne/nesne ayrımı | Açık kişili mini bağlam: Anna is here. She is happy. |
| Edat | under | Mekânsal/diğer ilişki ve bağlı öbek | The ball is under the table; değişen resimlerle ilişki |
| Bağlaç | because | İki düşünce arasında neden ilişkisi | I am home because I am ill; nedeni seçme |
| Ünlem | Oh! | Durum, duygu ve tonlama | Şaşırma/fark etme durumunda model ses; mekanik çekim yok |
| Artikel | a/an/the | Gönderim, sayılabilirlik, yeni/bilinen bilgi, ses | a book/an apple; ilk ve sonraki söz edişi gösteren mini bağlam |
| Sayı | two / second | Miktar ile sıra, yazı ve ses | two books / the second book; miktar-sıra ayırımı |

Bu tablo tek başına yeterli bir dilbilgisi ontolojisi değildir. Aynı yazım birden fazla türde veya görevde kullanılabilir. Öğretim hedefi yalnız metin etiketiyle değil, seçilen kullanım ile tanımlanmalıdır. Örneğin her, nesne zamiri ve iyelik belirleyicisi kullanımında ayrı davranır.

Mevcut 10 tür kullanıcı arayüzü için bir başlangıçtır; motor bunlara zorla sığdırılmamalıdır. Özellikle article ile determiner ayrılmalı; a/an/the bir gruptur, my/this/some gibi belirleyiciler daha geniş bir gruptadır. Deyim, phrasal verb, kısa sosyal kalıp gibi çok sözcüklü birimler de başlı başına hedef olabilmelidir. Dile özgü farklar ayrı içerik paketleriyle ele alınmalıdır.

## 5. Seviye kontrolü: hedef sözcüğün etiketi yetmez

Kullanıcının A2 hedefi C2 destek sözcükleriyle öğretmeme şartı doğru bir ürün kısıtıdır. Bunu uygulamak için dört bilgi gerekir:

1. Hedef sözcüğün hangi anlamı/kullanımı öğretilecek?
2. Öğrencinin destek sözcükleri hakkındaki bilgisi ne kadar güvenilir?
3. Hangi gramer yapıları cümlede arka plan olarak kullanılabilir?
4. Cümlenin uzunluğu, iç içeliği, ses hızı ve destek biçimi uygun mu?

Bir kelimenin farklı anlamları farklı seviyelerde olabilir. English Vocabulary Profile bu ayrımı anlam düzeyinde yapar. Seviye, her öğrenci için kesin bilinirlik garantisi değildir. [English Profile araştırması](https://www.cambridge.org/core/journals/english-profile-journal/article/completing-the-english-vocabulary-profile-c1-and-c2-vocabulary/418955FC7ED2455E98A499BC40C2C816)

Varsayılan politika: hedef dışındaki yükü mümkün olduğunca bilinen ve basit öğelerden kur. İstenmeyen ileri sözcük/yapı varsa adayı reddet veya sadeleştir. Yeni bir destek sözcüğü kaçınılmazsa onu gizli ikinci hedef yapmak yerine açıkça tanıştır. Kullanıcı bilerek daha zor bağlam istemedikçe seviye yükseltilmemeli.

Boş kelime defteri, kullanıcının hiçbir kelime bilmediği anlamına gelmez. Deftere kayıt, öğrenme etkinliği, kullanıcı öz beyanı ve kısa tanılama farklı kanıt türleridir. Sistem başlangıç için doğrulanmış temel destek söz varlığına ihtiyaç duyar; bunların öğrenci tarafından bilindiğini körü körüne varsaymamalı. Başlangıç seçimi ve “bunu bilmiyorum” geri bildirimiyle profil iyileşir.

Yeni başlayan için I, am, a gibi gerekli temel öğeler küçük bir tanıştırma paketiyle sunulabilir. Bütün konuları önceden bitirme şartı koymak öğrenmeyi kilitler. Öğretim hedefi yeni olabilir; arka plandaki karmaşıklığın kontrollü olması gerekir.

Sadece AI'a “A2 cümle yaz” demek güvenilir bir seviye kontrolü değildir. Üretimden sonra sözcük anlamı, kullanım kalıbı, gerekli yapılar ve doğallık kontrolü gerekir. Tam otomatik dil çözümlemesi de hatasız kabul edilmemeli; ilk sürümde doğrulanmış kalıplar ve örnek havuzu daha yönetilebilirdir.

## 6. Bilinmeyen bir gramer yapısıyla karşılaşınca karar

Kelime hedefi play ve be used to bilinmiyor olsun. Sistem önce I play football gibi uygun basit bir örnek seçmeli. Sırf seçilmiş karmaşık örneği kullanabilmek için öğrenciyi be used to dersine zorlamamalı.

| Durum | Varsayılan davranış | İsteğe bağlı yol |
|---|---|---|
| Yapı bilinmiyor, daha basit doğal örnek var | Basit örneği kullan | Karmaşık örneği sonra keşfet |
| Yapı kısmen tanıdık | Kısa açıklama veya hazır kalıpla destekle | İlgili mikroderse git |
| Yapı hedefin özü | Gerekli parçayı açıkça öğret | Tam konuya devam et |
| Uygun örnek güvenle üretilemiyor | Doğrulanmış örnek/havuz seç; yoksa zorlaştırmadan dur | Hedef anlamı açıklığa kavuştur veya önce gerekli küçük desteği sun |

Hedef be used to ifadesinin kendisiyse “bilmiyor, o yüzden kullanma” kuralı uygulanamaz. Burada yeni öğe odur; diğer kelimeler ve cümle basitleştirilir. Benzer şekilde How are you? kalıbı, bütün soru sisteminin bağımsız kullanılabildiği iddia edilmeden bir günlük ifade olarak öğrenilebilir.

Bir gramer konusunu tanıma ile kendiliğinden doğru üretme farklıdır. Örnek anlama için yeterli olan destek, serbest üretim sınavı için yeterli olmayabilir. Önkoşullar mutlak kilitler yerine görev düzeyinde gerekli anlayış ve destek ihtiyacı olarak kullanılmalıdır.

## 7. Konu defterinden yapılandırılmış müfredata

Önerilen üç parçalı model:

- Sistem kataloğu: hedef dile özgü, sürümlü konu ve küçük beceri tanımları.
- Öğrenci profili: hangi beceriyi gördüğü, destekle anladığı, hatırladığı veya kullandığı; kanıt kaynağı ve tarihi.
- Kişisel katman: öğretmen notları, özel konular, kullanıcı örnekleri ve katalogla isteğe bağlı bağlantıları.

Temel konu kataloğu sistemle hazır gelebilir. Yeni kurs açarken önerilen başlangıç paketi seçilir; bütün A1–C2 kataloğu kullanıcının defterine yüzlerce etkin satır olarak dökülmemeli. Paket ekleme/çıkarma ve kursa uygun öğrenme yolu ayrı işlemler olmalı.

Kullanıcı kendi konusunu ekleyebilmeli. Fakat sistem, serbest başlığın neyi kapsadığını otomatik olarak kesin bilinen beceri saymamalı. Örneğin “past tense” birden fazla alt beceriyi kapsayabilir. Açık eşleşmeler otomatik önerilebilir, belirsiz eşleşmeler incelemeye bırakılır. Katalog kaydı, kişisel not ve ilerleme aynı satır olmamalı.

Katalogdaki bir konuyu programından gizlemek, tüm sistemdeki tanımını silmek değildir. Paket kaldırıldığında geçmiş öğrenme kayıtları kaybolmamalı. Güncelleme kararlı kimlikle uygulanmalı; aynı paket tekrar eklenince çoğalmamalı, yeni sürüm kişisel notları ezmemeli.

CEFR tek, evrensel ve değişmez bir gramer listesi vermez. Avrupa Konseyi dil bazındaki ayrıntılı içerik tanımlarının ayrı ekiplerce hazırlandığını açıklar. Dolayısıyla seviye, içerik seçimi, önkoşul ve öğretim sırası Lingua'da kaynaklı, sürümlü tasarım kararları olmalıdır. [Avrupa Konseyi](https://www.coe.int/en/web/language-policy/cefr-reference-level-descriptions)

İlk paket İngilizce için dar kapsamlı olmalı: kişilere gönderim ve temel zamirler, be ile temel cümleler, temel isim öbekleri ve artikel kullanımları, basit fiil cümleleri, yaygın temel edatlar. Bu liste önerilen başlangıç kapsamıdır; bütün konuların kesin CEFR derecelendirmesi henüz hazırlanmış değildir. İleri kullanıcı kısa kontrol veya öz beyanla bu içerikleri atlayabilir; kaydın kaynağı “kullanıcı beyanı” olarak kalır.

## 8. Konular neden karışıyor? Üç eksen aynı listede duruyor

| Eksen | Soru | Örnekler |
|---|---|---|
| Sözcük türü | Bu sözcük bu kullanımda hangi türde? | İsim, fiil, zamir, sıfat |
| Yapı | Sözcükler nasıl birleşiyor? | İsim öbeği, edat öbeği, relative clause, içerik/noun clause, adverbial clause |
| Cümlede görev | Bu parça cümlede ne yapıyor? | Özne, nesne, tamamlayıcı, niteleyici/zarf işlevi |

Örnekler:

- **The boy who plays football** is my friend. Kalın bölüm öznedir; içinde boy ismini niteleyen relative clause vardır.
- I know **that she plays football**. Kalın bölüm, know fiilinin içeriğini tamamlayan bir yan cümledir; geleneksel öğretimde noun clause başlığı altında ele alınır.
- **What she said** surprised me. Yan cümle özne görevindedir.
- She stayed home **because she was tired**. Kalın bölüm neden bildiren adverbial clause'dur.

Bu nedenle noun clause, relative clause, adverbial clause ve cümlenin öğeleri birbirine bağlıdır; hepsi aynı kategoride eş anlamlı başlıklar değildir. Bir konu birden fazla aileye bağlanabilmeli. Kullanıcıya anlaşılır bir ağaç gösterilebilir; arka planda çapraz ilişkiler tutulur.

Üç ilişkiyi de ayırmak gerekir: “bu başlığın alt konusudur”, “öğrenirken şu bilgi yardımcıdır” ve “şu konuyla karşılaştırılır”. Used to / be used to / get used to karşılaştırma ilişkisidir; hepsini aynı zaman çekimi dalına koymak doğru olmaz. Gerçek zorunlu önkoşullar ayrı tutulmalı; ilişkili konular arasında döngü olması öğrenme yolunda döngüsel kilit doğurmamalıdır.

## 9. Mevcut veri modeli neden yetmiyor?

Kaynak kod incelemesi:

- `backend/app/models/topic.py`: konu başlığı, açıklaması, seviyesi, sırası, yaşam döngüsü, tek ders JSON'u ve etiketler var. Kararlı müfredat kavramı, önkoşul veya küçük beceri ilişkileri yok.
- `backend/app/models/word.py`: sözcükte bir tür, seviye ve tek örnek cümle alanı var. Bir kelimenin kullanım aileleri için ayrı ilerleme yok.
- `backend/app/models/word_meaning.py`: tablo adındaki meaning, diller arasındaki anlam/çeviri alanıdır; aynı kelimenin ayrı sözlük anlamlarını modelleyen sense tablosu değildir.
- `backend/app/services/suggest.py`: determiner, article kategorisine eşleniyor. Sınıflandırma yeni öğretim ihtiyacına göre genişletilmeli.
- `backend/app/crud/learning_session.py`: öğrenme görevi kelime/örnek yüzey biçimini hatırlamaya dayanıyor; önerilen öğretim dizisi yok.

Önerilen kavramsal varlıklar:

| Varlık | Tutacağı bilgi |
|---|---|
| Sözcük ve anlam | Temel yazım, dil, seçilen anlam, kullanımda tür, seviye kaynağı |
| Kullanım kalıbı | Doğal eşleşmeler, gerekli tamamlayıcı, anlam ailesi, dil varyantı |
| Müfredat becerisi | Kararlı kimlik, dil, kapsam, ilişkiler, önerilen seviye ve sürüm |
| Öğrenci bilgisi | Hedefle bağlantılı bilgi/yardım durumu, öz beyan veya gözlem, tarih |
| Örnek | Hedefler, destek sözcükleri, gereken yapılar, metin/ses, kontrol durumu |
| Çalışma kanıtı | Gösterilen içerik, yardım, ilk yanıt, tekrar, görev tipi ve sonuç |

Bunlar kesin SQL şeması değil, ayrılması gereken sorumluluklardır. İlk uygulamada bütün olası dilbilgisi ağını çıkarmak gerekmez. SQLite ilişki tabloları ve sınırları belirli JSON alanlarıyla başlanabilir; sırf konu ilişkileri var diye ayrı graph database kurmak gerekmez.

Eski sözcükler ve konular silinmeden uyarlanmalı. Eski bir learned kaydından bütün yeni alt beceriler için yapay başarı türetilmemeli. Önce yedek/test kopyası, ardından idempotent geçiş; mevcut kimlikler, notlar, etiketler ve geçmiş korunmalı. Yeni müfredat henüz uygulanmadı.

## 10. Örnek seçme/üretme motoru

Önerilen sıra:

1. Hedef dil, sözcük/anlam ve istenen kullanım ailesini belirle.
2. Öğrencinin bilinen destek sözcükleri ve anlaşılabilir yapılar kümesini çıkar; belirsizliği sakla.
3. Sözcük türüne ve kullanımına uygun öğretim şablonlarını seç.
4. Önce kontrol edilmiş örnekleri ara; yoksa sınırlandırılmış yeni aday üret.
5. Hedef anlam, eşleşme, gramer ihtiyacı, destek sözcükleri, doğallık ve zorluk açısından denetle.
6. Uygun olmayan adayı sadeleştir veya reddet; sırf bir çıktı üretmek için seviyeyi yükseltme.
7. Uygun örnekleri küçük ve anlamlı bir öğretim dizisi olarak sun.
8. Öğrencinin yardım ihtiyacını kaydet; sonraki örnek ve tekrar seçiminde kullan.

AI içerik önerebilir; öğrencinin seviyesini, konu bağlantılarını ve doğru yanıtı aynı doğrulanmamış üretimle kesinleştirmemeli. Her tıklamada yeni içerik üretmek maliyet, gecikme ve tutarsızlık yaratır. Kontrol edilmiş örnekleri sürümlü önbelleğe almak ve öğrenciye uygun seçmek daha yönetilebilir.

Temel kalıplarla çalışma internet veya AI hatasında bütünüyle kaybolmamalı; elde doğrulanmış içerik varsa kullanılabilir. Yeni içerik üretimi başarısızsa bu öğrenme başarısızlığı sayılmamalı ve otomatik model geçişi yapılmamalı. Açık uçlu yanıtlar örnek cümleyle birebir eşitlik üzerinden puanlanmamalı.

## 11. Çalışma alanlarının yeni düzeni

Yedi sayısını korumak zorunlu değil. Önerilen kapsam:

| Grup | Alanlar | İşlev |
|---|---|---|
| Temel öğrenme | Kelimeler, Dil bilgisi, Günlük dil | Anlamları, kullanımları, yapıları ve sosyal ifadeleri öğretir |
| Anlama | Okuma, Dinleme | Öğrenilenleri daha geniş içerikte anlamayı geliştirir |
| Üretim | Yazı, Sohbet, Konuşma | Bilgiyi iletişim amacıyla kullanır |
| Ses çalışması | Telaffuz | Sesler, vurgu, ritim, model takibi ve kayıt karşılaştırması |

Bu dokuz alanın hemen dokuz ayrı büyük ekran olarak geliştirilmesi gerekmez. Günlük dil ve telaffuz başlangıçta bağlantılı alt alan olabilir. Ortak içerik ve ilerleme sayesinde aynı şey üç kez bağımsız öğrenildi sayılmamalı.

Günlük dilin örnek kümeleri: selamlaşma, tanışma, teşekkür, rica, anlamadığını söyleme, tekrar isteme, sıra alma, zaman kazanma, nazikçe katılmama, konu değiştirme. Kalıp → anlam/durum → kısa diyalog → rol değiştirme sırası uygun. Well, I mean, actually gibi ifadeler işlev ve tonla öğretilmeli. Konu gramerin tekrar anlatılması değil, ifadenin sosyal durumda kullanımıdır.

Rol yapma Sohbet ve Konuşma içinde kalabilir; yeni bir rol yapma ana ekranı şart değildir. İnsanlarla pratik, hesap ve eşleştirme gibi ayrı ürün sorumluluklarıyla ileriki fazda değerlendirilmelidir.

## 12. Telaffuz, shadowing ve kayıt karşılaştırması

Üç eylem ayrı sunulmalı: dinleyip ardından tekrar etme; model akarken kısa gecikmeyle takip etme (shadowing); kaydı sonradan dinleyip karşılaştırma. Shadowing telaffuz çalışmasının bir tekniğidir; bütün telaffuz öğretimini tek başına kapsamaz.

Önerilen ilk deneyim: kısa ve anlaşılan parça → model ses → yavaşlatılabilir takip → açık kullanıcı eylemiyle kayıt → model ve kendi kaydını ayrı ayrı oynatma → seçilen tek hedefle yeniden deneme. Model ve öğrenci sesi ayrı tutulmalı; kullanıcının kendi sesini eşzamanlı kulaklığa verme seçeneği gecikme ve yankı nedeniyle varsayılan olmamalı.

İlk sürümde düzgün kayıt, segment oynatma, A/B dinleme ve kullanıcı öz değerlendirmesi, güvenilirliği belirsiz 100 üzerinden puandan daha somut değer sağlar. Ses dalga şekillerinin benzemesi doğru telaffuz kanıtı değildir. Transkript eşleşmesi de tek başına fonetik değerlendirme değildir. Sonraki aşamada akustik geri bildirim eklenirse farklı aksanlar ve cihazlar üzerinde doğrulanmalı.

47 Çinli İngilizce öğrencisiyle iki haftalık shadowing çalışması, anlaşılabilirliğin değerlendirilmesi ve bireysel işitsel farklılıkların rolü için doğrudan araştırma örneğidir. Bulgular her öğrenci veya her uygulama için aynı sonucu garanti etmez; Lingua'nın kayıt karşılaştırma tasarımını doğrudan doğrulamaz. [Shao, Saito ve Tierney](https://discovery.ucl.ac.uk/id/eprint/10143786/1/TESOL%20Quarterly%20-%202022.pdf)

## 13. İngilizce düşünme: literatür var, ayrı ana mod gerekmiyor

Inner speech (iç konuşma) ve private speech (kişinin kendisine yönelik sesli konuşması) ikinci dil araştırmalarında incelenir. Araştırmaların bir kısmı öz bildirim ve gözleme dayanır; ilişkilerden “şu egzersiz kesin İngilizce düşündürür” sonucu çıkarılamaz. [Özgün çokdillilik araştırması](https://www.tandfonline.com/doi/abs/10.1080/13670050.2018.1445195), [Guerrero'nun araştırma derlemesi](https://www.cambridge.org/core/journals/language-teaching/article/going-covert-inner-and-private-speech-in-language-learning/75DB302B89C25A27C387CC5A292CE4EF)

Ürün önerisi: düşünme diye ayrı ana sekme açma. Kelime/günlük dil/konuşma içinde kısa görselden ifade kurma, yaptığı işi kendi kendine söyleme, duyduğu kısa cümleyi zihninden prova etme, çeviri desteğini isteğe bağlı azaltma gibi etkinlikler kullan. Bunlar tasarım önerisidir; kanıtlanmış tek bir “İngilizce düşünme algoritması” değildir.

Türkçe kullanmayı yasaklamak veya İngilizce düşünme yüzdesi göstermek uygun olmaz. Uygulama kullanıcının zihnindeki dili doğrudan ölçemez. Gözlenebilir hedefler, daha az destekle anlaşılır cevap ve daha kolay ifade erişimidir.

## 14. Spotify ve YouTube Music'in yeri

Bu bağlantılar ilk öğrenme motorunun bağımlılığı olmamalı. İlk aşamada kontrol edilebilen ses/metin çiftleri ve izinli kullanıcı içerikleriyle dinleme/telaffuz çalışması daha yönetilebilirdir. Müzik yararlı bir ilgi kaynağı olabilir; doğal konuşma ritmi ve başlangıç düzeyi anlama için ayrıca konuşma içerikleri gerekir.

Bir platforma bağlantı veya oynatıcı erişimi, ses dosyasını indirip bölme, işleme ve zaman eşlemeli alıştırmaya dönüştürme izni anlamına gelmez. Spotify ve YouTube'un resmî politikalarında içerik işleme kısıtları bulunur. YouTube Music için de standart YouTube oynatıcı API'siyle aynı kapsam varsayılmamalı; ayrı fizibilite gerekir. [Spotify politikası](https://developer.spotify.com/policy), [YouTube geliştirici politikaları](https://developers.google.com/youtube/terms/developer-policies)

## 15. Kapsam ve uygulanabilir başlangıç

Fikir uygulanabilir; ancak kapsamı bir kart tasarımı değişikliğini aşar. En zor parçalar animasyon veya ekran sayısı değil; anlam/kullanım ayrımı, kontrollü içerik, bilinmeyen arka plan bilgisini fark etme ve güvenilir öğrenci profilidir.

Önerilen geliştirme sırası:

1. **Temel tasarım ve örnek paket:** İngilizce başlangıç kapsamı, küçük konu kataloğu, bütün mevcut sözcük türlerini temsil eden sınırlı hedefler, elle kontrol edilmiş kullanım aileleri. Sayı hedefi başarı ölçütü değildir.
2. **Kelime öğretim motoru:** Rehberli bağlam, ses, eşleşmeler, hafif hatırlama; bilinmeyen yapı için sadeleştirme/destek; ilerleme kanıtları. Mevcut kart akışı bu aşamada gerçekten yeniden kurulabilir.
3. **Konu/müfredat ve kişisel defter birleşimi:** Paket yönetimi, küçük beceriler, bilgi profili, eski verilerin kayıpsız eşlenmesi. Bunun asgari veri modeli ilk aşamadan itibaren hazırlanmalı; sonradan iliştirilmemeli.
4. **Günlük dil ve telaffuz:** Kalıp-diyalog aktarımı, shadowing ve A/B ses kaydı. Ortak kelime/yapı bilgisini kullanır.
5. **Diğer becerilerin yeni temele bağlanması:** Okuma/dinleme/yazı/sohbet/konuşma aynı öğrenme profiline göre içerik seçer.
6. **Haricî platformlar ve insanlarla pratik:** Temel akışın öğrenme ve kullanım kalitesi doğrulandıktan sonra.

İlk pilotun kabul örnekleri:

- play için doğal spor ve müzik eşleşmeleri gösterilir; hangi anlamların çalışıldığı bellidir.
- she gibi işlev sözcüğü bağımsız fiil alıştırmasına zorlanmadan uygun bağlamla öğretilebilir.
- A2 hedef için seçilen destek içeriği onaysız ileri düzey sözcük/yapı taşımaz.
- Kullanıcı be used to bilmiyorsa sıradan bir fiil çalışması engellenmez; basit örnek seçilir.
- Gösterilen model dışındaki geçerli ifade biçimleri yanlış sayılmaz.
- Tek oturumdaki tekrar sayısı kalıcı öğrenme diye sunulmaz; gecikmeli uygun görevle kontrol edilir.
- Aynı paket yeniden eklenince çoğalmaz, devre dışı bırakılınca geçmiş silinmez.
- Yeni modelin önerdiği örnek doğrulanamazsa öğrenciye zor/hatalı içerik zorlanmaz.

## 16. Bu turda yapılan gerçek değişiklik ve doğrulama

Uygulamada yalnız Türkçe kelime türü yazımı Artikül → Artikel olarak düzeltildi. Yazı formatındaki Makale değişmedi; diğer beş dilin karşılıkları zaten doğruydu. Altı locale 629 eşit yaprak anahtar içeriyor. İlgili tasarım rehberine terminoloji notu eklendi.

Frontend production build başarılı; mevcut büyük paket uyarısı var. Backend testleri gerçek DB yerine bellek içi SQLite ve ayrı geçici test klasörüyle çalıştırıldı: 138 geçti, 1 başarısız. Başarısız test `test_review_uses_two_writing_tests_and_advances_from_work_day`; `reviewed_today` boş olduğu için hata veriyor. Kaynakta günlüğün tarih filtresi ile kayıt zamanları ayrıca ele alınmalı; bu turda backend kodu değiştirilmedi. Bu sonuç bir öğrenme motoru kabulü değildir.

Bu belge ve önceki raporun yönlendirme notu analiz çıktılarıdır. Yeni şema, müfredat, kelime oturumu veya ses kayıt özelliği henüz uygulanmadı.
