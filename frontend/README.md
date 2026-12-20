# Lingua — Frontend

React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, React Router,
dnd-kit ve i18next. Güncel durum: 23 Ekim 2026.

## Geliştirme

Frontend klasöründe:

```powershell
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Varsayılan backend `http://127.0.0.1:8010` adresindedir. `frontend/.env`
dosyasında `VITE_API_URL` ile değiştirilebilir. Bu değişken API adresidir;
API anahtarı VITE değişkenlerine konulmaz. Ortam dosyası değişince Vite
yeniden başlatılmalıdır. Hazır 5173 servisine ikinci sunucu açmayın.

### Java sunucusuyla çalıştırma

`npm.cmd run dev:java`, aynı arayüzü `server/` altındaki Java sunucusuna bağlı olarak
`http://127.0.0.1:5174` adresinde açar; önce o sunucu başlatılmalıdır
([server/README.md](../server/README.md)). Bu sürümde giriş yapılır ve şimdilik
defterler, kelimeler, konular ve etiketler vardır. Testleri `npm.cmd run test:e2e:java`
çalıştırır; Docker gerekir.

Windows'ta `npm.ps1` engellenirse `npm.cmd` kullanın. Bağımlılıkların kilit
dosyası `package-lock.json` olduğundan temiz kurulumda `npm ci` tercih edilir.

## Sayfalar ve ortak bileşenler

Ana sayfalar `TodayPage`, `LanguagesPage`, `WordsPage`, `TopicsPage`,
`PracticeHubPage`, `ContextVocabularyPage`, `ContextTopicPage`, `PracticePage`,
`SoundPracticePage`, `StatsPage`, `LabelsPage`, `AISettingsPage` bileşenleridir.
Okuma, `PracticePage` üzerinden `ReadingPage` bileşenine ayrılır.
Güncel yolların kaynağı `src/App.tsx` dosyasıdır.

- `NotebookShell` ve `WorkspaceLayout`: defter/gezinti bağlamı.
- `EntryDialog`, `NotebookDetail`, `WordForm`, `TopicForm`: ortak kayıt yüzeyleri.
- `ConfirmProvider` / `useConfirm`: ortalanmış uygulama içi onay; dersin
  Baştan başla eylemi de burayı kullanır.
- `useDraftGuard`, `TransientNotice`: kaydedilmemiş/geçici içerikte çıkış koruması.
  Sekmeyi kapatma/yenileme için tarayıcının standart uyarısı kullanılır.
- `SearchField`, `NotebookListControls`, `ListPagination`: liste kontrolleri.
- `ReadingSelect`, `ReadingNotebookSources`, `StudioInputChoice`: çalışma hazırlığı.
- `NotebookLesson`: kelime ve konu için ortak tanıma + 5 dizme + 5 yazma akışı.

Kelime ve konu ekranları sunucuda sayfalanan liste düzenidir; eski üç sütunlu
Kanban ve eski Learn/Review bileşenleri kaldırılmıştır. Ayarlar doğrudan
Çalışma yardımcın başlığıyla açılır; Veri ve gizlilik kartı yoktur.

## Tasarım, diller ve veri

Kırık beyaz–adaçayı defter görünümü `src/index.css`, `src/learning-path.css`
ve `src/reading.css` içinde tanımlıdır. Sistem sans-serif ve Georgia kullanılır.
Arayüz metni değişince `src/i18n/{en,tr,it,es,de,fr}.json` birlikte güncellenir;
anahtar kümeleri eşit olmalıdır. Sayfalar ve başlangıçta seçilmemiş diller lazy yüklenir.

Kalıcı defter ve dinleme verisi backend'dedir. Okuma içeriği yalnız tarayıcı
belleğinde kalır; bağımsız pratiklerde yeniden açılabilen içerik geçmişi
vaat edilmez. Mevcut dinleme geçmişi ayrı kalıcı akıştır.

## Kontroller

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd run test:e2e
```

Build TypeScript ve üretim paketini kontrol eder; lint ayrı kontroldür.
Playwright yapılandırması `playwright.config.ts`, senaryolar `e2e/reliability.spec.ts`
dosyasındadır. Testler Edge ile 8012/5178 portlarını, geçici SQLite DB'yi ve
sentetik sağlayıcıyı kullanır. 8010/5173 servislerini yeniden kullanmaz.
Test çıktıları ve tarayıcı görüntüleri Git dışındadır.

Geçen test sayısını güncel çıktıdan alın. Gerçek Gemini dilsel kalitesi,
mikrofon/hoparlör ve gerçek mobil dokunma ayrı kabul kontrolleridir.

[Ana rehber](../README.md) · [Backend](../backend/README.md)
