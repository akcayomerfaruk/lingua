# Lingua Server

Lingua'nın Spring Boot backend'i. Geliştirme aşamasındadır; uygulama şu an
`backend/` altındaki FastAPI servisini kullanır.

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

Arayüzü bu sunucuyla açmak için `frontend/` içinde `npm run dev:java` çalıştırılır
(`http://127.0.0.1:5174`).

Veritabanı bağlantısı `LINGUA_DB_URL`, `LINGUA_DB_USER` ve `LINGUA_DB_PASSWORD`
ile değiştirilebilir. Şema değişiklikleri `src/main/resources/db/migration`
altına Flyway dosyası olarak eklenir.

Dersler Gemini ile hazırlanır. Anahtar, depo kökündeki `.env` dosyasından ya da
ortam değişkeninden (`GEMINI_API_KEY`) okunur. `AI_TEXT_MODEL` modeli,
`LINGUA_AI_DAILY_LIMIT` kullanıcı başına günlük AI çağrısı sınırını (100) değiştirir.
Testler gerçek sağlayıcıya bağlanmaz.
