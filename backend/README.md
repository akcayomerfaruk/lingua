# Lingua Backend

Lingua'nın Spring Boot backend'i. Günlük kullanımda kökteki `start-lingua.bat` açar.

Gerekenler: Java 21 ve Docker.

```powershell
# PostgreSQL'i başlat
docker compose up -d --wait

# Uygulamayı http://127.0.0.1:8020 adresinde çalıştır
.\mvnw.cmd spring-boot:run

# Testler (kendi geçici PostgreSQL container'ını açar)
.\mvnw.cmd verify
```

Sağlık kontrolü: `http://127.0.0.1:8020/actuator/health`

Arayüz için `frontend/` içinde `npm.cmd run dev` çalıştırılır (`http://127.0.0.1:5173`).

Veritabanı bağlantısı `LINGUA_DB_URL`, `LINGUA_DB_USER` ve `LINGUA_DB_PASSWORD`
ile değiştirilebilir. Şema değişiklikleri `src/main/resources/db/migration`
altına Flyway dosyası olarak eklenir.

Dersler Gemini ile hazırlanır. Anahtar, depo kökündeki `.env` dosyasından ya da
ortam değişkeninden (`GEMINI_API_KEY`) okunur. `AI_TEXT_MODEL` modeli,
`LINGUA_AI_DAILY_LIMIT` kullanıcı başına günlük AI çağrısı sınırını (100) değiştirir.
Testler gerçek sağlayıcıya bağlanmaz.

## Yedekleme

`start-lingua.bat` son otomatik yedek 24 saatten eskiyse yenisini alır ve son beşini saklar.
Yedekler depo kökündeki `backups/` klasöründedir ve Git'e girmez. Depo kökünde:

```powershell
# Şimdi yedek al (kendiliğinden silinmez)
powershell -ExecutionPolicy Bypass -File scripts\backup-lingua.ps1

# Yedeği geri yükle: önce Lingua Backend penceresini kapat
powershell -ExecutionPolicy Bypass -File scripts\restore-lingua.ps1 -File backups\DOSYA.dump
```

Geri yükleme bütün veritabanını değiştirir. Önce şimdiki durumun yedeğini alır ve yedeği ayrı bir
veritabanına yükler; hata olursa şimdiki veriler yerinde kalır.
