# 13 — Öğrenme, veri güvenliği ve devam sözleşmesi (23 Ekim 2026)

Bu belge 06/07/10 tarihsel motor belgelerinin ve 12 içindeki eski sıfırlama/takvim anlatımlarının önüne geçer. Ana ürün hâlâ kişisel dil defteridir; hazır müfredat dayatmaz.

## Tek tamamlanma kaynağı

Güncel kelime/konu dersleri `services/study.complete` üzerinden durum, takvim ve `study_activities` olayını aynı transaction içinde yazar. Olay anahtarı ders + çalışma denemesi kimliğidir; benzersiz kısıt ve revision karşılaştırması çift tamamlamayı engeller. Günlük öğrenme/tekrar sayıları gün başına benzersiz kalıcı kelime/konu kimliğidir, geçici pratik sayısı tamamlanan oturumdur. Aktivite tarihleri UTC saklanır, yerel güne çevrilir. Kelime/konu `uid` alanı oluşturulurken üretilir, düzenlemede korunur ve yeniden oluşturulan kayıtta değişir. Olay `entry_uid` kullanır; sayısal `entry_id` yalnız tarihsel uyumluluk içindir. Kayıt silinince olayın sayısı korunur; silinmiş içerik ayrıntıda gösterilmez. UUID öncesi olayların sayısal bağlantıları kanıtlanamadığından `legacy:course:kind:id` olarak ayrılır; güncel kayda otomatik bağlanmaz. Eski günlük gruplama korunur; eskiden birleşmiş iki kaydın sayısını geriye dönük tahminle ayırmayız. Kurs silinirse o kursun olayları da silinir.

Eski learned_at ve ReviewEvent verilerinden yalnız kanıtlanabilen geçmiş başlangıçta idempotent aktarılır. Eskiden hiç kaydedilmeyen tekrar/pratik olayları geriye dönük uydurulmaz.

Öğrenme tamamlanınca +1; planlı tekrarlar +3, +7, +14, +30; son +30 tekrarı tamamlanınca learned, next_review_date=null. İleri tarihli ek çalışma takvimi hızlandırmaz. Learned kayda isteğe bağlı çalışma takvim zorunluluğu eklemez.

Tekrarda en az 3 yanlış veya 3 yardım kullanımı varsa tamamlamadan önce normal devam / önceki basamağa dön seçimi sunulur. Cevabı göster de yardım sayılır, doğru ilerleme sayılmaz. +7 basamağından geri dönmek +3 gün planlar. Bu eşik ürün kuralıdır; bilimsel olarak kalibre edilmiş bir hafıza ölçümü değildir. İlk öğrenmede destekle ilerleme korunur. İpucu kullanımı açıldığı anda, aynı soruda bir kez sayılır. Yazma bölümünde ilk denemede ipucusuz doğru sayısı ve yanıt denemeleri ayrı tutulur; kelime dizme bağımsız hatırlama sayılmaz. Eski olaylarda bu ölçümler null kalır. Tamamlanmış ders yeniden açılırken son yazma sorusu önceki sorulardan farklı bir bağlamla üretilir; üretim başarısızsa eski soru yeniymiş gibi sunulmaz. Bu oturum ölçümüdür, bilimsel kalıcılık puanı değildir.

## Ders ve defter değişiklikleri

Defter düzeni yalnız sürükleyerek sıralama ve onaylı silme içerir. Kursun hedef/ana/yardımcı dilleri ve kapak rengi oluşturulduktan sonra değiştirilemez; PATCH yalnız `order_index` kabul eder, diğer alanlar 422 döner. Kelime/konu düzenlemesi sürer. Telaffuz gösterim alanları açık derslere aynı transaction içinde, ilerleme korunarak ve revision artırılarak yansıtılır. Anlam/başlık/seviye ve örnek/tanım değişiklikleri içerik yenileme sözleşmesini izler.

PATCH alanı gönderilmezse değişmez. Opsiyonel metin ve seviye null ile temizlenir. Zorunlu başlık/terim, listeler, durum ve sıra null kabul etmez; listeyi temizlemek için [] gerekir. Var olmayan anlam dili 422 döner. Kelime ve konu YZ formları istek başladıktan sonraki kullanıcı değişikliklerini revision ile izler; değişmiş taslağa geç yanıt uygulanmaz.

Yarım ders açılışta devam eder; Baştan başla ayrı ve onaylı bir işlemdir. Onay tarayıcının `window.confirm` penceresi yerine ortalanmış ortak `ConfirmProvider` / `Modal` üzerinden alınır; iptal ilerlemeyi ve yanıt taslağını korur, onay yalnız mevcut denemeyi sıfırlar. Tamamlanmış dersi yeniden çalışmak yeni deneme kimliği üretir. Aktif alıştırması olan kaydın anlam/başlık/seviye değişiminde 409 study_progress_choice gelir. İstemci ilerlemeyi koru/sıfırla seçimini PATCH ile tekrar gönderir; iptalde taslak kalır. Her iki seçimde içerik yenilenir; eski anlamla çalışma seçeneği yoktur. Yenileme başarısızsa eski içerik sunulmaz, tekrar denenebilir. Koruma, tamamlanmış doğru sayısını ve yardım/yanlış sayısını korur; henüz tamamlanmamış soru güncel içerikten gelir. Çalışma takvimi değişmez. CSV üzerine yazma da aynı geçersizleştirme kuralını uygular.

Üretim sürerken kaynak değişirse eski sonuç yayımlanmaz. Ders aksiyonlarında revision/CAS kullanılır. Düzenleme formlarının kapat, Escape, dış tıklama, iptal, SPA gezinme ve sekme kapatma yolları kirli taslağı korur. Başarılı kaydetme bu uyarıyı gerektirmez.

Cevapta NFKC, harf boyutu ve cümle sonu noktalaması normalleştirilir. Kesme, tire ve aksan korunur. Birebir olmayan yanıt ortak `answer_evaluation.judge` servisine gider. Referans kümesi `tests/fixtures/answer_reference.json`; çevrimdışı test semantik YZ kalitesini kanıtlamaz. `scripts/evaluate_answers.py --live --model MODEL` yalnız açıkça istendiğinde gerçek sağlayıcıyla çalışır; varsayılanı çevrimdışıdır.

## Geçici çalışmalar

Yazı, sohbet, konuşma, shadowing ve telaffuz içeriği işlem belleğinde kalır. Heartbeat 30 saniye, bağlantısız kalma sınırı 30 dakika; backend yeniden başlatması/yenileme/çıkış içerikleri geri getirmez. Uyanınca heartbeat yenilenir, süresi dolmuş oturum açıkça bildirilir. SPA çıkış ve beforeunload uyarıları vardır. Okuma içerikleri yalnız tarayıcı belleğindedir; aynı çıkış sözleşmesi ve mevcut deftere toplama koruması uygulanır.

Geçici çalışma istatistik tercihi varsayılan kapalıdır; 23 Ekim itibarıyla ayarlardaki Veri ve gizlilik kartı ve tercih kontrolü tamamen kaldırılmıştır. Mevcut kayıtlı tercih otomatik değiştirilmez; backend teknik tercih altyapısı korunur. Açılırsa bitirilen bağımsız çalışmada yalnız kurs/tarih/mod/tamamlanma kimliği tutulur; metin, ses veya taslak eklenmez. Okuma `/reading/finish` UUID ile tekrar gönderilebilir, tek olay üretir. Geçici oturumda DB kayıt hatası içeriği silmeden döner. Yazı/sohbet/konuşma/shadowing/telaffuz bitirme işlemi içerik silinmeden önce `completion_receipts` tablosuna içeriksiz teknik makbuz yazar. Makbuz 24 saat yeniden denemeye geçerlidir; backend yeniden başlatılsa da aynı revision ile Bitir aynı içeriksiz sonucu döndürür. Başlangıçta, saatlik bakımda ve yeni tamamlamada süresi dolan makbuzlar temizlenir. Bu teknik makbuz istatistik tercihinden bağımsızdır. Geçici çalışma uyarısı bunu iki kez sayılmayı önleyen, metin/ses içermeyen 24 saatlik onay kaydı olarak açıklar; ayarlarda teknik makbuz açıklaması gösterilmez. Metin/ses/taslak saklanmaz. Kalıcı dinleme geçmişi kendi mevcut sözleşmesini korur. Tercihi kapatmak önceki istatistikleri silmez.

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
