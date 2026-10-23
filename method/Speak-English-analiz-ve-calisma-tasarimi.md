# Speak English: yöntem analizi ve Lingua çalışma tasarımı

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

Tarih: 3 Ekim 2026. Durum: analiz ve tasarım önerisi; uygulanmış özellik sözleşmesi değildir.

**Tasarım düzeltmesi:** Kullanıcının sonraki açıklamasıyla kelime çalışmasının odağı,
önce kelimeyi doğal eşleşmeleri ve uygun bağlamları içinde sistem tarafından öğretmek
olarak netleşti. Serbest cümle üretimi başlangıç görevi değildir. Yedi yöntemi veya eski
öğretim akışını korumak zorunlu değildir. Aşağıdaki ilk tasarım önerilerinin bu konulardaki
yerini `Kelime-kalip-ve-mufredat-tasarimi.md` belgesindeki değerlendirme alır; PDF bulguları
ve sayfa referansları geçerliliğini korur.

Kaynak: `method/Speak English.pdf`, Shezik Ali Sibtain / Ali Hoca İstanbul, 41 PDF sayfası. Sayfa numaraları kapağı 1 sayarak verilmiştir. Bütün sayfalar metin ve görsel olarak incelendi. Özellikle 2–3. sayfalardaki öneriler görüntü olarak gömülüydü; metin çıkarımı bunları almıyordu. Kaynak PDF değiştirilmedi.

Lingua karşılaştırması mevcut, değişiklikler içeren çalışma ağacındaki kod üzerinden yapıldı. Uygulama kodu ve gerçek veritabanı değiştirilmedi. Bu çalışma yeni bir tarayıcı, mikrofon, sağlayıcı veya öğrenme-etkililiği testi değildir; eski test sonuçları güncel doğrulama olarak kullanılmadı.

## 1. Ana değerlendirme

Kullanıcının anlattığı yöntem belgede açıkça vardır: aynı fiili farklı zamanlarda ve olumlu/olumsuz/soru biçimlerinde kullanmak, ardından nesne, yer, kişi, zaman ve tarz bilgileri eklemek. En doğrudan kaynaklar s. 6–10, 12, 14, 16, 18'dir. S. 31–41 özne çeşitliliğini genişletir. Ancak bütün şahısları, bütün çekimleri, tekrar günlerini ve başarı ölçütlerini birleştiren eksiksiz bir alıştırma programı verilmez. Bu programı Lingua için ayrıca tasarlamak gerekir.

Belge bir konuşma çalışma rehberidir. Öğretmenin Türkçeyi şahsen hangi sıra ve sürede öğrendiğini belgeleyen bir araştırma veya öğrenme günlüğü değildir. Kullanıcının hocasından duyduğu anlatımla kitapta doğrudan bulunan bilgiler ayrı tutulmalıdır.

Lingua'nın güçlü tarafı kalıcı oturum, kelime/konu defteri, tekrar takvimi ve pratik altyapısıdır. Temel eksik, kelimeyi tanıma ve hatırlamadan başlayıp yeni bağlamda bağımsız kullanıma kadar ilerleyen, yedi yöntemin ortak kullanacağı bir öğrenme döngüsüdür. Öneri, yedi giriş noktasını korumak; özellikle kelime ve dil bilgisi alıştırmalarının iç akışını yeniden tasarlamaktır.

## 2. PDF'deki bütün yöntemlerin dökümü

| Sayfa | Yöntem veya içerik | Öğrenme işlevi | Lingua için değerlendirme |
|---|---|---|---|
| 2 | Günlük kelimeler, selamlaşmalar, tanışmalar ve temel gramerle başlama | İlk aşamada kullanılabilir dil sağlama | Seviyeye ve kullanıcının ihtiyacına göre küçük, işlevsel hedefler seçilmeli. |
| 2 | Film, video ve podcast dinleme; telaffuz ve doğal ifadelere dikkat | Dilin ses ve kullanım örüntülerine maruz kalma | Anlaşılabilir kısa parçalar, anlam sorusu ve tekrar dinleme ile somutlaştırılmalı. Salt süre bir başarı ölçütü olmamalı. |
| 2 | Önce altyazısız, ardından altyazılı dinleme | İlk anlamayı destekli anlamayla karşılaştırma | Transkriptsiz ilk deneme, sonra destek, ardından yeniden desteksiz deneme önerilir. Çok zor gelen başlangıç düzeylerinde destek erken açılabilmeli. |
| 2 | Her gün sesli tekrar; konuşmacının ardından söyleme | İşitsel biçim ile üretimi ilişkilendirme | Dinle-duraklat-tekrarla vardır; teknik anlamda eşzamanlı shadowing için ayrıntılı protokol verilmemiştir. |
| 2, 11–12 | Doldurucular ve doğal ifadeler | Düşünme zamanı, söylem düzenleme, tutum bildirme | Hepsini tek tür kabul etmemek gerekir: tereddüt sesi, düzeltme, konu değiştirme ve görüş bildirme farklı işlevlerdir. |
| 2 | İnsanlarla pratik, dil değişimi grupları, arkadaşlarla konuşma | Karşılıklı iletişim ve beklenmedik yanıtlarla baş etme | AI provası yararlı bir hazırlık olabilir; gerçek insanla iletişimin tamamına eşdeğer sayılmamalı. Uygulama dışı küçük görevler isteğe bağlı eklenebilir. |
| 2 | İngilizce düşünmeye çalışma | Anlamdan hedef dil ifadesine daha doğrudan erişim | “Türkçe düşünme” yasağı yerine görsel/durumdan kısa cevap, giderek azalan çeviri desteği tasarlanmalı. |
| 3 | Konuşmayı kaydetme, dinleme, hata fark etme | Kendi üretimini inceleme | Kayıt-dinleme-yeniden deneme döngüsü gerekir. Metin transkripti ses kaydının yerini tutmaz. |
| 3 | Sabır ve her gün 10–15 dakika çalışma | Sürdürülebilir alışkanlık | Süre, uygulanabilir başlangıç önerisidir; belli sürede akıcılık garantisi değildir. Yedi modu her gün bitirme zorunluluğuna çevrilmemeli. |
| 5 | Eylem, zaman ve olumlu/olumsuz/soru niyetini belirleme | Cümle kurmadan önce anlam ve yapı kararı | Özne ve bağlamla tamamlanmalı. “I am tired” gibi eylem bildirmeyen yüklemleri de kapsamalı. |
| 6–9 | Aynı fiili farklı yapılarda kullanma; fiili değiştirip yapıyı koruma | Çekim, yardımcı fiil ve cümle dönüşümü | Kitabın merkezindeki aktarılabilir yöntem. Önce bir değişken, sonra bilinen değişkenlerin karışımı çalışılmalı. |
| 10 | Düzenli/düzensiz fiil biçimleri | Zaman yapılarında gerekli biçime erişim | Biçimler anlamlı cümle içinde hatırlatılmalı; listedeki hatalar düzeltilmeden içerik kaynağı yapılmamalı. |
| 10, 12, 14, 16, 18 | “Ne, nerede, kiminle, ne zaman, nasıl?” ile genişletme | Kısa çekirdek cümleden bağlamlı anlatıma geçme | Nesne ile yer/zaman bilgisi ayrılmalı. Her fiile bütün alanlar zorla eklenmemeli. |
| 12 | Yapı, ek bilgi, doğal ifade ve karşı soru ile konuşma kurma | Tek cümleden karşılıklı iletişime geçme | Sohbette yanıtı genişletme, gerekçe ekleme ve karşı soru hedeflerine çevrilebilir. |
| 12 | Bir konu hakkında birden fazla bağlantılı cümle kurma | Görüş, karşıtlık ve gerekçe oluşturma | Yazı ve konuşmada “iddia + gerekçe + örnek” gibi küçük görevlerle uygulanmalı. |
| 14, 16, 18 | Zamanın kullanım amacı ve zaman ifadeleri | Biçim ile anlamı ilişkilendirme | “Yesterday görürsen şu zamanı seç” kısayolu ile sınırlanmamalı; olayın tamamlanması, alışkanlık, plan gibi anlamlar sorulmalı. |
| 20, 22, 24–25 | Used to / be used to / get used to karşılaştırması ve hafıza ipucu | Benzer görünen yapıların anlamını ayırma | Karşılaştırmalı örnek + anlam seçimi + kendi cümlesi sırası uygun. Hafıza ipucu bütün kullanımları açıklayan kural değildir. |
| 27–29 | Kafede rol yapma; hedef, roller, örnek diyalog ve sözlük | İşlevsel dil, sıra alma ve bağlam içinde kelime öğrenme | Metinli prova → rol değişimi → metinsiz görev → yeni durumla aktarım. |
| 31–41 | Farklı özne türleri; basit, karmaşık, ileri örnekler | Özne çeşitliliği ve daha zengin cümle kurma | Başlangıçta şahıs/isim değişimi; daha sonra öbek ve yan cümleler. İçerikteki sınıflandırma ve örnek hataları giderilmeli. |

Özne bölümü on yapıyı kapsar: isim/isim öbeği, özel isim, zamir, birleşik özne, özne görevli yan cümle, boş özne it/there, -ing yapısı, to-infinitive, topluluk ismi ve belgisiz zamir. Bunlar birbirinden tamamen bağımsız ve aynı düzeyde on kategori değildir: özel isimler isimlerin, belgisiz zamirler zamirlerin alt türüdür. Pedagojik amaç seçenekleri çoğaltmaktır; yapay bir kategori ezberine dönüşmemelidir.

Belgede ayrıntılı olarak bulunmayanlar: aralıklı tekrar takvimi, ipucusuz hatırlama protokolü, ölçülebilir ustalık ölçütleri, hata temelli görev seçimi, kapsamlı okuma/yazma programı, bağımsız dikte protokolü, otomatik telaffuz değerlendirmesi. Aşağıdaki tasarımda bunlar geçtiğinde Lingua için yeni önerilerdir.

## 3. Cümle çeşitlendirme yönteminin doğru kurulması

### 3.1. Birbirini tamamlayan işlemler

1. Yer değiştirme: yapı aynı kalır, özne/fiil/nesne değişir.
2. Dönüştürme: cümle soru, olumsuz veya başka zaman biçimine geçer.
3. Genişletme: yer, zaman, beraberlik veya neden eklenir.
4. Anlam seçimi: önce durum anlaşılır, ardından uygun yapı seçilir.
5. Kişiselleştirme: öğrenci kendi hayatından doğru bir örnek üretir.
6. Etkileşim: üretilen cümle bir soruya cevap verir veya ortak görevi ilerletir.
7. Gecikmeli yeniden kullanım: aynı bilgi başka gün ve başka durumda yoklanır.

İlk üçü PDF'de çok açık; dördüncü kullanım açıklamalarıyla, beşinci ve altıncı konuşma tavsiyeleriyle destekleniyor. Yedinci için kitapta sistematik bir takvim bulunmuyor.

Burada iki farklı “zaman” vardır: cümlenin zamanı ve çalışmanın yapıldığı gün. Aynı oturumda geçmiş/şimdi/gelecek çalışmak, günlere yayılan aralıklı tekrarın yerine geçmez.

### 3.2. Play için örnek basamaklar

Bunlar analiz için yeni yazılmış örneklerdir; tek oturumda bütün dizinin bitirilmesi önerilmez.

| Görev | Örnek üretim | Gözlenen beceri |
|---|---|---|
| Düzenli yaptığın sporu söyle | I play tennis on Saturdays. | Kelime + alışkanlık |
| Aynı bilgiyi kardeşin için söyle | My sister plays tennis on Saturdays. | Özne-yüklem uyumu |
| Şu anda olanı anlat | They are playing basketball in the park. | Şimdiki süreç |
| Dün gerçekleşen bir olayı anlat | We played football after school yesterday. | Tamamlanmış geçmiş |
| Önceki cevabı olumsuz yap | We didn't play football yesterday. | did sonrası temel biçim |
| Karşındakine sor | Did you play football yesterday? | Soru kurma |
| Geçmişte sürmekte olan olayı anlat | We were playing when it started to rain. | Geçmiş süreç ve bağlam |
| Artık sürmeyen alışkanlığı anlat | We used to play outside every evening. | Geçmiş alışkanlık |
| Önceden ayarlanmış yarınki etkinliği söyle | We're playing basketball at the sports centre tomorrow. | Gelecek düzenlemesi |
| Yeni bir durumda davet et | Would you like to play tennis with us? | İletişimsel aktarım |

“Yarın basketbol oynayacağız” her bağlamda zorunlu olarak will değildir. Planın türüne göre going to veya present continuous uygun olabilir. Bağlam açık değilse geçerli alternatifler kabul edilmelidir. [British Council: future forms](https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2/future-forms-will-be-going-present-continuous)

Türkçedeki “oynardım” da tek bir İngilizce biçime sabitlenmemelidir; geçmiş alışkanlık, koşullu anlam ve anlatı bağlamı farklı yapılar doğurabilir. Alıştırma, belirsiz Türkçe ekten tek doğru İngilizce cevap çıkarmaya çalışmamalıdır.

### 3.3. Neden bütün kombinasyonları ezberletmemeliyiz?

Yeni kelime, bilinmeyen gramer, yeni nesne, yeni edat ve hız baskısı aynı görevde birikirse başarısızlığın nedeni belirsizleşir. İlk aşamada bilinen kelimelerle yeni yapı; başka bir aşamada bilinen yapıyla yeni kelime çalışılmalı. Temel doğruluk oluşunca bilinen yapılar karıştırılmalı.

Aynı cümleyi ekrandan on kez okumak üretim kanıtı değildir. Örnek incelendikten sonra gizlenmeli, öğrenci bir durumdan hareketle üretmeli, düzeltmeden sonra farklı örnekte tekrar denemelidir. Kendi yazdığı cümlenin aynısını kopyalayabilmesi de yeni bağlama aktarım sayılmamalıdır.

Her sözcük fiil gibi çalıştırılmaz. İsimlerde sayılabilirlik/artikel/eşdizim; sıfatlarda isimle kullanım, derece ve uygun tamamlayıcı; edatlarda anlamlı ilişki; kalıplarda iletişimsel işlev seçilir. İngilizce V1/V2/V3 mantığı diğer kurs dillerine doğrudan uygulanmamalıdır.

## 4. Kaynağın düzeltilmesi gereken noktaları

| Sayfa | Bulgu | Doğru yorum veya düzeltme |
|---|---|---|
| 9 | Past simple soru başlığında `did + you + verb 2` yazıyor; altındaki örneklerde temel biçim kullanılıyor. | Başlık `did + özne + V1` olmalı. [Cambridge: past simple](https://dictionary.cambridge.org/grammar/british-grammar/past-simple) |
| 10 | Run iki kez listelenmiş; bir satırda V3 ran. | Doğru dizi run–ran–run. [Cambridge: run](https://dictionary.cambridge.org/dictionary/english/run) |
| 24 | Get used to sayfasında, used to için yazılmış “şimdiki alışkanlıklarda kullanma” uyarısı tekrar edilmiş. | Burada yanıltıcıdır; getting used to güncel alışma sürecini anlatabilir. [Cambridge: used to](https://dictionary.cambridge.org/grammar/british-grammar/used-to%C2%A0) |
| 24–25 | Get used to sürekli “henüz alışmadın” şeklinde özetleniyor. | Bu, getting used to için iyi bir başlangıç ipucudur; got used to alışmanın gerçekleştiğini de anlatır. |
| 7 | Gramer ile fiilin ilgisiz olduğu genellemesi var. | Bazı zaman kalıpları fiiller arasında taşınır; fakat fiillerin nesne ve tamamlayıcı seçimleri değişir. want to do / enjoy doing gibi örnekler birlikte öğretilmeli. [Cambridge: verb patterns](https://dictionary.cambridge.org/us/grammar/british-grammar/infinitive-or-verb-ing) |
| 6–9 | Tablolar ağırlıkla I ve you üzerinden. | Tüm şahıslar için doğrudan kopyalanamaz; he/she/it, does, has, is, was/were ayrı kontrol edilmelidir. |
| 16 | Past simple geçmiş alışkanlıkların artık yapılmadığı şeklinde sunuluyor. | Past simple tek başına bugün devam etmediğini zorunlu kılmaz; used to karşılaştırması daha belirgindir. |
| 35 | It/there sonrasında gerçek öznenin her zaman geleceği söyleniyor. | Hava durumu bildiren “It is raining” gibi örneklerde sonradan gelen gerçek özne yoktur. [Cambridge: subjects](https://dictionary.cambridge.org/grammar/british-grammar/subjects) |
| 38 | Gerund bölümünde isim öbeği bölümünden kalan “Subject Forms” ve örnekler var. | İlgili örnekler -ing ile başlayan özne yapılarıyla değiştirilmelidir. |
| 31–41 | “Best Use” etiketleri bazı özne türlerini akademik, felsefi veya resmî alanlara fazla dar bağlıyor. | Bu yapılar günlük dilde de kullanılabilir; bunlar kullanım yasağı veya seviye kanıtı sayılmamalı. |
| 29 | Seat tek başına “oturmak” diye verilmiş. | Diyalogdaki have a seat kalıbı bütün olarak öğrenilmeli; isim anlamı ve fiil kullanımı karıştırılmamalı. |
| 14, 25 | Bazı zaman ifadesi örnekleri üst üste; karşılaştırma tablosundaki örnekler kırpılmış. | Görsel kontrolle eksikler tamamlanmadan otomatik içerik aktarımı yapılmamalı. |

Bu hatalar cümle kurma yaklaşımını değersiz kılmaz. Fakat PDF'nin otomatik olarak doğru cevap bankasına dönüştürülmesini engeller. Öğretim fikri ile örneklerin doğruluğu ayrı değerlendirilmelidir.

“İngilizce düşün” hedefi kısa durum görevlerine dönüştürülmeli; başlangıçta ana dil desteği tamamen kaldırılmamalı. Doldurucu ifadelerin sayısı başarı puanı olmamalı. Kayıttan öz değerlendirmede de kullanıcıdan bütün hataları tek başına teşhis etmesi beklenmemeli; bir hedef ve karşılaştırılabilir örnek sağlanmalı.

## 5. Araştırmayla desteklenen kısım ve sınırlar

Nation'ın dört alan çerçevesi anlam odaklı girdi, anlam odaklı çıktı, dil biçimine odaklanan çalışma ve akıcılık geliştirme arasında denge önerir. Bu, Lingua'yı yalnız çekim alıştırmasına indirgememek için yararlı bir tasarım çerçevesidir; her küçük oturuma değişmez yüzdeler dayatmak gerekmez. [Nation, The Four Strands](https://www.tandfonline.com/doi/abs/10.2167/illt039.0)

Yanagisawa'nın 18 üniversite öğrencisi ve 24 yapay sözcükle yaptığı deneyde, sözcük biçimini hatırlama çalışması üretim testinde diğer koşullardan daha başarılıydı. Bu, tanıma ile üretimi ayrı ölçmek için destek sağlar; doğal konuşma akıcılığının veya bu PDF'nin etkililiğinin doğrudan kanıtı değildir. [Özgün araştırma](https://www.jstage.jst.go.jp/article/katejournal/30/0/30_11/_article/-char/en)

Karatas ve çalışma arkadaşlarının Türkçe ana dilli İngilizce öğrencileriyle araştırmasında, aralıklı hatırlama ve geri bildirim içeren birleşik düzenin yararları bulundu. Analiz 36 katılımcıya dayanır; son eğitimden 1 ve 11 gün sonra ölçüm yapılmıştır. Bileşenler birlikte değiştirildiği için her birinin katkısı ayrıştırılamaz; Lingua'nın belirli 1/3/7/14/30 takvimini doğrulamaz. [Özgün araştırma](https://journals.sagepub.com/doi/10.1177/13621688211053525)

Tasarım çıkarımı: hatırlama, anlamlı üretim, geri bildirim ve gecikmeli yeni görev birlikte kullanılmalı. Bu analizin önerdiği yedi mod tasarımı henüz öğrenciler üzerinde değerlendirilmiş bir program değildir.

## 6. Mevcut Lingua: kaynak koddan doğrulanan durum

| Alan | Mevcut davranış | Pedagojik boşluk |
|---|---|---|
| Kelime öğrenme | Tanıtım, seçim ve yazma; mevcut örnek cümlede kelime maskelenebiliyor. | Yeni cümle üretme, özne/zaman değiştirme ve anlam hedefini gerçekleştirme görevi yok. |
| Kelime tekrarı | Anlamdan ve kayıtlı örnekten kelimeyi hatırlama; kalıcı sonuç ve kullanıcı takvim kararı. | Aynı örneğin hatırlanması ile yeni bağlamda kullanım ayrılmıyor. |
| Dil bilgisi | Program oturumunda anlatım ve dört çoktan seçmeli soru; tekrar için yeni örnek isteniyor. | Serbest dönüşüm/üretim yok. İlk öğrenmede tüm seçeneklerin doğruluğu gerekiyor; bu üretim ustalığını göstermiyor. |
| Okuma | 150–250 kelimelik metin ve dört kavrama sorusu isteniyor. | Aynı uzunluk A1–C2 için varsayılıyor; yapı fark etme, yeniden anlatma ve hedefli aktarım aşamaları yok. |
| Dinleme | Aynı materyal yaklaşımı, TTS ses, hız seçimi ve açılır transkript. | Parça bazlı tekrar, dikte, kaydet-karşılaştır ve yeniden anlatma döngüsü yok. |
| Yazı atölyesi | Görev, metin değerlendirme, en fazla üç öncelik isteği ve son on sürüm. | Cümleden paragrafa basamaklanma ve öğrencinin düzeltmeyi uyguladığını doğrulayan sistematik tur yok. |
| Sohbet | Serbest diyalog; küçük/büyük hata ve iyi kullanım notları. | Görev başarısı, rol hedefi ve önceki hatayı yeni bağlamda yeniden deneme izlenmiyor. |
| Konuşma | Gerçek zamanlı ses gönderme/oynatma ve kullanıcı/bot transkriptleri için kod var. | Kullanıcının ses kaydını saklayıp yeniden dinleme akışı yok; metin temelli değerlendirme telaffuz değerlendirmesi değildir. |

Kaynak kod dayanakları:

- `backend/app/crud/learning_session.py:141`: yazılan yanıtı kelime/yüzey biçimiyle karşılaştıran değerlendirici.
- `backend/app/crud/learning_session.py:196`: İngilizce biçim adaylarını basit ek kurallarıyla üretme.
- `backend/app/crud/learning_session.py:250`: kayıtlı tek örneği maskeleyen görev.
- `backend/app/crud/review_session.py:110`: tekrarın kayıtlı örneği kullanması.
- `backend/app/crud/topic_study.py:102`: anlatım + seçenekli dört soru üretimi.
- `backend/app/crud/practice.py:119`: kelime/konu seçimi; rastgele en çok 20 kelime ve 5 konu, yalnız reviewing/learned kayıtlar.
- `backend/app/crud/practice.py:139`: otomatik seviye seçili kelimelerin en sık seviyesi; boşta A2. Seviye tespit testi değil.
- `backend/app/crud/practice.py:221`: okuma/dinleme için ortak uzunluk ve soru talebi.
- `backend/app/crud/practice.py:231`: yazı değerlendirmesi; `:256` sürüm kaydı.
- `backend/app/schemas/practice.py:49`: soru şeması yalnız çoktan seçmeli.
- `backend/app/schemas/practice.py:74`: geri bildirim şemasında özet/güçlü yönler/iyileştirmeler/örnek revizyon var; ayrı ölçüt alanları yok.
- `frontend/src/pages/PracticePage.tsx:194`: ses, hız, transkript ve soru akışı.
- `frontend/src/components/LivePractice.tsx:41`: mikrofon erişimi; `:61` canlı bağlantı; `:104` ses gönderimi.
- `backend/app/services/schedule.py:4`: mevcut tekrar aralıkları.

Ek teknik sonuçlar:

1. Otomatik seçim öğrenme ihtiyacına göre sıralanmıyor; rastgele seçim, yakın zamanda hata yapılan hedefe öncelik vermiyor.
2. Learning durumundaki kelimeler serbest modların defter kaynağına alınmıyor. Yeni öğrenilen kelimeyi hemen kontrollü kullanmak için ayrıca bir destekli çalışma yolu gerekli; mevcut serbest seçim kuralını sessizce genişletmek doğru olmaz.
3. Temel ek üretimi gerçek çekim sözlüğü değildir: örneğin go–went veya eat–ate ilişkisini bu fonksiyon üretmez. Bazı düzenli ek adayları da gerçek sözcük biçimi olmayabilir. Yeni cümle motoru bu fonksiyona dilbilgisi doğrulayıcısı gibi dayanmamalı.
4. Practice oturumunu bitirme eylemi tek başına pedagojik başarı kontrolü yapmaz. “Tamamlandı” bir etkinlik durumu olarak yorumlanmalı.
5. Modlar arasında materyal taşıma altyapısı var; hedef, yardım düzeyi, hata ve kullanım kanıtlarını taşıyan ortak pedagojik bağ henüz yok.
6. Eski 00/06/07 rehberlerindeki bazı davranışlar 09/10 ile geçersizleşmiş. Uygulamaya geçilirse rehberler de birlikte tutarlılaştırılmalı.

## 7. Yedi çalışma yönteminin önerilen revizyonu

### 7.1. Kelime çalışması: hatırlamadan kullanıma

Amaç: belirli bir anlamdaki kelimeyi hatırlamak, uygun kalıpta kullanmak, sonra yeni duruma taşımak.

Akış: anlamı ve doğal örneği gör → örnek gizliyken hatırla → kontrollü cümle kur → bir özelliği değiştir → kişisel örnek üret → ileride yeni bağlamda tekrar kullan.

Örnek: play kelimesinin spor/oyun anlamı seçilir. Önce futbol, sonra tenis, sonra geçmişteki bir etkinlik çalışılır. “Bir rol oynamak” anlamı ilk oturuma karıştırılmaz. Fiil dışındaki sözcükler kendi kullanım tipine göre çalışır.

Korunacaklar: defter verisi, kalıcı oturum, mevcut tekrar tarihleri, yazım hatası ile yanlış yanıt ayrımı. Yenilenecekler: tek örnek bağımlılığı ve üretim görevi olmayan öğrenme merdiveni. Kelimeyi hatırlayamama ile gramer hatası ayrı kaydedilmeli.

Başarı kanıtı: ipucusuz hatırlama ve daha önce gösterilmeyen bir durumda anlaşılır kullanım. Hedef cümleyi ezberlemek veya modelden kopyalamak yeterli sayılmamalı.

### 7.2. Dil bilgisi: cümle kurma laboratuvarı

Amaç: kuralı tanımak, anlamına göre seçmek ve bağımsız uygulamak.

Akış: kısa anlam karşılaştırması → bir kontrollü örnek → olumlu/olumsuz/soru dönüşümü → özne değişimi → duruma uygun yapı seçimi → kendi cümlesi → gecikmeli karışık görev.

İki bağlantılı başlangıç noktası olmalı: kelime çalışmasında kelime sabitken bilinen yapılar değişir; dil bilgisinde yapı sabitken bilinen kelimeler değişir. Aynı görev motoru iki ekrana hizmet edebilir.

Used to grubunda yalnız doğru biçimi seçmek yetmez: eskiden yapılan şey, alışık olunan durum ve alışma süreci üç ayrı durumdan üretilmeli. İlk etapta bütün zamanlar aynı oturuma yüklenmemeli.

Başarı kanıtı: anlam ayrımı + yeni cümlede doğru kullanım. Mevcut çoktan seçmeli sorular kısa kontrol olarak kalabilir; ana çalışma bunlarla sınırlı kalmamalı.

### 7.3. Okuma: anlama, fark etme, yeniden anlatma

Amaç: anlaşılabilir metni anlamak ve seçilmiş ifadelerin bağlamını fark etmek.

Akış: anlam için oku → ana fikir/kanıt sorusu → isteğe bağlı ikinci okumada 2–3 hedef kullanımı incele → metin gizliyken kısa yeniden anlatım → bir ifadeyi kendi hayatına aktar.

Başlangıçta metindeki bütün hedefler renkli gösterilmemeli; ilk okuma anlamı izlesin. Her okuma ayrıntılı analize dönüşmemeli; daha uzun ve rahat okumaya da ayrı seçenek bırakılmalı. Uzunluk ve söz varlığı göreve/seviyeye göre değişmeli.

Başarı kanıtı: ana mesajı anlama ve kaynak anlamını bozmadan yeniden anlatma. Bir hedef kelimeyi kullanmadı diye doğru özeti yanlış saymamak gerekir; kavrama ve hedefli üretim ayrı sonuçlardır.

### 7.4. Dinleme: destek giderek azalırken anlama

Amaç: metni görmeden anlamak, ses ile biçimi eşleştirmek ve kısa üretime geçmek.

Akış: transkriptsiz kısa parça → genel anlam cevabı → seçilen bölümü tekrar dinleme → gerektiğinde transkript → bir kısa bölümde dikte veya dinle-tekrarla → tekrar transkriptsiz dinleme → tek cümlelik özet.

Dikte ve bölüm tekrarları PDF'de ayrıntılı program olarak yoktur; Lingua için öneridir. Anlamadığı uzun sesi sürekli tekrar ettirmek yerine parçanın zorluğu azaltılmalı. TTS alıştırma için kullanılabilir; zamanla kullanıcının sağladığı uygun doğal ses kayıtları da ayrı kaynak olarak desteklenebilir.

Başarı kanıtı: ilk ve destek sonrası anlamayı ayrı kaydetmek. Dikte yazım hatası dinlediğini anlamadığı şeklinde otomatik yorumlanmamalı. TTS ile başarı bütün konuşmacıları anlayabildiğini kanıtlamaz.

### 7.5. Yazı atölyesi: cümle, paragraf, düzeltme

Amaç: hedef dilde anlamlı metin üretmek ve geri bildirimi kendi revizyonuna dönüştürmek.

Akış: seviyeye uygun görev → kısa plan/çekirdek cümleler → taslak → en fazla 1–3 hedefli düzeltme → öğrencinin revizyonu → aynı hatayı yeni kısa örnekte deneme.

A1 için birkaç günlük cümle yeterli olabilir; B1 için bağlantılı paragraf, ileride görüş veya mektup çalışılabilir. Mevcut günlük/mektup/makale/görüş seçenekleri korunur. AI'ın yazdığı tam revizyon ilk anda açılmamalı; önce öğrenciye düzeltme alanı verilmeli.

PDF'nin özne çeşitlendirmesi burada değerlidir: sürekli I ile başlayan metne uygun yerde farklı özne eklemek. Ancak sırf çeşitlilik için gereksiz karmaşıklık veya anlamsız cümle kurulması teşvik edilmemeli.

Başarı kanıtı: iletişim amacını gerçekleştirme ve seçilen hatayı kendi revizyonunda düzeltme. Yazı değerlendirme isteğinde ölçütler bulunması, ayrı güvenilir ölçüt puanlarının zaten uygulandığı anlamına gelmez.

### 7.6. Sohbet: karşılıklı görevi tamamlama

Amaç: yanıt verme, karşı soru sorma, açıklama isteme ve bir iletişim hedefini tamamlama.

Akış: açık görev ve roller → kısa konuşma → gerektiğinde küçük ipucu → görev sonunda kısa geri bildirim → aynı işlevin değişmiş senaryoda yeniden denenmesi. Serbest sohbet seçeneği de kalmalı.

Örnek görev: arkadaşınla hafta sonu spor planı yap; gün/saat/yer üzerinde anlaş. AI yalnız soru soran öğretmen olarak kalmasın, kendisinin de tercihi ve kısıtı olsun. Öğrenci bilgi istemek ve uzlaşmak zorunda kalsın.

Düzeltme modu seçilebilir: öğrenme modunda yakın geri bildirim; akıcılık modunda konuşma sonu geri bildirim. Anlamı bozan bir hata olduğunda doğal açıklama isteği kullanılabilir. Filler sayısı veya mesaj sayısı başarı ölçütü değildir.

Başarı kanıtı: ortak görevin tamamlanması ve hedef ifadenin öğrenci tarafından kullanılması. Botun kelimeyi kullanması öğrenci üretimi sayılmamalı.

### 7.7. Konuşma: sesli prova, görev ve yeniden deneme

Amaç: sesi algılamak, anlaşılır üretmek ve hazırlıksız kısa karşılık vermek.

Üç seçenek: kısa cümle provası; yönlendirilmiş rol oyunu; serbest konuşma. Kullanıcı her seferinde üçünü de yapmak zorunda kalmamalı.

Önerilen prova: modeli dinle → durdurup söyle → açık onayla kendi kısa kaydını al → dinle → tek hedefi düzelt → yeniden söyle. Rol oyununda PDF'nin kafe örneği önce metin desteğiyle, sonra yeni sipariş veya yanlış gelen ürün gibi değişiklikle çalışılabilir.

Mevcut canlı ses bağlantısı ve transkript altyapısı korunabilir. Kayıt, oynatma, saklama süresi ve silme ayrı tasarlanmalıdır. Mikrofon açık kullanıcı eylemiyle başlar. Cihazda ses/echo/kesinti testi ayrıca gerekir.

Başarı kanıtı: görevi sesli gerçekleştirme, anlaşılabilirlik için elde bulunan kanıt ve kullanıcının karşılaştırmalı değerlendirmesi. Transkriptteki gramer, telaffuz puanı gibi sunulmamalı; ASR hatası kullanıcının dil hatası olarak kesinleştirilmemeli. Hız tek hedef olmamalı.

## 8. Yedi yöntemin ortak öğrenme döngüsü

Önerilen döngü: anlamı kavra → destekli üret → desteği azalt → yeni bağlamda kullan → hedefli geri bildirim al → gecikmeli tekrar yap.

Bu, bütün kullanıcıların her gün yedi ekrandan geçmesi gerektiği anlamına gelmez. Kullanıcı bağımsız bir mod açabilmeli; isterse aynı kelime/konu hedefi başka moda aktarılabilmeli. Bir okuma sonrası zorunlu sohbet kilidi koyulmamalı.

Ortak kayıtlar en az şunları ayırmalı:

- Hedef kelime ve seçilen anlam, ilgili gramer veya iletişim işlevi.
- Görevin koşulu: özne, yapı, zaman bağlamı, rol ve kaynak.
- Yardım düzeyi: örnek görünür, ipucu kullanıldı, bağımsız üretim.
- İlk yanıt, düzeltme sonrası yanıt ve gösterilmeyen yeni görevde yanıt.
- Kelime, çekim, söz dizimi, bağlam, görev başarısı gibi hata/sonuç türleri.
- Metin, ses veya transkript gibi kanıtın türü ve ölçüm sınırı.
- Son çalışma tarihi ve sonraki öneri; aynı denemenin iki kez sayılmaması.

Kullanıcıya bütün bu alanları form olarak doldurtmak gerekmez. Arayüz “Kelimeyi hatırladın; geçmiş zaman sorusunda bir kez daha çalışalım” gibi sade bir sonuç göstermeli.

“Oturum bitti”, “anlamı hatırladı”, “ipucuyla kullandı”, “bağımsız kullandı” ve “yeni bağlama taşıdı” ayrı kavramlardır. Bunları tek bir learned rozeti içine sıkıştırmak yanıltıcı olur. Mevcut yaşam döngüsü korunup beceri kanıtları ayrı eklenebilir. Learned, sonsuza kadar unutmayacağı anlamına gelmez; bakım çalışması ileride ayrı ve isteğe bağlı bir seçenek olabilir.

SRS'nin mevcut başarı gününden hesaplanan +1/+3/+7/+14/+30 aralıklarını bu analiz yüzünden hemen değiştirmek gerekmiyor. Öncelikli değişiklik tekrarın içeriği: hep aynı örnek yerine bazen yeni cümle, bazen anlam ayrımı, bazen kısa gerçek görev. Yedi modda ayrı tarih hesaplayan yedi takvim kurulmamalı; bir çalışma başka modu kendiliğinden tamamlanmış saymamalı.

## 9. Kısa günlük kullanım örneği

Bu süreler ürün denemesi için başlangıç varsayımıdır; bilimsel optimum veya ilerleme garantisi değildir.

15 dakikalık bir gün: 3 dakika günü gelen birkaç hatırlama; 5 dakika bir fiil ve bilinen iki yapıyla cümle üretimi; 4 dakika kısa okuma veya dinleme; 3 dakika küçük yazılı ya da sesli görev ve tek düzeltme.

Örnek tema: hafta sonu spor. Bugün geçmişte yapılan etkinliği anlatma, sonraki gün plan yapma, başka gün arkadaşına soru sorma. Ortak kelimeler bağ kurar; her gün aynı metni yeniden yazmak gerekmez. Günlük dört aşamalı mevcut plana ek olarak bunu zorunlu beşinci program yığınına dönüştürmemek gerekir; günlük kapasiteye göre öneri ve bağımsız erişim korunmalı.

## 10. Uygulama sırası ve kabul ölçütleri

### Aşama 1: Kelime ve dil bilgisinin ortak üretim motoru

Dar bir İngilizce kapsamıyla başla: birkaç yaygın fiil, kullanıcı tarafından bilinen iki yapı, özne değişimi, olumsuz/soru dönüşümü, bir yeni durum. Kontrollü görevlerde doğrulanmış içerik ve belirli kabul kuralları; açık üretimde geçerli alternatifleri kabul eden açıklamalı değerlendirme kullan.

Başarısız AI çağrısı yanlış cevap veya öğrenme başarısızlığı sayılmamalı. Belirsiz değerlendirmede takvim otomatik ilerletilmemeli veya geri alınmamalı. Seçilen model korunmalı; otomatik model geçişi eklenmemeli. Bütün açık uçlu cümleler basit metin eşitliğiyle puanlanmamalı.

Kabul: örneği kopyalayarak geçilemiyor; alternatif doğru cümleler kabul ediliyor; kelime hatası ile gramer hatası ayrılıyor; ilk yanıt ve ipucu kaydı korunuyor; yenilemede görev değişmiyor.

### Aşama 2: Okuma, dinleme ve yazı bağlantısı

Hedefleri başka moda taşı, seviyeye göre materyal zorluğunu ayarla, yazı revizyon turunu kur. Her hedef sözcüğü aynı metne zorla doldurmak yerine küçük ve doğal bir alt küme kullan.

Kabul: geçişte aynı kurs ve hedefler korunuyor; öğrencinin okuması ile üretimi ayrı kaydediliyor; transkript kullanımı biliniyor; metin/oturum kaybolmuyor; kullanıcı serbest çalışmayı sürdürebiliyor.

### Aşama 3: Görevli sohbet ve konuşma

Roller, görev başarısı ve geri bildirim zamanı ekle. Ardından açık kullanıcı eylemiyle kısa kayıt-dinleme-yeniden deneme döngüsü uygula.

Kabul: karşılıklı iletişim görevi tamamlanabiliyor; bot yanıtı öğrenci başarısı sayılmıyor; mikrofon başlat/durdur/ayrıl davranışı cihazda doğrulanıyor; kayıt silinebiliyor; yalnız transkriptten telaffuz puanı üretilmiyor.

### Aşama 4: Hata temelli seçme ve öğrenme değerlendirmesi

Rastgele seçime yakın zamanda zorlanılan hedef, uzun süredir çalışılmayan hedef ve kullanıcının seçimi gibi ölçütler ekle. Oturum içinde çalışılan cümlenin farklı sürümleri değerlendirme havuzuna sızmasın.

Küçük bir ürün denemesinde aynı süreyle çalışılan karşılaştırılabilir hedefler kullan; ertesi gün ve bir hafta sonra daha önce gösterilmeyen görevler ver. Doğruluk, ipucu ihtiyacı, görevi tamamlama ve bırakma oranını izle. Tek kullanıcının kısa denemesi genel bilimsel etkililik kanıtı olarak sunulmamalı.

Tüm geliştirme aşamalarında gerçek SQLite verisi yedek ve kopya üzerinde idempotent geçişle korunmalı. Yeni UI metinleri altı locale'de birlikte güncellenmeli. Backend testleri, frontend build ve değişen akışların uygun kabul kontrolleri geliştirme sırasında çalıştırılmalı. Bu analiz aşamasında çalışma kodu değişmediği için bu kontroller yeniden çalıştırılmadı.

## 11. Karar önerisi

Yedi yöntemin adlarını ve bağımsız erişimini koru. Kelime ve dil bilgisinin iç pedagojisini ortak cümle üretim motoruyla yeniden kur. Okuma/dinlemeyi anlamlı girdiye, yazıyı öğrenci revizyonuna, sohbet/konuşmayı görev ve yeni bağlamda kullanıma bağla. Kalıcı kayıt ve tekrar altyapısını koruyarak ilerle.

İlk teslimat, bütün sistemi yeniden yazmak değil, tek kelime ve iki bilinen yapı üzerinden uçtan uca çalışan küçük bir öğrenme döngüsü olmalı. Başarı ölçütü üretilen soru sayısı değil; öğrencinin daha önce görmediği bir durumda, daha az yardımla, doğru ve anlamlı cümle kurabilmesidir.
