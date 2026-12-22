# Lingua — Frontend

React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, React Router,
dnd-kit ve i18next. Güncel durum: 22 Aralık 2026.

## Geliştirme

Frontend klasöründe:

```powershell
npm.cmd ci
npm.cmd run dev
```

Arayüz `http://127.0.0.1:5173` adresinde açılır; önce sunucu başlatılmalıdır
([backend/README.md](../backend/README.md)). Vite `/api` isteklerini `http://127.0.0.1:8020`
adresine iletir; başka bir adres `LINGUA_SERVER_URL` ile verilir. 5173 doluysa başka porta
kaymaz. API anahtarı VITE değişkenlerine konulmaz.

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

Bütün kayıtlar sunucudadır. `src/api/mapping.ts`, sunucunun gönderdiği biçimleri
sayfaların kullandığı biçimlere çevirir.

## Kontroller

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd run test:e2e
```

Build TypeScript ve üretim paketini kontrol eder; lint ayrı kontroldür.
Playwright yapılandırması `playwright.config.ts`, senaryolar konularına göre `e2e/`
içindedir. Testler Edge, geçici PostgreSQL ve sahte AI ile 8022/5179 portlarında çalışır;
Java 21 ve Docker gerekir. 8020/5173 servislerini kullanmaz.

Geçen test sayısını güncel çıktıdan alın. Gerçek Gemini dilsel kalitesi,
mikrofon/hoparlör ve gerçek mobil dokunma ayrı kabul kontrolleridir.

[Ana rehber](../README.md) · [Sunucu](../backend/README.md)
