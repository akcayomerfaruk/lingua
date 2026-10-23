# 07 — Tarihsel Kalıcı tekrar V3 sözleşmesi

Durum: 23 Ekim 2026 itibarıyla **üretimde emekliye ayrılmış motor**.
Bu dosya mevcut uygulamanın nasıl çalışacağını belirlemez.
Güncel ders [12](12-learning-path-contract.md), durum/takvim/istatistik ve
veri güvenliği [13](13-reliability-contract.md) içindedir.

## Güncel uyumluluk sınırı

Üretimde `/review-sessions` yolları OPTIONS dışındaki yöntemlerde 410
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

# 07 — Test Tabanlı Kalıcı Tekrar Oturumu V3 Sözleşmesi

8 Ekim 2026: `reviewed_today`, SQLite'ın UTC olay tarihlerini yerel günün UTC
başlangıç/bitiş sınırlarıyla sorgular; gece yarısında yeni tekrar listeden kaybolmaz.

> **Durum:** Uygulandı; bu belge aynı zamanda o tarihteki davranış sözleşmesiydi.
>
> Bu belge eski `Biliyordum / Unuttum` flashcard akışının yerine geçen V3 tekrar sistemini
> tanımlar. Aralıklar `1 → 3 → 7 → 14 → 30` olarak kalır; 30 gün sonrasında bakım tekrarı, FSRS,
> AI değerlendirmesi ve günlük toplam kelime sınırı yoktur.

## 1. Amaç

Tekrar modu öz değerlendirme yerine gerçek üretim testi yapmalı; yarım oturumu kaybetmemeli;
gecikmiş tekrarları cezalandırmadan biriktirmeli; başarısız kelimeleri oturum sonunda düzeltmeli ve
takvim kararını kullanıcıya bırakmalıdır. Öğren, Tekrar ve İstatistik ekranları aynı günlük aktivite
kaynağını farklı sunumlarla göstermelidir.

## 2. Bağlayıcı ürün kararları

- Oturum başına en fazla 5 kelime.
- Yarım aktif oturum varsa yeni oturum açılmaz.
- `next_review_date <= yerel bugün` olan bütün kelimeler uygundur; günlük toplam sınır yoktur.
- Parti sırası: `next_review_date ASC → review_stage ASC → word.id ASC`.
- Her kelimede iki yazma testi: anlamdan üretim ve bağlamdan üretim.
- Eksik anlam veya örnek cümle ilgili testi otomatik geçirir; ikisi de eksikse kelime başarılıdır.
- Alternatif cevaplar ve minor-typo kuralları Öğren moduyla aynıdır.
- Testlerden biri yanlışsa kelime başarısızdır; sonraki doğru cevap ilk yanlışı silmez.
- Başarısız düzeltmeler bütün ilk testler bittikten sonra, kelime bazında yapılır.
- Düzeltme: kartı incele → choice → typing; doğruya kadar tekrar veya `Şimdilik geç`.
- Başarısızlık kararı kelime bazında: `Yarın yeniden test et` veya `Programı baştan başlat`.
- İptalde kesinleşmiş kelime sonuçları korunur; sonuçlanmamış kelimeler due kalır.
- Oturum sonuç ekranındaki her kelime tıklanabilir; tam kart panelde açılır.
- Normal gecikmiş başarı bir sonraki tarihi gerçek çalışma gününden hesaplar.
- Başarısızlık telafisi başarıyla sonuçlanırsa asıl planlanan tarih çapası korunur.
- 30 günlük başarıdan sonra `review_stage=5`, `next_review_date=NULL`; bakım yoktur.
- Gün, session başlangıcına değil kelime sonucunun kesinleştiği yerel zamana göre belirlenir.

## 3. Mevcut modelden fark

Bugünkü sistem:

- due listesini frontend'de dondurur,
- yalnız terim → gizli kart gösterir,
- client'ın gönderdiği `known/forgot` sonucuna güvenir,
- her cevapta Word SRS alanlarını hemen değiştirir,
- `review_events` içinde yalnız `word_id/course_id/result/reviewed_at` tutar.

V3'te backend parti, görev, cevap değerlendirmesi, düzeltme ve takvim kararının kaynak gerçeğidir.
Eski `POST .../words/{id}/review` endpoint'i yeni UI tarafından kullanılmaz; uyumluluk süresinden
sonra kaldırılabilir. Eski event satırları değiştirilmez.

## 4. SRS alanları ve tarih semantiği

Mevcut alanlar korunur:

```text
words.learning_status
words.review_stage
words.next_review_date
words.learned_at
```

Yeni alan:

```text
words.review_retry_anchor_date DATE NULL
```

Anlamı:

- `NULL`: sıradaki due normal plandır.
- Dolu: kelime başarısız bir planlı tekrarın günlük telafi testindedir; değer başarısız olunan
  tekrarın asıl planlanan tarihidir.

`review_stage` mevcut anlamını korur:

```text
stage 0 due → başarı → stage 1, +3 gün
stage 1 due → başarı → stage 2, +7 gün
stage 2 due → başarı → stage 3, +14 gün
stage 3 due → başarı → stage 4, +30 gün
stage 4 due → başarı → stage 5, program tamamlandı
```

Kelime ilk `learned` olduğunda stage 0 ve ertesi gün due olur.

## 5. Tarih hesapları

### 5.1 Normal ve gecikmiş ilk-deneme başarısı

Çalışma günü esas alınır:

```text
due: 12 Temmuz
gerçek başarı: 14 Temmuz
sonraki aralık: 7
next_review_date: 21 Temmuz
```

İşlem:

```text
review_stage += 1
next_review_date = local_today + INTERVALS[new_stage]
review_retry_anchor_date = NULL
```

Son stage başarıysa `next_review_date=NULL`.

### 5.2 Başarısızlık → yarın yeniden test

```text
review_stage değişmez
review_retry_anchor_date = mevcut anchor varsa o; yoksa item.scheduled_date
next_review_date = local_today + 1
```

Art arda başarısızlıklarda anchor değişmez, yalnız `next_review_date` bir sonraki yerel güne gider.

### 5.3 Telafi testinde başarı

```text
new_stage = review_stage + 1
candidate = review_retry_anchor_date + INTERVALS[new_stage]
next_review_date = max(candidate, local_today + 1)
review_retry_anchor_date = NULL
```

Örnek: 14 Temmuz planı yanlış, 15 Temmuz telafi doğru, yeni aralık 14 gün → 28 Temmuz.

Son stage telafi başarısı programı tamamlar; tarih `NULL` olur.

### 5.4 Programı baştan başlat

```text
review_stage = 0
review_retry_anchor_date = NULL
next_review_date = local_today + 1
```

## 6. Veri modeli

### 6.1 `review_sessions`

| Alan | Kural |
|---|---|
| `id` | PK |
| `course_id` | FK Course, CASCADE, index |
| `status` | `active | completed | cancelled` |
| `created_at/updated_at/completed_at` | timestamp |

SQLite partial unique index kurs başına tek aktif session'ı garanti eder:

```sql
CREATE UNIQUE INDEX uq_review_sessions_active_course
ON review_sessions(course_id) WHERE status='active';
```

### 6.2 `review_session_items`

| Alan | Kural |
|---|---|
| `id/session_id/word_id` | PK + CASCADE FK'ler; session-word unique |
| `scheduled_date` | Session'a alınırken Word.next_review_date; değişmez takvim kanıtı |
| `stage_at_start` | Session başındaki review_stage |
| `item_status` | `pending | initial_failed | remediation | awaiting_decision | completed | cancelled` |
| `current_step` | `meaning | context | remediation_card | remediation_choice | remediation_typing` |
| `meaning_result/context_result` | `pending | correct | minor_typo | spelling_typo | form_mismatch | incorrect | skipped_missing_data` |
| `failure_action` | `NULL | retry_tomorrow | restart` |
| `queue_position` | FIFO sırası; boşluklar geçerli |
| `current_attempt_token` | nullable unique UUID |
| `current_option_word_ids` | choice için nullable JSON |
| `finalized_at` | kelime sonucunun yerel gününü belirleyen UTC timestamp |

Item sonucunun kesinleşmesi session tamamlanmasını beklemez. Böylece iptalde bitmiş kelimeler
korunur.

### 6.3 `review_attempts`

Her test/düzeltme cevabı değişmez olaydır:

```text
id, course_id, session_id, session_item_id, word_id
attempt_token UNIQUE
question_type: meaning | context | remediation_choice | remediation_typing
result: correct | minor_typo | spelling_typo | form_mismatch | incorrect | skipped_missing_data | skipped_by_user
selected_word_id nullable SET NULL
submitted_answer nullable
expected_answer, similarity_percent, edit_distance nullable
created_at
```

Backend result'i hesaplar; client result göndermez. Hedef kelime silinirse item/attempt geçmişi
CASCADE silinir; yalnız selected çeldirici silinirse ID `NULL` olur.

### 6.4 `review_events` genişlemesi

`review_events` her kesinleşmiş kelime sonucu için tek özet satır olmaya devam eder. Eski satırlar
korunur. Nullable yeni kolonlar:

```text
session_id, session_item_id
result: success | failed_retry | failed_restart | legacy known/forgot
scheduled_date
completed_stage
next_stage
next_review_date
meaning_result
context_result
failure_action
reviewed_at
```

Yeni item ancak SRS sonucu kesinleşince bir ReviewEvent üretir. Attempt sayısı istatistikte tekrar
sayısını şişirmez; günlük `reviewed` sayımı final ReviewEvent sayısıdır.

## 7. Session fazları

DB kolonu yerine item durumlarından türetilir:

```text
pending initial test var                    → testing
ilk testler bitti, başarısız/düzeltme var   → results_remediation
bütün item'lar completed/cancelled          → terminal-ready
session status terminal                     → terminal
```

Results ekranı testing bitince açılır. Bütün kelimeler buton/kart satırı olarak görünür. Kullanıcı
tam kart panelini istediği zaman açabilir. Başarısız satırda `Düzelt` aksiyonu bulunur.

## 8. İlk test akışı

İlk testler iki toplu geçiş halinde çalışır: önce partideki bütün uygun `meaning` soruları
`queue_position` sırasıyla tamamlanır, ardından bütün uygun `context` soruları yine aynı sırayla
çalışır. Böylece bir kelimenin meaning sorusundan hemen sonra kendi context sorusuna geçilmez.

Her item için:

1. **Meaning typing:** ana dil anlamı; yoksa yardımcı anlamlar; hiçbiri yoksa
   `skipped_missing_data` event'i ve context'e geçiş.
2. **Context typing:** örnek cümlede bağımsız hedef terim `___` olur; doğru cevap maskelenen gerçek
   yüzey biçimidir. Uygun cümle/eşleşme yoksa `skipped_missing_data` event'i.
3. Yazım/diyakritik farkı doğru biçim yeniden yazılana kadar aynı attempt türünü tekrarlar.
   `form_mismatch` da doğru yeniden yazmayı ister ancak ilk başarısızlık olarak korunur.
4. İki final sonuçtan biri `incorrect|form_mismatch` ise `initial_failed`, aksi halde başarı kesinleşir.

İki alan da eksikse iki skip event'i oluşur ve kelime başarılı sayılır. UI bunu normal doğru olarak
gizlemez; sonuç satırında `Bilgi eksikliği nedeniyle otomatik geçildi` gösterir.

Cevap normalizasyonu, accepted answers, Unicode sınırı ve minor typo Learn motoruyla ortak helper'a
taşınır; iki mod farklı doğruluk üretmez.

Ortak motor `minor_typo | spelling_typo | form_mismatch` ayrımını yapar; response yazılan ve beklenen
biçimi, Damerau-Levenshtein benzerliğini ve edit mesafesini taşır. Bu üç sonuçta frontend farkı
gösterir ve kullanıcı doğru biçimi bir kez yeniden yazar. Yüzde yalnız geri bildirimdir.

Context task'ı maskeli cümleyle birlikte varsa tam `example_translation` değerini
`prompt_translation` olarak döndürür; frontend bunu cümlenin altında gösterir. Çeviri hedef terimi
bağımsız ifade olarak içeriyorsa cevabı açığa çıkarmamak için gösterilmez.

## 9. Başarıyı kesinleştirme

İkinci test/skip tamamlandığı transaction'da:

```text
attempt ekle
→ iki sonuç başarılı mı doğrula
→ normal/telafi tarih formülünü uygula
→ Word SRS alanlarını değiştir
→ ReviewEvent success ekle
→ item completed + finalized_at
→ sıradaki attempt'i hazırla
→ commit
```

Kart panelini açmak veya kapatmak SRS state'i değiştirmez.

## 10. Başarısız düzeltme ve karar

İlk testler bittikten sonra başarısız kelime kullanıcı tarafından açılır:

```text
remediation_card
→ remediation_choice
→ remediation_typing
```

- Card adımı tam `WordCardContent` gösterir; kullanıcı devam eder.
- Choice, ana dil anlamı/yardımcı anlam/tanım sırasındaki cevap-gizleyen ipucunu gösterir;
  seçenekler Learn V2 puanlamasıyla backend'de sabitlenir. İpucu olmadan yalnız seçenek listesi
  gösterilmez.
- Choice yanlışsa doğru gösterilip choice/typing akışı devam eder.
- Typing adımı cevabı başlıkta göstermez. Öncelikle hedef kelimenin maskelendiği örnek cümleyi;
  güvenli cümle üretilemiyorsa anlam/tanım ipucunu gösterir. Typing yanlışsa doğru gösterilir ve
  aynı cevap-gizleyen ipucuyla yeni typing attempt'i oluşturulur.
- Typing'deki diyakritik/yazım/çekim farkı da aynı soruda doğru yeniden yazma ister; remediation'ın
  ilk başarısızlık sonucu bu düzeltmeyle başarıya çevrilmez.
- Remediation typing maskeli örnek cümle kullanıyorsa aynı güvenli `prompt_translation` davranışını
  uygular; anlam/tanım fallback'inde çeviri gösterilmez.
- `Şimdilik geç`, `skipped_by_user` attempt'i oluşturup karara geçirir.
- Doğru typing de karara geçirir; ilk başarısızlığı başarıya çevirmez.

Karar ekranı yalnız bu kelime içindir:

```text
Yarın yeniden test et → retry_tomorrow
Programı baştan başlat → restart
```

Karar transaction'ı tarih formülünü uygular, tek final ReviewEvent üretir, item'ı completed yapar.
Toplu karar endpoint'i yoktur.

## 11. İptal semantiği

Oturum manuel iptal edilebilir:

- `completed` item'ların Word/Event sonuçları korunur.
- Kararı kesinleşmiş başarısız item'lar zaten completed olduğundan korunur.
- Pending/initial_failed/remediation/awaiting_decision item'lar `cancelled` olur.
- Bu sonuçlanmamış kelimelerin Word SRS alanları değiştirilmez; eski due tarihleriyle due kalırlar.
- Session `cancelled` olur; yeni session yalnız hâlâ due kelimeleri seçer.
- Completed session cancel edilemez; tekrar cancel idempotenttir.

## 12. Due seçimi ve parti

Yeni session oluştururken:

```sql
learning_status='learned'
AND next_review_date IS NOT NULL
AND next_review_date <= local_today
ORDER BY next_review_date, review_stage, id
LIMIT 5
```

12 ve 13 Temmuz due kelimeleri 14 Temmuz'da birlikte uygundur. Kaçırılan gün event veya başarısızlık
üretmez. İlk 5 tamamlanınca kullanıcı yeni session açarak sonraki 5'e geçebilir.

## 13. Endpoint sözleşmesi

Prefix:

```text
/languages/{course_id}/review-sessions
```

### Session

```text
GET  /overview                 aktif oturum + bütün bekleyen/due kelimelerin durum görünümü
POST /current                  aktif session'ı getir veya due ilk 5'ten oluştur; yoksa 204
POST /{id}/answer              current attempt'i değerlendir
POST /{id}/items/{item}/open-remediation
POST /{id}/items/{item}/decision   {action: retry_tomorrow|restart}
POST /{id}/cancel
POST /{id}/complete            bütün item terminalse session'ı kapat
```

Answer, Learn session ile aynı idempotent/stale ayrımını kullanır:

- aynı token + aynı payload → 200 replay, yeni state yok,
- aynı token + farklı payload → 409 `TOKEN_REUSED`,
- event'te olmayan eski token → 409 `STALE_ATTEMPT` + current snapshot,
- network hatasında frontend ilerlemez.

### Aktivite

Tek kaynak endpoint:

```text
GET /languages/{course_id}/activity?day=YYYY-MM-DD
```

Response:

```text
day
learned_words[]       learned_at yerel güne eşit
reviewed_words[]      final ReviewEvent yerel güne eşit; aynı item tek satır
counts: learned, reviewed, advanced, retry_tomorrow, restarted, graduated
```

`GET /learning-sessions/overview` ve `GET /review-sessions/overview` salt-okunur görünüm
endpoint'leridir. Session başlatmaz veya state değiştirmezler:

```text
learning overview:
  active_session_items[]
  waiting_learning_words[]
  learned_today[]

review overview:
  active_session_items[]
  waiting_due_words[]          aktif 5'linin dışında kalan bütün due/backlog
  reviewed_today[]
```

Her satır backend tarafından hesaplanan `display_status` taşır; frontend Word/SRS alanlarından
durum tahmin etmez.

`day` verilmezse backend yerel bugünü kullanır. Gelecek gün 400; başka course verisi dönmez.

## 14. Oturum, kuyruk ve günlük paneller

### Öğren sayfası

Üstte iki buton bulunur:

```text
Öğrenilecekler (n)
Bugün öğrenilenler (n)
```

`Öğrenilecekler` paneli session başlamadan da açılabilir. Önce aktif session'ın sabit 1–5 kelimesi,
sonra sonraki partileri bekleyen bütün `learning` kelimeler gösterilir. Durum işaretleri:

```text
○ Henüz çalışılmadı
● Şu anda çalışılıyor
✓ Oturum egzersizi tamamlandı
! Yeniden çalışılacak
🌱 Bugün öğrenildi
```

Her kelime satırı butondur; tıklanınca tam WordCardContent paneli açılır. Öğren modunda önceden
kart görmek kısıtlanmaz.

`Bugün öğrenilenler` paneli:

- kelime, ana anlam, learned saati, learning-session hata sayısı, ilk tekrar tarihi,
- satıra tıklayınca tam WordCardContent.

### Tekrar sayfası

Üstte iki buton bulunur:

```text
Tekrar edilecekler (n)
Bugün tekrar edilenler (n)
```

`Tekrar edilecekler` paneli session başlamadan da bütün `next_review_date <= bugün` kelimeleri
gösterir; ilk 5 session grubunda, kalanlar sonraki parti bekleyenler grubundadır. Durum işaretleri:

```text
○ Henüz tekrar edilmedi
● Şu anda test ediliyor
! Oturum sonunda düzeltilecek / karar bekliyor
✓ Bugün tekrar edildi ve ilerledi
↻ Yarın yeniden test edilecek
↺ Programı baştan başladı
★ 30 günlük programı tamamladı
```

Kullanıcının açık tercihi gereği bekleyen kelime adları maskelenmez. Satıra tıklanınca tam kart
açılabilir; bunun yaklaşan üretim testinin cevabını gösterebileceği kabul edilmiş bir kullanıcı
özgürlüğü tercihidir.

`Bugün tekrar edilenler` paneli:

- kelime/anlam, kesinleşme saati,
- meaning/context sonucu veya otomatik geçiş,
- önceki → yeni stage, sonraki tarih,
- başarısızlık kararı,
- tıklanınca tam kart ve attempt ayrıntısı.

### İstatistik sayfası

Seçili yerel gün için iki ayrı grup:

```text
Öğrenilenler
Tekrar edilenler
```

Üslup:

- `İlerledi`, `Yarın yeniden`, `Baştan başladı`, `Programı tamamladı`,
- `başarısız/kötü` gibi cezalandırıcı başlıklar kullanılmaz,
- günlük toplamlar final event sayar, attempt saymaz.

Gece yarısında paneller yeni yerel güne geçer; eski gün Stats day görünümünde kalır.

Panel bileşeni Öğren/Tekrar/Stats arasında ortaktır: liste satırları buton biçiminde, detay kartı
panel içi geri dönüşlü, Escape/dış tıklama ile kapanan ve mobilde tam genişlikte olmalıdır.

## 15. Response görünümü

Frontend DB durumlarını kendi yorumlamaz. Session response en az:

```text
session id/status/phase/timestamps
progress total/tested/completed/needs_remediation
current_task attempt_token/question_type/word/prompt/prompt_translation/options
answer result/correct_term/expected_answer/submitted_answer/similarity_percent/edit_distance
result_items[] word, meaning/context result, item status, scheduled date,
               stage at start/current, next date, failure action, finalized time
```

Tam kart verisi mevcut WordRead biçimindedir.

## 16. Hata kodları

Makinece okunabilir detail:

```text
COURSE_NOT_FOUND, SESSION_NOT_FOUND, SESSION_NOT_ACTIVE
SESSION_NOT_READY, STALE_ATTEMPT, TOKEN_REUSED, INVALID_OPTION
ITEM_NOT_FOUND, ITEM_NOT_REMEDIABLE, ITEM_NOT_AWAITING_DECISION
INVALID_REVIEW_ACTION, WORD_NOT_DUE
```

409 hataları state değiştirmez; stale response güncel session snapshot'ı taşır. Bütün yeni kullanıcı
metinleri 6 locale'e eklenir.

## 17. Transaction sınırları

- Session create: session + en fazla 5 item + ilk attempt tek transaction.
- Answer: attempt + item geçişi + gerekiyorsa Word SRS + final ReviewEvent + next attempt tek transaction.
- Failure decision: Word tarih/stage + final ReviewEvent + item complete tek transaction.
- Cancel: yalnız sonuçlanmamış item/session durumları tek transaction; tamamlanmış sonuçlara dokunmaz.
- Complete: terminal item kontrolü + session kapanışı tek transaction.
- Public CRUD transaction sahibidir; helper'lar commit etmez.
- Word silme/status değişikliği Learn session ile birlikte Review session'ı da aynı commit içinde uzlaştırır.

## 18. Kelime değişiklikleri

- Hedef kelime silinirse açık review item, attempts ve events mevcut CASCADE politikasıyla silinir.
- Choice çeldiricisi silinirse selected ID null olur; açık attempt yenilenir, eski token stale olur.
- Learned kelime `new/learning` yapılırsa açık review item iptal edilir; SRS ve retry anchor temizlenir.
- Term/anlam/örnek/accepted answer değişirse ilgili açık attempt yeniden üretilir.
- Parti eksilen kelimenin yerine yeni kelimeyle doldurulmaz.

## 19. Migration

1. Yeni ReviewSession, ReviewSessionItem ve ReviewAttempt modelleri `Base.metadata`ya import edilir.
2. `words.review_retry_anchor_date` idempotent ALTER ile eklenir; mevcut satırlar `NULL` kalır.
3. Mevcut aktif SRS kelimelerinin `next_review_date/review_stage` değerleri aynen korunur.
4. `review_events` nullable V3 kolonları idempotent ALTER ile eklenir; eski `known/forgot` satırları
   legacy olarak korunur ve session'a bağlanmaz.
5. Partial unique/index/FK'ler `ensure_schema()` tarafından `IF NOT EXISTS` ile garanti edilir.
6. Gerçek `lingua.db` silinmez veya yeniden seed edilmez.
7. Migration iki kez çalışma ve eski event/SRS koruma testleri zorunludur.

## 20. Test matrisi

### Session/due

- 0 due → 204; 1–4 ve 5+ parti boyutları.
- Eski due → stage → id sırası; farklı course izolasyonu.
- Aynı current çağrısı aynı session/task; partial unique yarış testi.
- 12/13 Temmuz backlog'u 14'ünde birlikte uygun; missed day failure üretmez.

### İki test

- Meaning ve context correct/minor/incorrect kombinasyonlarının başarı tablosu.
- Meaning/context eksikliği ayrı skip; ikisi eksikse otomatik başarı ve event görünürlüğü.
- Accepted answers iki testte; Unicode/noktalama sınırları.
- Bir test yanlışsa ikinci doğru olsa da initial_failed.

### Tarih

- Normal on-time ve overdue başarı bugün + yeni interval.
- Failure retry anchor korunur; art arda failure anchor'ı değiştirmez.
- Telafi başarı `max(anchor+interval, today+1)`.
- Restart stage0/tomorrow/anchor null.
- Stage4 success normal ve telafide programı bitirir.

### Remediation/karar

- İlk testler bitmeden remediation yok.
- Card → choice → typing; wrong loop; `Şimdilik geç`.
- Düzeltme doğru olsa bile final result success olmaz.
- Her başarısız item ayrı decision; toplu endpoint yok.

### İptal/kalıcılık

- Refresh aynı attempt/options/state.
- İptalde finalized Word/Event korunur; unfinished due kalır.
- Yeni session yalnız unfinished due kelimeleri alır.
- Idempotent replay, token reuse, stale ve transaction rollback.

### Günlük aktivite

- learned_at yerel gün dönüşümü.
- final ReviewEvent bir satır; attempt sayısı reviewed sayısını şişirmez.
- 23:58 session/00:05 finalize yeni güne girer.
- Bugün panelleri ve geçmiş day response'u aynı kaynak/sayıları verir.
- Legacy known/forgot event'leri kaybolmaz.

### Frontend

- Production build, 6 locale eşitliği.
- Manuel: refresh, iki sekme, backend offline, iki test, eksik veri skip, remediation/skip,
  iki karar, iptal, backlog >5, kart paneli, bugün panelleri ve Stats day grupları.

## 21. Kabul kriterleri

1. Kurs başına en fazla bir aktif review session DB tarafından garanti edilir.
2. Oturum/attempt refresh ve tarayıcı kapanışında kaybolmaz.
3. Due/backlog seçimi sözleşmedeki sıra ve 5'li partiyle yapılır.
4. İki yazma testi backend tarafından değerlendirilir; accepted answers ortak motoru kullanır.
5. Eksik aşamalar görünür skip event'iyle otomatik geçer.
6. İlk yanlış sonuç sonraki düzeltmeyle silinmez.
7. Remediation yalnız ilk testler bitince ve kelime bazında çalışır.
8. Retry/restart tarih formülleri ve anchor davranışı testlerle sabittir.
9. İptal kesinleşmiş sonuçları geri almaz, unfinished kelimeleri due bırakır.
10. 30 günlük başarı programı bitirir; bakım tekrarı oluşturmaz.
11. Öğren/Tekrar günlük panelleri ve Stats day aynı aktivite endpoint'ini kullanır.
12. Gece yarısı yerel finalize gününe göre sınıflanır.
13. Eski SRS kelimeleri ve review_events migration'da korunur.
14. Eski ReviewPage `known/forgot` UI'si tamamen kaldırılır.
15. Backend testleri ve frontend build geçer; 6 locale anahtarları eşittir.

## 22. Gelecek uygulama dosya haritası

```text
backend/app/models/review_session.py
backend/app/models/review_session_item.py
backend/app/models/review_attempt.py
backend/app/models/review_event.py
backend/app/models/word.py
backend/app/schemas/review_session.py
backend/app/crud/review_session.py
backend/app/crud/word.py
backend/app/crud/stats.py (veya yeni activity.py)
backend/app/routers/review_sessions.py
backend/app/routers/activity.py
backend/app/database.py / main.py / models/__init__.py
backend/tests/test_review_sessions.py
backend/tests/test_activity.py

frontend/src/api/reviewSessions.ts / activity.ts
frontend/src/hooks/useReviewSession.ts / useActivity.ts
frontend/src/pages/ReviewPage.tsx
frontend/src/pages/LearnPage.tsx
frontend/src/pages/StatsPage.tsx
frontend/src/components/ActivityPanel.tsx
frontend/src/types/index.ts
frontend/src/api/client.ts / lib/apiErrors.ts
frontend/src/i18n/{en,tr,it,es,de,fr}.json
```

Katman akışı `routers → crud → models` olarak kalır. Router kuyruk, cevap, SRS tarihi veya
transaction iş mantığı içermez.


</details>
