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

Live için backend tek kullanımlık, modele/konuşma talimatına kısıtlı geçici token üretir;
kalıcı API anahtarı tarayıcıya gönderilmez. Kullanıcı başlatmadan mikrofon açılmaz.
`POST /settings/ai/test` geliştirici tanısı için kalır; ayarlar arayüzünde gösterilmez.
Bu endpoint yalnız metin modelini dener. Live ve TTS erişimi ile gerçek mikrofon/hoparlör
davranışı ayrıca test edilmelidir.

NOVA'daki ayrı STT sağlayıcısı, Ollama/yerel TTS ve Windows Credential Manager bu projede
yoktur. Live sesi doğrudan işler; ayrı STT zinciri mevcut bir işlev değildir. Şimdilik
tek runtime sağlayıcı Gemini'dir. Hugging Face yalnız değerlendirme scriptinde kullanılır.

## Kelime önerisi ve cache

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

`backend/scripts/evaluate_ai_providers.py` Gemini ve deneysel HF modellerini ölçer;
DB'ye yazmaz veya runtime sağlayıcısını değiştirmez. `AI_EVAL_GEMINI_MODELS`,
`AI_HF_MODELS`, `HUGGINGFACE_TOKEN`/`HF_TOKEN` yalnız bu scriptin alanlarıdır.
Gerçek anahtarlar `.env` içinde kalır; `.env.example` boş örnek değerlerle commit edilir.

## Model seçenekleri — 24 Eylül

Metin kataloğu beş seçenekle sınırlıdır: `gemini-3.8-flash`, `gemini-3.7-flash`,
`gemini-3.6-flash`, `gemini-3.5-flash`, `gemini-3.5-flash-lite`. Live modeli yalnız
`gemini-3.8-live`'dır. Ses üretimi için `gemini-3.8-flash-tts` ve
`gemini-3.8-flash-lite-tts` seçilebilir. Kayıtlı eski 3.1/2.5 Live ve 2.5 preview TTS
seçimleri çözümlenirken yeni varsayılanlara eşlenir; geçerli metin tercihi değiştirilmez.
3.8 TTS birebir transkript ve `voiceConfig.voice` kullanır; WAV yanıtı doğrulanır.
Bu katalog sağlayıcı kotasını veya hesap erişimini kanıtlamaz.

## 9 Ekim — Dinleme sesinin kalıcı yeniden kullanımı

Dinleme metni/soruları ve TTS WAV `practice_sessions` içinde saklanır. Kayıt
GET ile yeniden açılıp dinlenirken sağlayıcı çağrılmaz; kota yalnız ilk ses
üretiminde kullanılır. Metin ve ses üretimi hâlâ ortak Practice API akışıdır;
yeni okuma üretim/toplama API'lerine taşınmamıştır. Dinleme için çalışma geçmişi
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
