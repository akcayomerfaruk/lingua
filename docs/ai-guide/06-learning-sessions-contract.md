# 06 — Tarihsel Kalıcı öğrenme V1/V2 sözleşmesi

Durum: 23 Ekim 2026 itibarıyla **üretimde emekliye ayrılmış motor**.
Bu dosya mevcut uygulamanın nasıl çalışacağını belirlemez.
Güncel ders [12](12-learning-path-contract.md), durum/takvim/istatistik ve
veri güvenliği [13](13-reliability-contract.md) içindedir.

## Güncel uyumluluk sınırı

Üretimde `/learning-sessions` yolları OPTIONS dışındaki yöntemlerde 410
legacy_study_retired döner. İlgili eski model ve kayıtlar tarihsel uyumluluk
için korunur. Eski testler yalnız legacy_study=True ile motoru açar; bu
normal kullanıcı akışı değildir. Yeni özellik bu API'lere bağlanmaz.

Güncel frontend eski learn/review adreslerini study/vocabulary yoluna
yönlendirir. Yarım ders devamı, ayrı onaylı restart, 5+5 alıştırma ve yeni
tamamlama transaction'ı eski aşağıdaki parti/token kurallarından türetilmez.

## Tarihsel ayrıntılar

Aşağıdaki metnin tamamı eski uygulama kaydıdır. İçindeki “uygulandı”,
“güncel”, örnek sayılar ve test sonuçları yalnız metnin kendi tarihine aittir.
Bugünkü kabul sonucu veya üretim gereksinimi olarak kullanılmaz.

<details>
<summary>Eski teknik sözleşmeyi aç</summary>

# 06 — Kalıcı Öğrenme Oturumu Teknik Davranış Sözleşmesi

> **Durum:** V1 uygulanmıştır (2026-07-12). Bu belge aynı zamanda davranış sözleşmesi ve regresyon
> referansıdır.
>
> Bu belge yalnızca `/learn` akışının kalıcılaştırılmasını tanımlar. Bakım tekrarları,
> `review_phase`, FSRS, uyarlanabilir zorluk puanı, gelişmiş morfoloji/normalizasyon ve ayrı
> production SRS takvimi kapsam dışıdır. Mevcut `learning_status` ve SRS davranışı korunur.

## 1. Amaç ve mevcut sorunun sınırı

Mevcut `LearnPage.tsx`, `learning` durumundaki en eski ilk 5 kelimeyi tarayıcı belleğinde sabitler;
görev kuyruğunu, adımları ve hata sayılarını React state içinde tutar. Sayfa yenilenirse veya
tarayıcı kapanırsa parti baştan kurulur. Çoktan seçmeli seçenekler de frontend'de rastgele üretilir.

Bu sözleşmenin amacı:

- kurs başına en fazla bir aktif öğrenme oturumunu SQLite'ta kalıcı tutmak,
- sayfa yenileme/yeniden açmada aynı partiye ve aynı göreve devam etmek,
- görev kuyruğunu ve çoktan seçmeli seçenekleri backend'in kaynak gerçeği yapmak,
- her anlamlı öğrenme cevabını değişmez olay olarak kaydetmek,
- tekrar gönderilen cevapları idempotent işlemek ve eski sekme cevaplarını reddetmek,
- parti sonu mezuniyetini kullanıcı onayıyla tek transaction'da tamamlamaktır.

Bu özellik kullanıcı veya auth kavramı eklemez. İzolasyon birimi mevcut mimaride olduğu gibi
`course_id`'dir.

## 2. Kapsam dışı

V1 kapsamında **yoktur**:

- `review_phase`, bakım tekrarı, 60/90/180 günlük programlar,
- tekrar motorunun davranışını değiştirme (bu Learn V1 belgesinin kapsamı dışındadır; sonradan
  uygulanan güncel test tabanlı tekrar davranışı [07-review-sessions-contract.md](07-review-sessions-contract.md) içindedir),
- `difficulty_score`, `struggled`, `recognition_strength`, `production_strength`,
- `wrong_form`, `semantically_close` veya dil bazlı morfoloji çözümleme,
- tepki süresini algoritmaya katma veya `response_time_ms`,
- AI ile cevap değerlendirme ya da çeldirici üretme,
- ayarlanabilir parti boyutu; `BATCH_SIZE = 5` korunur,
- öğrenme aktivitesini mevcut istatistik ekranına dahil etme,
- frontend test framework'ü ekleme.

## 3. Korunan mevcut davranış

- Kelime yaşam döngüsü `new | learning | learned` olarak kalır.
- Öğrenme merdiveni `intro → choice → typing` olarak kalır.
- Choice için yeterli başka terim yoksa adım atlanıp typing'e geçilir.
- Sorulabilir anlam/tanım yoksa kelime intro tamamlanınca item tamamlanır.
- Choice yanlışı aynı choice adımını kuyruğun sonuna yollar.
- Typing yanlışı, çeldirici mümkünse choice'a; değilse typing'e geri yollar.
- Diyakritik/yazım/çekim farkları görünür geri bildirim üretir; kullanıcı doğru biçimi yeniden
  yazmadan typing adımı tamamlanmaz.
- Parti egzersizlerini bitirmek kelimeyi otomatik `learned` yapmaz.
- Kullanıcı parti sonunda hangi tamamlanmış kelimelerin `learned` olacağını onaylar.
- `learned` yapılan kelimede mevcut SRS başlangıcı (`+1 gün`) aynen uygulanır.

## 4. Kaynak gerçekler

Üç veri türü ayrılır:

1. `learning_sessions`: oturumun güncel yaşam döngüsü.
2. `learning_session_items`: ilk cevaptan sonra sabitlenen parti, kuyruk ve güncel attempt durumu.
3. `learning_events`: cevaplandıktan sonra değiştirilmeyen öğrenme olayları.

`difficulty_score`, toplam hata veya benzeri türetilmiş özetler V1'de tutulmaz. Parti özetindeki
hata sayıları `learning_events` üzerinden hesaplanır.

## 5. Veri modeli

### 5.1 `learning_sessions`

| Alan | Tür/kısıt | Anlam |
|---|---|---|
| `id` | PK | Oturum kimliği |
| `course_id` | FK `courses.id`, `ON DELETE CASCADE`, index | Kurs izolasyonu |
| `status` | `VARCHAR(20) NOT NULL` | `active | completed | cancelled` |
| `created_at` | datetime, server default now | Oluşturulma |
| `updated_at` | datetime, server default now | Son başarılı durum geçişi |
| `completed_at` | nullable datetime | Complete işleminin zamanı |
| `completed_word_ids` | nullable JSON metni | Complete sırasında seçilen, sıralanmış kanonik ID listesi |

Veritabanı kuralı:

```sql
CREATE UNIQUE INDEX IF NOT EXISTS uq_learning_sessions_active_course
ON learning_sessions(course_id)
WHERE status = 'active';
```

Backend önce aktif oturumu arar; unique index eşzamanlı iki oluşturma yarışında son savunmadır.
Unique ihlali oluşursa transaction rollback edilir ve yarışı kazanan aktif oturum okunup döndürülür.
`completed_word_ids` yalnızca başarılı complete transaction'ında bir kez yazılır; active/cancelled
session'da `NULL`, completed session'da boş liste dahil geçerli JSON dizisidir.

### 5.2 `learning_session_items`

| Alan | Tür/kısıt | Anlam |
|---|---|---|
| `id` | PK | Parti item kimliği |
| `session_id` | FK `learning_sessions.id`, `ON DELETE CASCADE`, index | Üst oturum |
| `word_id` | FK `words.id`, `ON DELETE CASCADE`, index | Hedef kelime |
| `current_step` | `VARCHAR(20) NOT NULL` | `intro | choice | typing` |
| `item_status` | `VARCHAR(20) NOT NULL` | `pending | completed | cancelled` |
| `queue_position` | integer, index | FIFO sırası; ardışık olmak zorunda değil |
| `current_attempt_token` | nullable UUID metni, unique | Gösterilen güncel görevin kimliği |
| `current_option_word_ids` | nullable JSON metni | Yalnızca choice için sabit seçenek ID listesi |

Kısıtlar ve invariant'lar:

- Bir oturumda bir `word_id` en fazla bir kez bulunur: `UNIQUE(session_id, word_id)`.
- `current_attempt_token` nullable unique'tir; SQLite birden fazla `NULL` kabul eder.
- `completed/cancelled` item'da attempt token ve option listesi `NULL` olmak zorundadır.
- `intro/typing` attempt'inde option listesi `NULL` olur.
- `choice` attempt'inde option listesi hedef kelimeyi içerir ve en az 2 ID taşır.
- `queue_position` yalnızca sıralama anahtarıdır. `1, 4, 19` gibi boşluklar hata değildir.
- `last_seen_at/last_presented_at` V1'e eklenmez; kullanım ihtiyacı tanımlı değildir.

### 5.3 `learning_events`

| Alan | Tür/kısıt | Anlam |
|---|---|---|
| `id` | PK | Olay kimliği |
| `course_id` | FK `courses.id`, `ON DELETE CASCADE`, index | Sorgu/izolasyon için denormalize kurs |
| `session_id` | FK `learning_sessions.id`, `ON DELETE CASCADE`, index | Oturum |
| `session_item_id` | FK `learning_session_items.id`, `ON DELETE CASCADE`, index | İlgili item |
| `word_id` | FK `words.id`, `ON DELETE CASCADE`, index | Hedef kelime |
| `attempt_token` | UUID metni, `UNIQUE NOT NULL` | İdempotency anahtarı |
| `question_type` | `intro | choice | typing` | Cevaplanan görev |
| `direction` | `none | recognition | production` | Intro/choice/typing yönü |
| `result` | `completed | correct | minor_typo | spelling_typo | form_mismatch | incorrect` | Backend'in hesapladığı sonuç |
| `selected_word_id` | nullable FK `words.id`, `ON DELETE SET NULL` | Choice'ta seçilen kelime |
| `submitted_answer` | nullable text | Yalnızca typing için ham kullanıcı girdisi |
| `expected_answer` | nullable text | Attempt anındaki beklenen lemma veya cümle yüzey biçimi |
| `similarity_percent` | nullable integer | Damerau-Levenshtein tabanlı yazım benzerliği |
| `edit_distance` | nullable integer | Eksik/fazla/değişen veya komşu yer değiştiren karakter sayısı |
| `created_at` | datetime, server default now, index | Backend'in cevabı başarıyla işlediği an |

Alan kuralları:

- Intro: `direction=none`, `result=completed`, seçim/cevap `NULL`.
- Choice: `direction=recognition`, sonuç `correct|incorrect`, `selected_word_id` dolu,
  `submitted_answer=NULL`.
- Typing: `direction=production`, sonuç `correct|minor_typo|spelling_typo|form_mismatch|incorrect`, ham
  `submitted_answer` dolu, `selected_word_id=NULL`.
- Client `result` veya `direction` göndermez; bunları backend belirler.
- Normalize edilmiş cevap ayrıca saklanmaz; gerektiğinde ham cevaptan yeniden hesaplanır.

Hedef kelime silinince item, öğrenme event'leri ve mevcut `review_events` cascade ile silinir.
Yalnızca çeldirici/seçilen kelime silinirse `selected_word_id=NULL` olur; hedef kelimenin olayı
silinmez. V1 snapshot terim alanı tutmaz.

## 6. Türetilen oturum fazı

Faz için DB kolonu eklenmez; response içinde türetilir:

```text
status != active                           → terminal
active + en az bir pending item            → practice
active + pending item yok                  → summary
```

`summary`, kullanıcının mezuniyet seçimini bekler. Hiç item kalmaması (örneğin partideki bütün
kelimelerin silinmesi) de boş bir summary oluşturur; complete çağrısı boş seçimle oturumu kapatır.

## 7. Oturum ve kuyruk oluşturma

Kurs öğrenme sayfası açıldığında backend'deki ensure/resume işlemi çağrılır:

1. Kurs yoksa `404 COURSE_NOT_FOUND`.
2. Aktif oturum varsa yeni parti oluşturulmaz; mevcut oturum uzlaştırılıp döndürülür. Henüz hiçbir
   cevap verilmemiş ve bütün item'ları pending olan parti 5'ten küçükse güncel `learning`
   kuyruğundan en fazla 5'e tamamlanır.
3. Aktif oturum yoksa `learning` kelimeler `created_at ASC, id ASC` sırasıyla alınır.
4. İlk en fazla 5 kelime seçilir.
5. Hiç kelime yoksa DB yazımı yapılmaz ve `204 No Content` döner.
6. Session ve item'lar tek transaction'da oluşturulur.
7. Her item `intro`, `pending` ve başlangıç sırasına uygun `queue_position` ile başlar.
8. İlk pending item için attempt aynı transaction'da oluşturulur.

İlk cevap kaydedildikten sonra parti sabittir. Cevap verilmeden önce sonradan `learning` yapılan
kelimeler partiyi en fazla 5'e tamamlayabilir; mevcut attempt token'ı ve ilk kelime değişmez.
Parti 5'e ulaştıktan veya çalışma başladıktan sonra kalan kelimeler sonraki partiyi bekler.

Güncel item her zaman:

```sql
WHERE item_status = 'pending'
ORDER BY queue_position ASC, id ASC
LIMIT 1
```

ile bulunur. Kuyruğun sonuna gönderme, `MAX(queue_position) + 1` atamaktır; yeniden numaralandırma
yapılmaz.

## 8. Attempt oluşturma ve backend tarafından sabitlenen seçenekler

Güncel pending item'ın `current_attempt_token` değeri varsa aynı token/görev döndürülür. Yoksa
backend UUID üretip item'a yazar. Böylece iki sekme aynı güncel görevi aynı token ile görür.

Attempt hazırlama compare-and-set davranışıdır: token yalnızca
`WHERE id=:item_id AND current_attempt_token IS NULL` koşuluyla yazılır. Eşzamanlı istekte update
etkilenen satır sayısı `0` olan taraf kendi ürettiği token'ı kullanmaz; item'ı yeniden okuyup kazanan
token ve seçenekleri döndürür. Token ile option JSON aynı atomik güncellemede yazılır.

### 8.1 Intro

- Tam açılmış `WordCardContent` için hedef kelime verisi döner.
- Option listesi yoktur.

### 8.2 Choice

Soru metni mevcut sırayla üretilir:

1. kursun ana dilindeki anlam,
2. yardımcı dil anlamları,
3. hiç anlam yoksa `definition_target`.

Çeldirici V1 algoritması mevcut davranışın backend karşılığıdır:

- Aynı kurstaki tüm durumların (`new/learning/learned`) kelimeleri aday olabilir.
- Hedef terimin trim + NFC + Unicode casefold edilmiş eşdeğeri hariç tutulur.
- Aynı normalize terime sahip adaylardan en fazla biri kullanılır.
- Rastgele en fazla 3 çeldirici alınır.
- Hedef kelime eklenip liste rastgele karıştırılır.
- En az bir çeldirici yoksa choice attempt oluşturulmaz; item doğrudan typing'e geçer.
- Akıllı puanlama, CEFR/PoS/etiket/karıştırma geçmişi V1 kapsamı dışıdır.

Seçeneklerin ID sırası `current_option_word_ids` içinde saklanır. Response terimleri bu ID'lerden
okur; frontend yeni seçenek üretmez veya karıştırmaz.

Görev okunurken option ID'lerinden biri artık yoksa attempt geçersizleştirilir: token ve liste
temizlenir, aynı choice adımı için yeni attempt/seçenekler transaction içinde oluşturulur. Artık
çeldirici kalmadıysa item typing'e geçirilip typing attempt'i üretilir. Eski token bundan sonra stale'dir.

### 8.3 Typing ve V1 normalizasyonu

Backend yalnızca mevcut güvenli davranışı uygular:

```text
exact = trim → NFC → Unicode casefold
marks_removed = exact → NFD → birleşen işaretleri kaldır
```

- Anlam/tanım typing'inde beklenen cevap lemmadır; kelimeye ait alternatif cevap alanı kaldırılmıştır.
- Maskeli cümle typing'inde beklenen cevap, cümleden maskelenen gerçek yüzey biçimidir (`allow`
  kartı için cümledeki `allows` gibi).
- Tam normalize eşleşme → `correct`; yalnız diyakritik farkı → `minor_typo`.
- Güvenli uzunluk eşiğinde 1–2 Damerau-Levenshtein düzenlemesi → `spelling_typo`.
- İngilizce context'te lemma veya bilinen başka çekim eşleşmesi → `form_mismatch`.
- Diğerleri → `incorrect`.

`minor_typo`, `spelling_typo` ve `form_mismatch` attempt olarak kaydedilir, beklenen/yazılan biçim,
benzerlik ve edit mesafesi frontend'e döner; aynı typing adımı yeni token ile tekrar açılır. Kullanıcı
beklenen biçimi doğru yazınca ilerler. `form_mismatch` review testinde ilk başarısızlık olarak korunur;
yazım/diyakritik düzeltmesi doğru yeniden yazımdan sonra başarıya izin verir. Benzerlik yüzdesi karar
ölçütü değil, yalnız öğretici geri bildirimdir.

Typing prompt'u mümkünse örnek cümlede hedef terimi `___` ile maskeler. İngilizce tek kelimelerde
çıplak terimin yanında yaygın `-s/-es`, `-ed/-ied` ve `-ing` çekimleri de maskelenebilir. Kelime
sınırı korunur; örneğin `art`, `started` içinde yanlışlıkla eşleşmez. Örnek cümlede güvenli bir
eşleşme bulunamazsa anlam/tanım prompt'una düşülür. Bu çekim tanıma yalnız prompt üretimidir;
kullanıcı cevabının kabul kurallarını genişletmez.

Maskelenmiş örnek cümle üretildiğinde ve `example_translation` doluysa task response ayrıca
`prompt_translation` taşır; frontend tam çeviriyi maskeli cümlenin altında gösterir. Çeviri hedef
terimi bağımsız bir ifade olarak içeriyorsa cevabı açığa çıkarmamak için bu alan `NULL` döner.
Anlam/tanım fallback'inde `prompt_translation` her zaman `NULL` olur.

## 9. Durum geçişleri

| Başlangıç | Eylem/sonuç | Yeni durum |
|---|---|---|
| `intro/pending` | intro tamamlandı, soru metni yok | item `completed` |
| `intro/pending` | soru var, çeldirici var | `choice`, kuyruğun sonu |
| `intro/pending` | soru var, çeldirici yok | `typing`, kuyruğun sonu |
| `choice/pending` | doğru seçim | `typing`, kuyruğun sonu |
| `choice/pending` | yanlış seçim | `choice`, kuyruğun sonu |
| `typing/pending` | `correct` | item `completed` |
| `typing/pending` | `minor_typo/spelling_typo/form_mismatch` | aynı typing, yeni attempt |
| `typing/pending` | incorrect, çeldirici var | `choice`, kuyruğun sonu |
| `typing/pending` | incorrect, çeldirici yok | `typing`, kuyruğun sonu |

Her başarılı cevapta eski attempt alanları temizlenir. Sonraki güncel pending item için yeni attempt
aynı transaction'da hazırlanır. Pending kalmadığında session `active` kalır ama response fazı
`summary` olur.

## 10. API sözleşmesi

Tarihsel proje kuralına uygun prefix:

```text
/languages/{course_id}/learning-sessions
```

Router yalnızca HTTP/ownership eşlemesi yapar; iş mantığı yeni `crud/learning_session.py` içinde olur.

### 10.1 `POST .../learning-sessions/current`

Aktif oturumu getirir veya yoksa oluşturur. Tekrar çağrılması yeni parti oluşturmaz.

- `200 OK`: mevcut veya yeni aktif oturum response'u.
- `204 No Content`: aktif oturum yok ve `learning` kelime yok.
- `404`: kurs yok.
- Eşzamanlı create yarışında unique ihlali kullanıcıya sızmaz; kazanan session `200` ile döner.

### 10.2 `POST .../learning-sessions/{session_id}/answer`

Request:

```json
{
  "attempt_token": "uuid",
  "question_type": "choice",
  "selected_word_id": 18,
  "submitted_answer": null
}
```

Pydantic ayrık doğrulaması:

- Intro: seçim ve yazılı cevap yasak.
- Choice: `selected_word_id` zorunlu, yazılı cevap yasak.
- Typing: boş olmayan `submitted_answer` zorunlu, seçim yasak.

Backend session, course, item, step, token ve choice seçeneğini doğrular. Başarılı response:

- değerlendirilen event sonucu,
- doğru/beklenen terim (yanlış veya minor typo geri bildirimi için),
- typing için beklenen yüzey biçimi, ham cevap, benzerlik yüzdesi ve edit mesafesi,
- güncel session fazı, ilerleme/özet sayıları,
- varsa sıradaki sabit görev.

### 10.3 `POST .../learning-sessions/{session_id}/complete`

Request:

```json
{ "learned_word_ids": [12, 14, 15] }
```

Yalnızca `summary` fazında çağrılır. Gönderilen her ID:

- bu session'da `completed` item'a sahip olmalı,
- aynı course'a ait olmalı,
- çağrı anında hâlâ `learning` olmalıdır.

Tek transaction'da seçilen kelimelere mevcut `set_learning_status(..., learned)` mantığının
commit etmeyen iç sürümü uygulanır; `review_stage=0`, ilk tekrar `today+1`, `learned_at` atanır.
Ardından session `completed`, `completed_at=now` olur ve tek commit yapılır. Boş liste geçerlidir;
session tamamlanır, kelimeler `learning` kalır.

Frontend complete yanıtını aldığı anda tamamlanan session'ı artık "sıradaki oturum" olarak saymaz;
bu panel yeni bir aktif session oluşturulana kadar 0 gösterir. Tamamlanan kelimeler aynı anda
"Bugünün kelimeleri" panelinde ✓ durumuyla kalır. Sonraki parti ancak kullanıcının yeni parti
eylemiyle ensure çağrısı yapıldığında oluşturulur.

Bu endpoint idempotenttir: aynı session aynı seçimle yeniden çağrılırsa mevcut tamamlanmış sonucu
`200` döner. Farklı seçimle yeniden çağrı state'i değiştirmez ve `409 SESSION_ALREADY_COMPLETED`
döner. Karşılaştırma `learning_sessions.completed_word_ids` içindeki sıralanmış kanonik listeyle
yapılır; request sırası anlamlı değildir (`[14,12]` ile `[12,14]` aynı seçimdir).

### 10.4 `POST .../learning-sessions/{session_id}/cancel`

- Yalnızca aynı course'a ait `active` session iptal edilir.
- Session `cancelled`; bütün pending item'lar `cancelled`; attempt alanları temizlenir.
- Kelimelerin `learning_status` değerleri değişmez, event'ler korunur.
- Aynı session'a tekrar cancel idempotent `200` döner.
- Completed session'ı cancel etme `409 SESSION_ALREADY_COMPLETED`.

## 11. Response görünümü

Response en az şu kavramları taşımalıdır; frontend DB kolonlarını yorumlayarak faz üretmez:

```text
session: id, course_id, status, phase, created_at, updated_at, completed_at
progress: completed_count, cancelled_count, total_count
summary_items: yalnızca phase=summary iken kelime + oturum hata sayısı
current_task: yalnızca phase=practice iken attempt_token, question_type,
              word, prompt, prompt_translation, options
```

`options` sırası backend'deki JSON sırasıdır. `summary_items` varsayılan seçim davranışı frontend'de
tamamlanan bütün uygun kelimeleri işaretler; backend varsayım yapmaz, açık ID listesi bekler.

## 12. Idempotent replay ve stale attempt ayrımı

### Idempotent replay

Gönderilen `attempt_token` bir `learning_event` üzerinde zaten varsa:

- payload event'in `question_type`, seçim ve ham cevabıyla aynıysa yeni event/state değişikliği yoktur,
- önceki event sonucu ve **güncel** session snapshot'ı `200 OK` döner,
- payload farklıysa token'ın farklı içerikle yeniden kullanımıdır: `409 TOKEN_REUSED`.

### Stale attempt

Token event'te yok ama item'ın `current_attempt_token` değeriyle eşleşmiyorsa cevap eski sekmeden,
geçersizleştirilmiş choice'tan veya ilerlemiş görevden gelmiştir:

- state/event değişmez,
- `409 STALE_ATTEMPT`,
- response detail içinde güncel session snapshot'ı döner.

İki sekme aynı görev açıkken aynı token'ı kullanır: ilk cevap işler, ikincisi aynı payload ise
idempotent replay olur; farklı cevap ise `TOKEN_REUSED` olur.

## 13. Transaction sınırları ve eşzamanlılık

Her public CRUD işlemi transaction sahibi olur; alt yardımcılar commit etmez.

### Ensure/resume transaction'ı

```text
aktif session ara
→ yoksa session + en fazla 5 item oluştur
→ ilk attempt'i oluştur
→ commit
```

Partial unique index yarışını yakalamak için `IntegrityError` sonrası rollback zorunludur.

### Answer transaction'ı

```text
session/item/current attempt doğrula
→ cevabı backend'de değerlendir
→ learning_event INSERT
→ item step/status/queue_position değiştir
→ eski attempt alanlarını temizle
→ sıradaki attempt'i üret
→ session.updated_at güncelle
→ commit
```

Unique `attempt_token` yarışında rollback sonrası event okunur ve idempotent/token-reuse kuralları
uygulanır. Hiçbir ara durum commit edilmez.

### Complete transaction'ı

```text
summary + ID uygunluğu doğrula
→ seçilen kelimeleri learned/SRS başlangıcına geçir
→ kanonik seçimi kaydet
→ session completed yap
→ commit
```

Mevcut `crud.word.set_learning_status()` doğrudan commit ettiği için uygulamada durum mutasyonunu
commit etmeyen bir iç yardımcıya ayırmak gerekir. Router döngü içinde endpoint çağırmaz.

### Cancel transaction'ı

Session ve item iptalleri tek commit'tir.

## 14. Kelime değişiklikleriyle uzlaştırma

Kelime CRUD işlemi ile aktif oturum uzlaştırması aynı transaction'da yapılır.

### Kelime silme

- Hedef item `ON DELETE CASCADE` ile gider; hedef öğrenme/review geçmişi de silinir.
- Silinen kelime geçmiş event'te yalnızca `selected_word_id` ise FK `SET NULL` olur.
- Silinen ID güncel choice JSON'unda bulunuyorsa attempt geçersizleştirilip yeniden üretilir.
- Silinen hedef güncel item ise sıradaki pending item için attempt üretilir.
- Parti yeni kelimeyle doldurulmaz.
- Silme onayı, öğrenme/tekrar geçmişinin de silineceğini 6 UI dilinde belirtmelidir.

### `learning_status` değişikliği

Aktif session item'ının kelimesi `learning` dışına manuel alınırsa:

- item (completed olsa bile) `cancelled` yapılır,
- attempt alanları temizlenir,
- gerekiyorsa sıradaki attempt üretilir,
- session boşalırsa summary fazına geçer.

Kelime sonradan yeniden `learning` yapılırsa cancelled item mevcut partiye geri açılmaz; sonraki
session'ı bekler. Ancak aktif partiye henüz cevap verilmemişse, partiye daha önce hiç girmemiş yeni
`learning` kelimeler boş kapasiteyi 5'e kadar tamamlayabilir. `WordUpdate` course_id taşımadığı için
kelimeyi kurslar arasında taşıma senaryosu yoktur.

### Kelime içeriği güncelleme

Term, anlam veya `definition_target` güncellemesi güncel görevin soru/cevabını değiştirebilir.
Güncellenen kelime aktif attempt'in hedefi veya choice option'larından biriyse attempt token/listesi
geçersizleştirilip aynı step için yeniden üretilir; eski sekme token'ı stale olur. Diğer kart alanı
güncellemelerinde attempt korunur ve response güncel kelime verisini gösterir. Bu uzlaştırma kelime
update transaction'ında yapılır.

## 15. Hata cevapları

Yeni endpoint'ler makinece okunabilir detail kullanır:

```json
{
  "detail": {
    "code": "STALE_ATTEMPT",
    "message": "The learning task is no longer current.",
    "current_session": { "...": "..." }
  }
}
```

| HTTP | Kod | Durum |
|---|---|---|
| 404 | `COURSE_NOT_FOUND` | Course yok |
| 404 | `SESSION_NOT_FOUND` | Session yok veya başka course'a ait |
| 409 | `SESSION_NOT_ACTIVE` | Answer/complete için terminal session |
| 409 | `SESSION_NOT_READY` | Pending item varken complete |
| 409 | `SESSION_ALREADY_COMPLETED` | Completed session'a farklı finalize/cancel |
| 409 | `STALE_ATTEMPT` | Token artık güncel değil |
| 409 | `TOKEN_REUSED` | Aynı token farklı payload ile kullanıldı |
| 409 | `INVALID_OPTION` | Seçim sabit option listesinde değil |
| 409 | `WORD_NOT_ELIGIBLE` | Complete ID'si uygun completed+learning kelime değil |
| 422 | FastAPI validation | Eksik/çelişkili request alanı |

Frontend `api/client.ts`, object detail'i yalnızca stringleştirmek yerine `code` ve opsiyonel
`current_session` bilgisini koruyacak şekilde genişletilmelidir. Yeni kullanıcı metinleri
`apiErrors.ts` ve 6 locale dosyasında eşlenir.

## 16. Migration sözleşmesi

Yeni özellik mevcut `words` veya `review_events` kolonlarını değiştirmez.

1. Üç yeni SQLAlchemy model dosyası eklenir ve `models/__init__.py` içinde import edilir; böylece
   `Base.metadata.create_all()` yeni DB'de ve mevcut DB'de eksik tabloları oluşturur.
2. Model metadata'sında bütün FK, unique ve normal indexler tanımlanır.
3. `ensure_schema()` içinde idempotent learning-session schema yardımcısı çağrılır.
4. Yardımcı en az partial unique index'i `CREATE UNIQUE INDEX IF NOT EXISTS` ile garanti eder.
5. Gerekirse `current_attempt_token` unique index'i ve event indexleri de `IF NOT EXISTS` ile
   doğrulanır; yarım kalmış geliştirme DB'leri kendi kendini onarır.
6. Var olan kelimeler için backfill yoktur. İlk `/current` çağrısı `learning` kelimelerden oturum
   oluşturur.
7. Migration gerçek `lingua.db` dosyasını silmez, yeniden oluşturmaz veya mevcut SRS tarihlerini
   değiştirmez.
8. Migration iki kez çalıştırma testi ve eski şema kopyası üzerinde veri-koruma testi gerekir.

SQLite `ON DELETE SET NULL` için `selected_word_id` nullable tanımlanmalı ve her bağlantıda mevcut
`PRAGMA foreign_keys=ON` davranışı korunmalıdır.

## 17. Frontend sözleşmesi

- `LearnPage` artık `useWords(status=learning)` ile kendi partisini veya choice seçeneklerini kurmaz.
- Yeni typed API ve React Query hook'ları session response'unu kaynak gerçek kabul eder.
- Sayfa mount'unda `POST .../current` çağrılır; `204` mevcut boş ekranı gösterir.
- Answer pending iken buton/input devre dışı kalır; başarı gelmeden UI ilerlemez.
- Network/5xx hatasında aynı görev ve token ekranda kalır, yeniden deneme sunulur.
- `STALE_ATTEMPT` response'undaki current session ile UI kendini eşitler.
- Summary varsayılan olarak uygun bütün completed item'ları seçer; kullanıcı değiştirebilir.
- Complete pending iken çift submit engellenir; backend idempotency yine zorunludur.
- Cancel açık bir `ConfirmProvider` onayından sonra çağrılır.
- Sekme rozeti mevcut `learning` kelime sayısını göstermeye devam eder; parti boyutunu göstermez.

## 18. Test sözleşmesi

Yeni backend test dosyası/dosyaları aşağıdaki grupları kapsamalıdır.

### Oturum oluşturma/kalıcılık

- 0 kelimede `204`, DB'de session yok.
- 1–4 kelimede o kadar item; 5+ kelimede tam 5 item.
- En eski `created_at,id` sırası seçilir.
- Aynı course için tekrar current çağrısı aynı session/item/token'ı döndürür.
- Başka course bağımsız session oluşturur.
- Partial unique index iki aktif session'ı engeller.
- Eşzamanlı create yarışı tek session ile sonuçlanır.

### Kuyruk ve geçişler

- Intro sonrası choice/typing/complete dalları.
- Choice doğru → typing; yanlış → choice ve kuyruk sonu.
- Typing doğru/minor → completed.
- Typing yanlış → choice veya typing ve kuyruk sonu.
- Queue position boşlukları sıralamayı bozmaz.
- Son pending item tamamlanınca phase summary olur.

### Seçenekler

- Hedef her option listesinde tam bir kez bulunur.
- En fazla 3 benzersiz normalize çeldirici bulunur.
- Course dışı kelime option olamaz.
- Refresh/current aynı token ve sırayı döndürür.
- Silinmiş option attempt'i yeniler; eski token stale olur.
- Geçersiz `selected_word_id` event/state üretmez.

### Olaylar ve cevap değerlendirme

- Her başarılı intro/choice/typing cevabı tek doğru event üretir.
- Client'ın sonuç belirlemesine izin verilmez.
- Case/trim/NFC eşleşmesi correct; yalnız diyakritik farkı minor; diğer cevap incorrect.
- Typing ham cevabı aynen saklanır.
- Choice seçilen ID'yi saklar.

### Idempotency/stale

- Aynı token+aynı payload ikinci kez event/state üretmeden 200 döner.
- Aynı token+farklı payload `TOKEN_REUSED`.
- Event'te olmayan eski token `STALE_ATTEMPT` ve güncel snapshot.
- İki sekmenin aynı token yarışı tek event üretir.
- Transaction ortasında zorlanan hata event ve item değişikliğini birlikte rollback eder.

### Complete/cancel

- Pending item varken complete reddedilir.
- Uygun alt küme learned olur ve ertesi gün SRS başlar.
- Seçilmeyen kelimeler learning kalır.
- Boş seçim session'ı tamamlar.
- Complete tek transaction'dır; hata bütün kelime/session değişikliklerini rollback eder.
- Aynı finalize idempotent; farklı finalize 409.
- Cancel kelime durumunu değiştirmez, pending item/attempt'leri kapatır.

### Silme/durum değiştirme/izolasyon

- Hedef kelime silme item + learning/review event cascade'ini doğrular.
- Çeldirici silme event'i korur, selected ID'yi null yapar.
- Aktif item kelimesini new/learned yapmak item'ı cancel eder ve kuyruğu uzlaştırır.
- Silme sonrası parti yeni kelimeyle doldurulmaz.
- Başka course'un session/word/option ID'leri 404/409 ile reddedilir.
- Course silme üç yeni tabloyu cascade siler.

### Migration

- Boş DB'de tablolar/indexler oluşur.
- Mevcut DB verisi korunur.
- `ensure_schema()` iki kez güvenle çalışır.
- Partial unique ve FK `CASCADE/SET NULL` davranışları gerçek SQLite üzerinde doğrulanır.

Frontend'de test framework'ü olmadığı için uygulama aşamasında `npm run build` zorunludur; ayrıca
manuel doğrulama matrisi: refresh, backend geçici offline, iki sekme, cancel, boş seçim, silinen
çeldirici ve 6 UI dilindeki yeni hata/onay metinleri.

## 19. Kabul kriterleri

Özellik ancak aşağıdakilerin tamamı sağlandığında bitmiş sayılır:

1. Kurs başına DB tarafından güvence altına alınmış en fazla bir aktif session vardır.
2. Refresh veya tarayıcıyı yeniden açma aynı parti, kuyruk, görev token'ı ve choice sırasını getirir.
3. Parti başladıktan sonra yeni kelimeyle genişlemez veya eksilen kelimenin yerine doldurulmaz.
4. Frontend seçenek üretmez; backend option listesini üretir, saklar ve doğrular.
5. Her cevap event ve state geçişiyle tek transaction'da işlenir.
6. Başarısız request'te frontend ilerlemez ve hiçbir kısmi DB değişikliği kalmaz.
7. Aynı başarılı request'in tekrarı tek event oluşturur; eski/farklı attempt state'i değiştiremez.
8. Summary kullanıcı onayı olmadan hiçbir kelimeyi learned yapmaz.
9. Complete seçilen kelimeleri ve SRS başlangıcını session kapanışıyla atomik kaydeder.
10. Silme ve manuel status değişiklikleri aktif session'ı tanımlı biçimde uzlaştırır.
11. Course izolasyonu bütün yeni endpoint ve FK'lerde korunur.
12. Eski `review` modu ve 1/3/7/14/30 günlük SRS davranışı değişmez.
13. Migration mevcut `lingua.db` verisini ve SRS tarihlerini korur, idempotent çalışır.
14. Backend test paketi ve frontend build başarılıdır.
15. Yeni UI metinleri 6 locale'de bulunur ve anahtar sayıları eşittir.

## 20. Uygulama dosya haritası (gelecek çalışma için)

Bu sözleşme uygulanırken beklenen dokunuş alanları:

```text
backend/app/models/learning_session.py
backend/app/models/learning_session_item.py
backend/app/models/learning_event.py
backend/app/models/__init__.py
backend/app/schemas/learning_session.py
backend/app/crud/learning_session.py
backend/app/routers/learning_sessions.py
backend/app/main.py
backend/app/database.py
backend/app/crud/word.py              # commit-siz status helper + uzlaştırma
backend/app/routers/words.py           # delete/status/update transaction entegrasyonu
backend/tests/test_learning_sessions.py
backend/tests/test_learning_session_migration.py (veya uygun mevcut test dosyası)

frontend/src/types/index.ts
frontend/src/api/learningSessions.ts
frontend/src/hooks/useLearningSession.ts
frontend/src/pages/LearnPage.tsx
frontend/src/api/client.ts
frontend/src/lib/apiErrors.ts
frontend/src/i18n/{en,tr,it,es,de,fr}.json
```

Katman akışı `routers → crud → models` olarak kalır; router'a kuyruk, değerlendirme veya
transaction iş mantığı yazılmaz.

### 22 Eylül — Salt-okunur öğrenme özeti

`GET /languages/{course_id}/learning-sessions/overview` yalnızca `{ active_session }` döner.
Aktif oturum yoksa null; kurs yoksa 404. CRUD overview mevcut session_snapshot okumasını
kullanır; oturum/attempt oluşturmaz, eksik partiyi tamamlamaz ve uzlaştırma çalıştırmaz.
StudyPage bu sorguyla kaldığı yeri gösterir. Başlatma yalnız mevcut POST current ile olur.


</details>
