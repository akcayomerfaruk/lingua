# 00 — Genel bakış

Güncelleme: 23 Ekim 2026. Bu belge güncel ürün kapsamını anlatır.
Teknik davranışta [13](13-reliability-contract.md), ekranlarda
[12](12-learning-path-contract.md), tasarımda [08](08-notebook-design.md) esas alınır.

## Amaç

Lingua tek kullanıcılı, yerel bir dil öğrenme defteri ve çalışma yardımcısıdır.
Kişisel kelime ve konuları saklar; AI destekli çalışma, tekrar takvimi ve
istatistik sağlar. Hazır müfredat, zorunlu konu sırası veya bilgi profili dayatmaz.
AI kullanımı yalnız form doldurmayla sınırlı değildir: metin üretimi,
değerlendirme, sohbet, canlı konuşma ve dinleme sesi de kapsamdadır.

## Kurs ve kayıtlar

Kurs = hedef dil + ana dil + 0–3 yardımcı dil. Aynı dil kombinasyonu tekrar
oluşturulamaz. Kayıtlar kursa bağlıdır. Dil kataloğu ile kurs farklı tablolardır;
API'deki `course_id` gerçek kurs kimliğidir. Kurs oluşturulduktan sonra hedef,
ana/yardımcı diller ve kapak rengi değiştirilemez; sıralama ve onaylı silme vardır.

Kelime anlamları `word_meanings` içindedir. Aynı terim farklı anlamlarla
birden fazla kayıt olabilir. Kelime/konu UID'leri oluşturulunca atanır ve
düzenlemede korunur. Konular kişisel liste defteridir; Kanban değildir.
Her iki kayıt türünde `new / learning / reviewing / learned` durumları kullanılır.

## Kullanıcı akışı

1. Defterlerim üzerinden defter aç veya oluştur; Bugün gündemi açık deftere aittir.
2. Kelime/konu ekle; gerekirse AI önerisini gözden geçirip kaydet.
3. Öğrenme veya tekrar seçicisinden kaydı aç. Ders: tanıma → 5 kelime dizme →
   5 cümle kurma. Yarım ders devam eder; Baştan başla ayrı onay gerektirir.
4. Tamamlanma kayıt durumunu, takvimini ve aktiviteyi birlikte günceller.
   İlk tekrar +1; sonraki başarılı planlı tekrarlar +3/+7/+14/+30 gündür.
5. Çalışma merkezindeki diğer alanları bağımsız kullan: okuma, dinleme, yazı,
   sohbet, konuşma, shadowing, telaffuz. Kelime ve konuyla birlikte dokuz alan vardır.
6. İstatistikte dönem, çalışma takvimi, seçili gün ve kelime/konu durumlarını izle.

Eski `/learn` ve `/review` kelime çalışmasına; eski grammar adresi kişisel
konu çalışmasına yönlenir. Günlük dil, hazır grammar kataloğu, genel açıklama
baloncuğu ve eski çalışma arşivi etkin özellik değildir.

## Saklama ve AI

Kalıcı içerik, ilerleme, aktivite, DB ayarları ve kayıtlı dinlemeler SQLite'tadır.
Okuma tarayıcı belleğinde; yazı/sohbet/konuşma/shadowing/telaffuz işlem belleğinde
kalır. Geçici içerik yenileme/çıkış/yeniden başlatmada geri getirilemez.
İçeriksiz 24 saatlik tamamlama onayı, içerik geçmişi değildir.

Her AI yeteneği tek kayıtlı model kullanır; otomatik model geçişi yoktur.
Anahtar yalnız backend'dedir. Geçici yerel saklama kuralı, Google'a gönderilen
içerik için sağlayıcı politikasına ilişkin garanti oluşturmaz.

Otomatik yedekler en az 24 saat arayla alınır; son beş otomatik kopya korunur.
Ayarlar yalnız model seçimidir; Veri ve gizlilik/indirme/restore kartı yoktur.
Kimlik doğrulama yoktur; uygulama internete açık çok kullanıcılı servis değildir.

## Rehber dizini

- [01](01-architecture.md): kaynak dosyaları ve API aileleri.
- [02](02-requirements.md): uygulanmış özellikler ve doğrulama sınırları.
- [03](03-decisions.md): kararların güncel/tarihsel durumu.
- [04](04-gotchas.md): çalışma, test, Git ve veri güvenliği tuzakları.
- [05](05-ai-infrastructure.md): AI bağlantısı, tek model ve cache.
- [06](06-learning-sessions-contract.md), [07](07-review-sessions-contract.md),
  [10](10-study-methods.md), [11](11-learning-redesign-decisions.md): tarihsel kayıtlar.
- [08](08-notebook-design.md): güncel görsel sözleşme.
- [09](09-practice-studio.md): bağımsız çalışmalar ve dinleme geçmişi.
- [12](12-learning-path-contract.md), [13](13-reliability-contract.md): güncel sözleşmeler.
