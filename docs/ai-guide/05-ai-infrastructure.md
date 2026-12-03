# 05 — AI yapılandırması ve bağlantı sözleşmesi

Gözden geçirme: 23 Ekim 2026. Veri ve güvenilirlikte [13](13-reliability-contract.md)
önceliklidir. Model katalog adları kod yapılandırmasıdır; hesap erişimi/kota kanıtı değildir.

Lingua, kelime formu önerilerine ek olarak bağımsız okuma, dinleme, dil bilgisi,
mesajlaşma, yazı ve canlı konuşma modlarında AI kullanır. Ayrıntılı oturum sözleşmesi:
[09-practice-studio.md](09-practice-studio.md). Tek kullanıcılı yerel uygulamadır;
kimlik doğrulamasız mevcut API internete açık dağıtım için tasarlanmamıştır.

## Yapılandırma

`services/ai_config.py` model seçeneklerinin tek varsayılan kaynağıdır. Her yetenek için
öncelik: geçerli DB ayarı > ortam değişkeni > kod varsayılanı. Ortam dosyaları yüklenirken
mevcut işlem ortamı korunur; kök `.env`, ardından `backend/.env` okunur. Dosya değişikliği
backend yeniden başlatıldığında okunur. Kayıtlı UI tercihleri ortam değişikliğiyle ezilmez.

| Yetenek | Ortam alanları | Kullanım |
|---|---|---|
| Metin | AI_TEXT_MODEL | Kelime önerisi, üretim, değerlendirme, sohbet |
| Live | AI_LIVE_MODEL | Gerçek zamanlı ses ve transkript |
| Ses üretimi | AI_SPEECH_MODEL | Dinleme metnini WAV sesine dönüştürme |

Eski `*_MODELS`, `*_MODEL_FALLBACKS` ve `*_AUTO_FALLBACK` alanları okunsa da her
yetenekte yalnız ilk model kullanılır; otomatik geçiş yoktur. Geçersiz model kimliği
varsayılana döner. Kayıtlı eski Live/TTS kimlikleri yeni varsayılanlara taşınır.
Ayarlar üç seçimi kaydeder. `active_model` yalnız son kullanılan metin modelini gösterir;
sonraki istek güncel kayıtlı seçimi kullanır. Live seçimi sonraki bağlantıda uygulanır.

## Bağlantı ve gizlilik

`GEMINI_API_KEY` yalnız backend ortamındadır. Ayarlar cevabı sadece `key_configured`
bilgisi verir; anahtar veya ham sağlayıcı hata gövdesi döndürmez. Metin, kelime önerisi
ve TTS ortak `practice_ai.request` katmanını kullanır; anahtar URL yerine
`x-goog-api-key` başlığındadır. Sağlayıcı, kota, ağ veya yanıt doğrulama hatasında
başka modele geçilmez; güvenli hata kodu döner. İstek zaman aşımı sınırlıdır.

25 Kasım — Konsol tanısı: Uvicorn erişim/hata satırları yerel saat dilimi
ofseti ve milisaniye içeren ISO zamanıyla başlar. `AI_SEND`, `AI_RECEIVE`,
`AI_FAILURE` ve `AI_INVALID_RESPONSE` ortak transport'tan gelir; metin,
kelime önerisi, TTS ve Live token HTTP çağrıları kapsanır. `request_id` bir
uygulama isteğini, `call_id` tek sağlayıcı çağrısını eşler; işlem/şema adı,
model, deneme numarası ve `elapsed_ms` kaydedilir. `AI_ENDPOINT_FAILURE`
uygulama yolu, güvenli hata kodu ve uygulamanın 503 durumunu kaydeder.
Bu 503 Gemini'nin 503 verdiği anlamına gelmez; gerçek durum AI_RECEIVE
satırındaki `http_status`, zaman aşımı/ağ sorunu AI_FAILURE içindeki `reason`dır.

`local_model_requests_60s`, yalnız bu backend sürecinin o modele son kayan
60 saniyede başlattığı HTTP denemelerini sayar; kalite/onarım ve mevcut
503 tekrar çağrıları da sayılır. Google projesinin gerçek RPM/TPM/RPD kotası
veya başka süreçlerin/anahtarların kullanımı değildir. 429/503 cevabında
sağlayıcı verirse sayısal `retry_after_s` ve izinli QuotaFailure `quota_ids`
kaydedilir; dakika/gün ayrımı ancak bu ayrıntılar mevcutsa yapılır.
Yeni otomatik retry, kota atlatma, model değişimi veya UI davranışı eklenmez.
Prompt, kullanıcı metni, ses, anahtar, istek URL'si, ham hata gövdesi ve
exception mesajı loglanmaz. Loglar yalnız konsoldadır; DB'ye yazılmaz.
Çalışan 8010 reload kullanmadığından yeni loglar yeniden başlatmada yüklenir.

Doğrulama: 475 testlik tam backend turu, ardından ek retry-log kontrolünü de
kapsayan 14 log testi ve frontend build geçti. Geçici DB/8012 Uvicorn
kontrolünde saatli erişim logu, aynı request_id altında sağlayıcı 429 ve
uygulama 503 ayrımı, 28 saniyelik RetryInfo ve dakika kotası kimliği görüldü;
60 saniye sonra yerel sayacın yeniden 1 olması doğrulandı. Testler sentetik
HTTP cevapları kullanır; gerçek Gemini isteği gönderilmedi, kullanıcının
8010/5173 süreçleri yeniden başlatılmadı. Geçmiş başarısız denemelerin
sağlayıcı nedeni bu değişiklikle geriye dönük belirlenmiş olmaz.

Live için backend tek kullanımlık, modele/konuşma talimatına kısıtlı geçici token üretir;
kalıcı API anahtarı tarayıcıya gönderilmez. Kullanıcı başlatmadan mikrofon açılmaz.
`POST /settings/ai/test` geliştirici tanısı için kalır; ayarlar arayüzünde gösterilmez.
Bu endpoint yalnız metin modelini dener. Live ve TTS erişimi ile gerçek mikrofon/hoparlör
davranışı ayrıca test edilmelidir.

NOVA'daki ayrı STT sağlayıcısı, Ollama/yerel TTS ve Windows Credential Manager bu projede
yoktur. Live sesi doğrudan işler; ayrı STT zinciri mevcut bir işlev değildir. Şimdilik
tek runtime sağlayıcı Gemini'dir. Hugging Face yalnız değerlendirme scriptinde kullanılır.

## Kelime önerisi ve cache

25 Kasım — AnswerJudgementReview, yanlış kararı veya düzeltme önerisini
kaynak soru açısından yeniden denetler; kanonik cevap inceleyiciye verilmez.
Bu yollar normalde bir ek model çağrısı kullanır; onarım gerekirse toplam
en fazla iki değerlendirme + iki denetim, her çağrı 20 sn ile sınırlıdır.
Mevcut kanonik hızlı eşleşme ve düzeltmesiz doğru alternatif yolu ek çağrı
yapmaz. Kota/ağ hatasında model değiştirme veya doğrulanmamış değerlendirmeye
fallback yoktur. Yeni içerik editörü de kaynak çeviride olmayan yaş/alt tür
gibi anlam eklerini reddetmelidir; bu yalnız istem sözleşmesiyle desteklenir,
dilbilimsel garanti değildir. Gerçek sağlayıcı testi ayrıca yetkilendirilir.

26 Kasım — Kelime ve konu dersinin Tanı içeriği (yapı, kalıplar, altı örnek) kaynak
anlam/açıklama, başlık, seviye veya tür değişmedikçe saklanır. Yeni denemelerin alıştırmaları
LessonExercises şemasıyla yalnız 5 dizme + 5 yazma olarak üretilir; Tanı yeniden
üretilmez. Aynı seçili modelin LessonQualityReview kontrolü bu kısmi şemanın
10 çevirisini de inceler. Tek üretim + editör kontrolü, geçersiz içerikte mevcut
iki denemelik onarım sınırı ve kota/ağ hatasında başka modele geçmeme sürer.
Ders ekranı prepare aksiyonunu arka planda başlatır, hata halinde açık retry
sunar. Yeni sözlük/çeviri fallback'i veya gerçek sağlayıcı test çağrısı yoktur.

Konu önerisi, başlık belirli bir ifade veya yapıyı adlandırıyorsa açıklamayı ve
örneği o kullanıma odaklar.
Konu ekleme/düzenleme çekmecesindeki ✨, `POST /languages/{course_id}/topics/suggest`
üzerinden kayıtlı metin modeline gider. Başlık, hedef dil ve ana dilden kısa açıklama ve
A1–C2 seviye önerir; yalnız boş alanları doldurur. İstek konuyu veya etiketleri kaydetmez,
başarısızlıkta form taslağı korunur ve başka modele geçilmez. Kullanıcı Kaydet'e basınca
normal konu API'si çağrılır. Gemini isteğinde `description` ve `level` alanları zorunlu
`responseSchema` ile belirtilir; serbest biçimli yanıtın ayrıştırılmasına güvenilmez.

`POST /languages/{course_id}/words/suggest` yaygın anlamları,
`.../suggest/details` seçilen anlamın ayrıntılarını üretir. Kullanıcı son içeriği kendisi
onaylar. `pronunciation_note_native` ana dilde kısa açıklamadır; CEFR bir tahmindir.
Birden fazla anlam döndüğünde WordForm seçim panelini açar; kullanıcı seçmeden
ayrıntı isteği yapılmaz ve alanlar doldurulmaz. Aynı kelime türündeki farklı anlamlar
da ayrı seçeneklerdir (orange: meyve / renk). Model yalnız bir yaygın anlam döndürürse
ayrıntı adımı doğrudan başlar. Liste en fazla beş yaygın anlamdır; tam sözlük garantisi değildir.
Telaffuz istemi kursun ana diline göre gerçek hece/vurguyu, zor sesleri, varsa eklerin
okunuşunu açıklar. Uygun olduğunda tanıdık kelime benzetmeleri, karşılığı olmayan
seslerde ağız/dil hareketi kullanır. Yaklaştırmaları kesin ses eşitliği gibi sunmaz;
IPA, yaklaşık okunuş ve açıklama aynı telaffuz çeşidine dayanmalıdır.
Kelime önerisinin anlam, ayrıntı ve telaffuz isteklerinde Gemini HTTP 503
döndürürse kalan zaman bütçesi içinde aynı modelle bir kez daha istenir.
503 sürerse forma `provider_busy`, istek zaman aşımına uğrarsa
`provider_timeout` döner. Yeniden deneme yalnız HTTP 503'e uygulanır.
Ayrıntı üretiminden sonra aynı seçili model yalnız üç telaffuz alanını birlikte
gözden geçirir; başka modele geçmez. Güvenilmez/eksik kontrol yanıtı formu doldurmaz.
Dar İngilizce/Türkçe kontroller /dʒ/ için c ve /n/ için n kaybını, /ʌ/ için İngilizce
uh yazımını ve İngilizce -dge/-dges kök sesinin kaybolmasını yakalar. Kontrolün
yakaladığı çelişkide aynı modelden en fazla bir düzeltme istenir; devam ederse
`invalid_response` döner. Bunlar tam fonetik doğrulayıcı değildir; modelin anlamsal
ve telaffuz doğruluğu garanti edilmez. Cache dışı ayrıntı isteği bu yüzden ek bir
model çağrısı (onarım gerekirse iki) yapar; her çağrı 25 saniye ile sınırlıdır.
5 Ekim doğrulaması: 169 backend testi geçti; frontend derlemesi başarılı (mevcut
paket boyutu uyarısı sürüyor). `gemini-3.5-flash-lite` ile canlı orange anlam listesi
meyve/renk ayrımını, seçilen renk için örneği ve Türkçe telaffuz açıklamasını verdi.
Son grudges denemesi `/ˈɡrʌdʒɪz/`, `GRAC-iz`, vurgu ve `cam` benzetmesini içerdi.
Önceki canlı denemelerde hatalı sonuçlar da görüldü; bu örnekler genel dilsel kalite
garantisi değildir. Bu değişiklikte tarayıcıdan form kabul testi yeniden yapılmadı;
mevcut seçim sırası WordForm kodundan, servis davranışı test ve canlı çağrılardan doğrulandı.
Sağlıklı Gemini sonucu yoksa düşük kaliteli sözlük/çeviri yedeği kullanılmaz.
Anlam önerisi şeması `senses` dizisini, her anlamda `part_of_speech` ve `meanings`
alanlarını, anlam sözlüğünde ise istenen ana/yardımcı dil anahtarlarını zorunlu tutar.
5 Ekim tanısı: bu alanlar zorunlu olmadığında seçili model HTTP 200 ile yalnız
kelime türlerini gönderebiliyordu; boş anlamlar uygulamada `invalid_response`/503
oluyordu. Sağlayıcı HTTP başarısı, kullanılabilir sözlük yanıtı demek değildir;
şema zorunluluğuna rağmen boş/eksik anlamları reddeden kontrol korunur.
Detay yanıtı türü de yeniden belirler; ilk anlam yanıtında tür boş kaldığında form
bu değeri kullanır. Ana dilde anlam ve tür ile okunuş, ana dilde okunuş,
telaffuz açıklaması, seviye, hedef dilde tanım, örnek cümle ve çeviri eksikse
öneri tamamlanmış sayılmaz; kullanıcı taslağı korunur ve hata gösterilir.
Eski eksik ayrıntı cache kayıtları bu durumda yeniden üretilir.

`AI_CACHE_ENABLED=true` varsayılandır. `ai_suggestion_cache` SQLite içinde tutulur.
Cache anahtarı tür + terim + hedef/ana/yardımcı diller + anlam ipucu + prompt sürümüdür.
Yeni öneri sırf üretildiği için kaydedilmez; kullanıcı kelimeyi kaydettiğinde kabul
edilen son form yalnız seçili anlamın **details** cache'ine yazılır. Tek kayıt,
kelimenin bütün anlam listesi sayılmaz; eski `provider=accepted` senses kayıtları
okunmaz. Böylece önceden meyveyi kaydetmek renk seçeneğini gizlemez. 5 Ekim'de
prompt sürümü v4'e yükseltildi; eski öneri cache'i yeni anlam/telaffuz istemlerini
atlatmaz. Kaydedilmiş kişisel kelimeler değiştirilmez. Geçerli cache hit yeni sağlayıcı
isteği veya anahtar gerektirmez.
Sohbet ve Live transkriptleri bu cache değildir; pratik oturumlarının parçasıdır.

## Manuel değerlendirme

21 Kasım: Güncel kelime/konu üretimi, editör kontrolü, değerlendirme ve ipucu
istemleri sabit öğretmen kurallarını systemInstruction, kayıt/yanıt verisini
ayrı user JSON içeriğiyle gönderir. practice_ai.generate diğer çağırıcılar için
bu iki opsiyonu zorunlu kılmaz; sağlayıcı tercihi/fallback değişmez.
services/lesson_quality.py native çeviri, hedef anlam/konu yapısı ve alternatifleri
kontrol eder. Üretim + inceleme tek onarım turuyla en fazla dört çağrı yapar.
Ana dil metinlerinin son düzeltilmiş halleri aynı incelemede sıralı listeyle döner;
ek bir sağlayıcı çağrısı değildir. Alan sayısı ve izin verilen öğretim/çeviri
alanları sunucuda doğrulanır; hedef cümleler ve kaydedilmiş anlam korunur. Çağrılar
üretimde 45, editör incelemesinde 30 saniyelik ayrı HTTP zaman aşımı ayarları
kullanır. Yanlış içeriğin düzeltilmeden yayımlanması yoktur.
Değerlendirme anlam/dilbilgisi/odak kontrolü, sorun parçaları ve düzeltme döndürür;
çelişkide tek onarım, ardından uncertain kullanılır (çağrı başına 20 saniye).
İpucu 25 saniye ile sınırlıdır. Ayrıntılı güncel içerik/geçiş sözleşmesi [12](12-learning-path-contract.md).

Bu editör de aynı modeldir; tam dilbilimsel doğruluk kanıtı veya bağımsız
hakem değildir. Kota/ağ hatası güvenli kodla gösterilir, başka modele geçilmez.
Sentetik akış testleri ile gerçek sağlayıcı karar/dil kalitesi ayrı raporlanır.

16 Kasım: `services/answer_evaluation.py::judge` yanlış cümlede kullanıcının
gerçek sırasını ele alan, olası düşünceyi ihtiyatlı ifade eden ve doğru
dilbilgisel ilişkiyi açıklayan kısa öğretici geri bildirim ister. Kelimelerin
mevcut olduğunu sıralamak ve genel “anlam bozuk” yargısı yeterli sayılmaz.
`sentence_hint` ilk help eyleminde `SentenceHint` şemasıyla cümlenin kuruluş
yolunu üretir; tam cevabı sıralamaz. İpucu mevcut dersler için de üretilir,
aynı soruda `run.hint_text` ile yeniden kullanılır. Başarısız istek yardım
sayısını artırmaz ve başka modele geçmez. Sentetik testler gerçek Gemini
açıklama/ipucu kalitesini kanıtlamaz.

`backend/scripts/evaluate_ai_providers.py` Gemini ve deneysel HF modellerini ölçer;
DB'ye yazmaz veya runtime sağlayıcısını değiştirmez. `AI_EVAL_GEMINI_MODELS`,
`AI_HF_MODELS`, `HUGGINGFACE_TOKEN`/`HF_TOKEN` yalnız bu scriptin alanlarıdır.
Gerçek anahtarlar `.env` içinde kalır; `.env.example` boş örnek değerlerle commit edilir.

## Model seçenekleri — 24 Eylül

Metin kataloğu `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`
ve `gemini-4-hydrogen` modellerini
içerir. Hydrogen Ayarlar'da seçilebilir. Hydrogen için GenerateContent isteği
JSON şemasını korur, `LOW` düşünme düzeyini ve modelin varsayılan çıktı sınırını
kullanır. Live modeli yalnız
`gemini-3.8-live`'dır. Ses üretimi için `gemini-3.8-flash-tts` ve
`gemini-3.8-flash-lite-tts` seçilebilir. Kayıtlı eski 3.1/2.5 Live ve 2.5 preview TTS
seçimleri çözümlenirken yeni varsayılanlara eşlenir; geçerli metin tercihi değiştirilmez.
3.8 TTS birebir transkript ve `voiceConfig.voice` kullanır; WAV yanıtı doğrulanır.
Bu katalog sağlayıcı kotasını veya hesap erişimini kanıtlamaz.
Google tarafından yönlendirilen eski `gemini-3.7-flash` ve `gemini-3.5-flash`
kimlikleri seçim listesinden kaldırıldı. Kayıtlı tercihler ve ortam varsayılanları
sırasıyla `gemini-3.8-flash` ve `gemini-3.6-flash` olarak çözümlenir.

## 9 Ekim — Dinleme sesinin kalıcı yeniden kullanımı

Dinleme metni/soruları ve TTS WAV `practice_sessions` içinde saklanır. Kayıt
GET ile yeniden açılıp dinlenirken sağlayıcı çağrılmaz; kota yalnız ilk ses
üretiminde kullanılır. Dinleme metni ve ses üretimi Practice API akışındadır.
Model başlığı ve metni ayrı alanlarda döndürür. Yeni WAV için başlık ve metin
bu sırayla, aralarında boş satırla tek TTS isteğine gönderilir. Özgün metin aynı
başlıkla başlıyorsa seslendirmede başlık bir kez okunur.
Transkriptte Açıkla, Topla ve Deftere kaydet Okuma API akışını paylaşır. Dinleme geçmişi
ve kısmi cevap/konum devamı eklendi; ayrıntılar 09-practice-studio.md içindedir.
Bu davranış dış sağlayıcının dakika/gün kota değerlerini belirlemez.


## 23 Ekim — Güncel istemci ve saklama sınırı

Ayarlar yalnız metin, Live ve TTS modeli seçer; Veri ve gizlilik kartı yoktur.
WordForm/TopicForm istek başladıktan sonraki kullanıcı düzenlemelerini revision
ile izler; geç yanıt değişmiş taslağa uygulanmaz. Zorunlu ayrıntılar eksikse
form sessizce kısmi uygulanmaz; taslak korunur ve hata gösterilir.

Geçici yerel saklama politikası, sağlayıcıya veri gönderilmediği veya Google'ın
içeriği nasıl tuttuğuna dair garanti değildir. Kullanılan AI özelliğinin ilgili
metni/sesi Gemini'ye iletilir. Sağlayıcının güncel politikası ayrı doğrulanır.
Kelime kartı SpeakButton tarayıcı sesidir; dinleme/çalışma TTS ve Live farklıdır.

Doğrulama: test_ai_config.py, test_suggest_service.py, test_topic_suggest.py ve
test_reliability.py; canlı model erişimi ve dilsel kalite sentetik testten çıkarılmaz.

## 16 Kasım — Canlı kalite bulguları sonrası korumalar

22 Kasım — Okuma: passage/questions/explain kuralları ayrı systemInstruction ile
gönderilir; kaynak ve taslak JSON'u talimat sayılmaz. Okuma üretimi 0.2 temperature
ve çağrı başına 20 saniye sınırı kullanır. Metin, sorular ve seçim analizi seçili
modelin ContentReview denetiminden geçer. Editör yalnız izin verilen ana dil
alanlarında düzeltme yapabilir; kaynak/hedef dil örneğini değiştiremez. Şema
düzeltme sonrasında da doğrulanır. Türkçe için birden fazla bilinen ASCII
yazımı saptanırsa onarım istenir; bu dar kontrol genel bir yazım denetleyicisi değildir.
Yerel şema/kanıt veya anlamsal denetim
başarısızlığında en fazla bir onarım vardır. Uzunluk düzeltmesi bu onarım bütçesini
tüketir. Sağlayıcı/ağ hatasında model değişmez ve otomatik tekrar yapılmaz.
Denetim dilsel doğruluk garantisi değildir; gerçek sağlayıcı kabulü ayrı raporlanır.
Sorularda yinelenen seçenekler reddedilir; seçimde başka bir kullanıma ait örnek
ve cümle parçası kabul edilmez. İmzalı soru paketi metinle eşleştirilerek
otomatik arşivlenir. Soru başına kontrol, doğru seçenek, açıklama ve kanıtı
saklanan paketten okur. Arşivleme, başlık girişi ve kontrol sağlayıcı çağrısı
yapmaz. Okumadaki Açıkla seçimi türü otomatik belirler. Tam cümlede seçili
sözcüklerin gösterdiği belirgin dilbilgisi konusunu bulup açıklar. Noktalaması
seçilmeyen tam kaynak cümle de tanınır. Genel ret veya kelime sınıflaması,
mevcut tek onarım turunda kaynak cümleye bağlı konu açıklamasıyla düzeltilir.
Topla, kelime ve kalıpta mevcut ayrıntı ve telaffuz denetimini çalıştırır.
Konu için hazır açıklamayı kullanır.
Konu eşleştirmesi aynı normalize başlığın dilbilgisel kapsamını da karşılaştırır;
farklı kapsam ve belirsizlikte birleştirme yapılmaz. Revizyon helper anlamlarını
ve telaffuz ayrıntılarını aynı kayıtlı model zinciriyle yeniler.

Yanıt değerlendirme istemi açıklamanın ana dilde olmasını, hedef dildeki çok
anlamlılığı ana dil çevirisine taşımamayı ve öğrenci niyeti tahmin etmemeyi
açıkça ister. Bunlar istem korumasıdır; tek başına dilsel doğruluk garantisi değildir.

İngilizce hedef/Türkçe ana dil için üç dar yapı ailesinde denetlenmiş rol
rehberi kullanılır: zamir + have/has + belirleyicili/miktarlı nesne; modal +
zamir sorusu; although + was/were + -ing yan cümlesi. Uymayan yapılar ve diğer
dil çiftleri model yolunda kalır; genel dilbilgisi ayrıştırıcısı varsayılmaz.
Bu rehberler tam hedef kelimeleri vermez ve ek API isteği gerektirmez.

Model ipuçlarında ve ders üretimindeki tüm alıştırma ipuçlarında, tam
kanonik/alternatif yanıtın sözcükleri aynı sırada (araya açıklama girse de)
bulunuyorsa invalid_response verilir. Otomatik model değiştirme/tekrar yoktur.
Bu kontrol açık sözcük sızıntısını engeller; eşanlam/parafraz sızıntısı veya
her dildeki dilbilgisel doğruluk için tam denetim değildir.


## 23 Kasım — Dinleme içerik incelemesi

`listening_quality.prepare` sağlayıcıya responseSchema, ayrı systemInstruction,
0.2 temperature ve çağrı başına 25 saniye sınır gönderir. 3 ve 5 dakikalık dinleme
hedeflerinde metin ve inceleme çağrılarının sınırı 45 saniyedir. Açık süre seçimi
olan TTS çağrısının sınırı hedefe göre 40–180 saniyedir. Normal yol içerik üretimi +
ContentReview çağrısıdır. En fazla bir onarım turu vardır; kota/bağlantı hatası
başka modele veya düşük kaliteli içeriğe düşmez. Kanıt/tekrar/indeks/şema
kontrolleri backend'de, anlam ve ana dil editörlüğü ayrı incelemede yapılır.
Kaynak metin sağlayıcı cevabından alınmaz. Soru anahtarı, kanıt, açıklama ve
seçenek dönütleri ilk değerlendirmeden önce DTO'dan çıkarılır.

2, 3 ve 5 dakikalık YZ dinlemelerinde `ListeningPassage` ayrı üretilir ve
WAV süresi ölçülür. Metin ve ses için en fazla bir süre düzeltmesi yapılır.
`ListeningQuestionReferences` son metindeki cümle numarasını döndürür.
Uygulama alıntıyı kaynaktan aynen alır ve soruları editör çağrısına gönderir.

Hazırlıkta dönen ses Blob'u yalnız en son hazırlanan çalışma için bellekte
tutulur ve çalışma ekranında kullanılır; ilk açılışta ikinci ses indirmesi yoktur.
Kalıcı ses yine DB'dedir. Bu düzenleme gerçek sağlayıcı dil/TTS kalitesinin
kabulü yerine geçmez; sentetik testler ayrı raporlanır.


## 23 Kasım — Yazma kalite kontrolü

writing_quality.task/evaluate seçili modelde 0.2 temperature, ayrı sistem
kuralları, düzleştirilmiş responseSchema ve çağrı başına 25s sınır kullanır.
Normal yol üretim + editör incelemesidir; en fazla bir onarım vardır. Kota/bağlantı
hatası düşük kaliteli fallback'e geçmez. Görevde ContentReview, dönütte tüm
madde kararları/dil düzeltmeleri ve revision_faithful taşıyan WritingAudit
kullanılır. Kesin kaynak alıntısı ve sayısal kelime aralığı yerel doğrulanır.
Eski writing_feedback sezgileri inceleme yapılmamış içerik için korunur;
incelenmiş sonuç yeni olgu kontrolünü yalnız büyük harf/sayı sezgisine bırakmaz.
Bu ikinci model kontrolü gerçek sağlayıcının dil kalitesi kabulünün yerine geçmez.


## 23 Kasım 2026 — Sohbet için ayrı üretim ve değerlendirme

`services/chat_quality.py` sohbeti ortak yazı öğretmeni talimatından ayırır;
yazı türü/essay bağlamı gönderilmez. Seçili tek metin modeli kullanılır;
responseSchema ve systemInstruction ayrı gönderilir, temperature 0.3 ve
çağrı başına 25 saniye sınırı vardır. Doğal kısa cevap, en fazla bir takip
sorusu, gerçek insan deneyimi iddiasından kaçınma ve ana dilde kısa dil notu
istenir. Mesaj başına ikinci editör çağrısı yoktur; alıntısı son kullanıcı
mesajında bulunmayan veya açıklaması boş notlar atılır, en fazla iki not tutulur.

Genel konuşma analizi ChatFeedback üretimi ve bağımsız ChatAudit düzeltme
çağrısından geçer. Audit geçmezse en fazla bir yeni üretim/inceleme denemesi
yapılır; model değişmez. Kanıt satırları kullanıcı mesajı kimliği ve birebir
alıntı ile doğrulanır. Asistan cümleleri beceri kanıtı olamaz. Hata ile
isteğe bağlı stil ayrılır; tüm konuşma yeniden yazılmaz. Otuzdan az boşlukla
ayrılmış sözcük içeren kullanıcı örneğine sınırlı örnek uyarısı eklenir; bu
bir CEFR veya bilimsel yeterlilik ölçümü değildir. Gerçek sağlayıcının dil
kalitesi sentetik testlerden ayrı kabul gerektirir.


## 23 Kasım 2026 — Live yaşam döngüsü ve konuşma analizi

Live talimatı doğal YZ konuşma arkadaşı rolündedir; yazı türü/essay taşınmaz.
Önceki tüm kaydedilmiş transkript bağlamı kullanılır. Yeni bağlantı önce outbox
eşitlemesini bekler ve güncel kayıtlı Live modelini alır. Yalnız yeni konuşma
selamlamayla başlatılır; geçmiş varsa devam talimatı verilir. sessionResumption
ve contextWindowCompression istenir; GoAway ve yeni devam handle'ı işlenir.
Ardışık kopmalarda en fazla iki otomatik devam denenir; bağlantı 10 saniye
sağlam kaldığında sayaç sıfırlanır. Kapalı mikrofon otomatik yenilemede açılmaz.
Bağlanma 30 saniyede sonlandırılır; geç sonuçlar generation ile reddedilir.
Çalma saati her yeni AudioContext için sıfırlanır. Kaynaklar hata, sayfadan
çıkış ve oturum süresi dolmasında kapatılır; kalıcı API anahtarı istemciye gitmez.

Genel konuşma değerlendirmesi ChatFeedback/ChatAudit kanıt kontrolünü kullanır.
Yalnız final kullanıcı kayıtları beceri kanıtıdır; asistan ve partial kayıtlar
bağlam olabilir. Dökümden telaffuz, aksan, akustik anlaşılabilirlik, konuşma hızı
veya ses akıcılığı değerlendirilmesi istenmez. Düzeltme algılanan metne uygulanır;
gerçek sesin hatalı söylendiği kanıtlanmış sayılmaz. Kullanıcı düzeltmesi güncel
kaynak metindir. Her turda ek değerlendirme çağrısı yapılmaz.

## 23 Kasım — Ses çalışması üretimi ve kayıt incelemesi

Shadowing/Telaffuz üretimi `SoundMaterial` native responseSchema ve aynı seçili
metin modeliyle bağımsız `SoundMaterialReview` kullanır; reddedilirse bir kez
üretim tekrarlanır. Ses/vurgu/ritim odağı ile isteğe bağlı konu/ifade bağlamı
vardır. Kendi metni değiştirilmez. Varsayılan seviye A2 açıkça belirtilir;
kullanıcı becerisinin otomatik ölçüldüğü iddia edilmez.

Örnek ses mevcut speech modeliyle üretilir. Bütün metin ve her seçili cümlenin
sesleri ayrı hazırlanır; bunlar doğrulanmış kelime zamanları değildir. UI
seçili cümleyi statik vurgular, tahmini karaoke zamanlaması üretmez. Modlar
arası parent_id geçişi hazır ses baytlarını korur. Aynı oturum/parça için
tek üretim kilidi vardır; başka çalışma bu kilidi paylaşmaz.

`POST .../recordings/{take_id}/evaluate` yalnız açık kullanıcı eylemiyle gerçek
WAV kaydını ve backend'in referansını seçili metin modeline gönderir. Analiz
ve bağımsız inceleme aynı sesi dinler. SoundFeedback/SoundFeedbackReview
native schema kullanılır; alıntı mutlaka kanonik referansta bulunmalıdır.
Belirsizlik/yeniden kayıt durumunda hata gözlemleri yayımlanmaz. Sessiz kayıt
sağlayıcıya gönderilmeden reddedilir. Transkriptin doğru olması tek başına
iyi telaffuz kanıtı değildir; fonem/timestamp/sertifikalı veya sayısal puan
yoktur. Doğal aksanlar hata kabul edilmez. İnceleme seçili model/politika
başına kayıtta önbelleklenir. Başarısızlıkta kayıt korunur; fallback yoktur.
Sentetik testler gerçek sağlayıcının işitsel yorumlarının doğruluğunu kanıtlamaz.


## 23 Kasım — Canlı ses oynatma hızı

LiveConversation çıkışı GainNode üzerinden yönlendirir; hoparlörün susturulması
mikrofon track.enabled durumunu veya kayıt akışını değiştirmez. Hız yalnız
gelen yanıtın ilk PCM parçasında sabitlenir ve turnComplete sonrası yeni yanıt
seçili hızı kullanır. AudioBufferSourceNode.playbackRate ile gerçek zamanlama
buffer.duration / rate olarak hesaplanır; parçalar aynı oynatma saatinde
birleştirilir. Bu yöntem pitch-preserving değildir. UI bu sınırı açıklar.
Kesme/çıkış/reconnect tüm planlanmış düğümleri ve sahipliği temizler; hız ve
hoparlör tercihi aynı monte edilmiş kontrol içinde yeniden bağlantıda korunur.

## 28 Kasım — Ders içi sağlayıcı seçimi ve ipucu

Kelime ve konu alıştırmalarında ilk açık ipucu isteği cümleye özel model
çağrısı yapar. Aynı soruda v4 ipucu yeniden kullanılır. İlk yanlışın kısa
düzeltme tüyosu yanıt değerlendirme şemasıyla birlikte gelir; tam cevabı
içeren tüyo yayımlanmaz. Kota ve model erişimi hatasında arayüz mevcut
katalogdan geçici model seçtirir. Ders açma/aksiyon API'sindeki text_model
yalnız o istek için geçerlidir ve kayıtlı metin tercihine yazılmaz.

## 28 Kasım — Ders üretiminde ret nedenleri

`AI_LESSON_ATTEMPT` ders türünü, yerel kayıt kimliklerini, içerik sürümünü,
işlemi ve üretim turunu gösterir. `AI_LESSON_REJECTED` üretim, yerel kontrol,
editör veya editör sonrası doğrulama aşamasını ve durduran kuralı yazar.
Kural türüne göre alan/indeks, ilişkili alan veya beklenen ve görülen sayı
görünür. Editör içerik reddinde yalnız sorun sayısı loglanır.
`AI_LESSON_INTERRUPTED` sağlayıcı hatasını aşamasıyla, `AI_LESSON_ACCEPTED`
ise geçerli içeriğin hangi turda alındığını belirtir. Kaydetme öncesinde
kaynak veya deneme değişmişse `AI_LESSON_DISCARDED` nedenini gösterir.

`AI_SEND` çağrı zaman aşımı ayarını taşır. `AI_INVALID_RESPONSE` JSON, şema
ve yanıt kapsayıcısı hatalarını ayırır. Şema sorunlarında yalnız izinli alan
adları, indeksler ve hata kategorileri yazılır. Sağlayıcı gönderirse güvenli
bitiş/engelleme kodları ve sayısal token özetleri de görünür. Terminale
ham prompt, model yanıtı, ders cümlesi, editör metni veya API anahtarı yazılmaz.
Dersin `round` alanı içerik onarımını, transport `attempt` alanı fiziksel
yeniden denemeyi sayar.

`AI_LESSON_NORMALIZED canonical_answers_added=N`, referans cümlesi varsayılan
kabul listesine backend tarafından eklenen soru sayısıdır. Normalleştirme
tek başına model çağrısı veya onarım turu başlatmaz. İçerik denetimi sürer.
