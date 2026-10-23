"""Maintain the studio namespace in the six supported UI languages."""
import json
from pathlib import Path

# key | en | tr | it | es | de | fr
rows = '''
orderHint|Move models to set the first choice and backup order.|İlk tercihi ve yedek sırasını modelleri taşıyarak belirle.|Sposta i modelli per scegliere priorità e riserve.|Mueve modelos para elegir prioridad y respaldo.|Modelle für Priorität und Ersatzreihenfolge verschieben.|Déplace les modèles pour définir leur priorité.
primary|First choice|İlk tercih|Prima scelta|Primera opción|Erste Wahl|Premier choix
backup|Backup|Yedek|Riserva|Respaldo|Ersatz|Secours
moveUp|Move up|Yukarı taşı|Sposta su|Subir|Nach oben|Monter
moveDown|Move down|Aşağı taşı|Sposta giù|Bajar|Nach unten|Descendre
removeModel|Remove from chain|Zincirden çıkar|Rimuovi dalla sequenza|Quitar de la cadena|Aus der Kette entfernen|Retirer de la chaîne
addModel|Add a model|Model ekle|Aggiungi modello|Añadir modelo|Modell hinzufügen|Ajouter un modèle
journalHint|Completed practice sessions in the last {{days}} days. Separate from word review scores.|Son {{days}} günde tamamlanan çalışmalar. Kelime tekrar puanlarından ayrı tutulur.|Sessioni completate negli ultimi {{days}} giorni, separate dal ripasso.|Sesiones completadas en {{days}} días, separadas del repaso.|Abgeschlossene Übungen der letzten {{days}} Tage, getrennt vom Wortschatz.|Séances terminées sur {{days}} jours, séparées des révisions.
pendingTranscript|{{count}} transcript entries are saved on this device and waiting to sync.|{{count}} konuşma kaydı bu cihazda saklanıyor ve eşitlenmeyi bekliyor.|{{count}} trascrizioni locali in attesa di sincronizzazione.|{{count}} transcripciones locales pendientes.|{{count}} lokale Transkripte warten auf Synchronisierung.|{{count}} transcriptions locales attendent la synchronisation.
explain|Explain in this context|Bu bağlamda açıkla|Spiega nel contesto|Explicar en contexto|Im Kontext erklären|Expliquer dans ce contexte

title|A little practice, a new page.|Biraz pratik, yeni bir sayfa.|Un po’ di pratica, una nuova pagina.|Un poco de práctica, una nueva página.|Etwas Übung, eine neue Seite.|Un peu de pratique, une nouvelle page.
subtitle|Choose how you want to learn today. Every space is yours to explore.|Bugün nasıl çalışmak istersin? İstediğin yerden başla.|Scegli come studiare oggi. Inizia dove vuoi.|Elige cómo estudiar hoy. Empieza donde quieras.|Wähle, wie du heute lernen möchtest.|Choisis comment apprendre aujourd’hui.
foundation|Build your foundation|Temeli güçlendir|Costruisci le basi|Refuerza las bases|Grundlagen stärken|Renforcer les bases
understand|Read and understand|Oku, dinle, anla|Leggi e comprendi|Lee y comprende|Lesen und verstehen|Lire et comprendre
express|Find your own words|Kendi cümlelerini kur|Trova le tue parole|Encuentra tus palabras|Eigene Worte finden|Trouver ses mots
modes.words|Word practice|Kelime çalışması|Pratica del lessico|Práctica de vocabulario|Wortschatz|Vocabulaire
modes.grammar|Grammar|Dil bilgisi|Grammatica|Gramática|Grammatik|Grammaire
modes.reading|Reading|Okuma|Lettura|Lectura|Lesen|Lecture
modes.listening|Listening|Dinleme|Ascolto|Escucha|Hören|Écoute
modes.speaking|Conversation|Canlı konuşma|Conversazione|Conversación|Gespräch|Conversation
modes.chat|Messaging|Mesajlaşma|Messaggi|Mensajes|Nachrichten|Messages
modes.writing|Writing workshop|Yazı atölyesi|Laboratorio di scrittura|Taller de escritura|Schreibwerkstatt|Atelier d’écriture
descriptions.words|Learn new words and revisit the ones you know.|Yeni kelimeler öğren, bildiklerini hatırla.|Impara nuove parole e ripassa.|Aprende palabras nuevas y repasa.|Neue Wörter lernen und wiederholen.|Apprends des mots et révise.
descriptions.grammar|Understand a pattern, then make it your own.|Bir yapıyı anla, alıştırmalarla pekiştir.|Comprendi le regole e fai pratica.|Comprende las reglas y practica.|Regeln verstehen und anwenden.|Comprends les règles et pratique.
descriptions.reading|A story, an article, a new perspective.|Bir hikâye, bir yazı, yeni bir bakış.|Una storia, un articolo, una prospettiva.|Una historia, un artículo, otra perspectiva.|Eine Geschichte, ein Text, neue Perspektiven.|Une histoire, un article, une perspective.
descriptions.listening|Listen closely and discover what you understood.|Dinle, ayrıntıları yakala, anladığını gör.|Ascolta e scopri cosa hai capito.|Escucha y descubre qué entendiste.|Zuhören und Verständnis überprüfen.|Écoute et vérifie ta compréhension.
descriptions.speaking|Speak at your own pace with a patient partner.|Sabırlı bir eşlikle kendi hızında konuş.|Parla al tuo ritmo con un interlocutore paziente.|Habla a tu ritmo con un compañero paciente.|In deinem Tempo mit einem geduldigen Partner sprechen.|Parle à ton rythme avec un partenaire patient.
descriptions.chat|Try a conversation with time to find your words.|Kelimelerini düşünerek yazış, rahatça dene.|Conversa con il tempo di scegliere le parole.|Conversa con tiempo para elegir palabras.|In Ruhe die passenden Worte finden.|Prends le temps de trouver tes mots.
descriptions.writing|Give your thoughts a page, then refine them.|Düşüncelerini sayfaya dök, birlikte geliştir.|Scrivi i tuoi pensieri e migliorali.|Escribe tus ideas y mejóralas.|Gedanken aufschreiben und verfeinern.|Écris tes idées, puis affine-les.
explore|Open this space|Çalışmaya gir|Apri|Abrir|Öffnen|Ouvrir
history|Your recent pages|Son çalışmaların|Le tue pagine recenti|Tus páginas recientes|Deine letzten Seiten|Tes pages récentes
noHistory|Your practice sessions will appear here.|Çalışmaların burada birikecek.|Le sessioni appariranno qui.|Tus sesiones aparecerán aquí.|Hier erscheinen deine Übungen.|Tes séances apparaîtront ici.
active|In progress|Devam ediyor|In corso|En curso|In Bearbeitung|En cours
completed|Completed|Tamamlandı|Completato|Completado|Abgeschlossen|Terminé
settings|Settings|Ayarlar|Impostazioni|Ajustes|Einstellungen|Réglages
aiTitle|Your practice companion|Çalışma yardımcın|Il tuo compagno di studio|Tu compañero de estudio|Deine Lernbegleitung|Ton compagnon d’étude
aiDescription|Manage models for text, live conversation and listening audio.|Metin, canlı konuşma ve dinleme için model tercihlerini yönet.|Gestisci i modelli di testo, conversazione e audio.|Gestiona los modelos de texto, conversación y audio.|Modelle für Text, Gespräche und Audio verwalten.|Gère les modèles de texte, conversation et audio.
keyReady|API key configured|API anahtarı tanımlı|Chiave API configurata|Clave API configurada|API-Schlüssel hinterlegt|Clé API configurée
keyMissing|API key not configured|API anahtarı tanımlı değil|Chiave API non configurata|Falta la clave API|API-Schlüssel fehlt|Clé API manquante
keyHelp|The key stays on the backend. Set GEMINI_API_KEY in the root .env file. Configured does not mean tested.|Anahtar backend’de kalır. Kök .env dosyasında GEMINI_API_KEY tanımlanır. Tanımlı olması bağlantının test edildiği anlamına gelmez.|La chiave resta sul backend: GEMINI_API_KEY nel file .env. Configurata non significa verificata.|La clave queda en el backend: GEMINI_API_KEY en .env. Configurada no significa verificada.|Der Schlüssel bleibt im Backend: GEMINI_API_KEY in .env. Hinterlegt bedeutet nicht geprüft.|La clé reste côté serveur : GEMINI_API_KEY dans .env. Configurée ne signifie pas testée.
test|Test saved text chain|Kayıtlı metin zincirini test et|Verifica modelli salvati|Probar modelos guardados|Gespeicherte Textmodelle testen|Tester les modèles enregistrés
testSuccess|Connection verified with {{model}}.|Bağlantı doğrulandı: {{model}}.|Connessione verificata: {{model}}.|Conexión verificada: {{model}}.|Verbindung geprüft: {{model}}.|Connexion vérifiée : {{model}}.
chain.text|Text models|Metin modelleri|Modelli di testo|Modelos de texto|Textmodelle|Modèles de texte
chain.textHint|Shared by word suggestions, exercises, messaging and feedback. Existing sessions keep their active model.|Kelime önerisi, alıştırma, mesajlaşma ve değerlendirmede ortak kullanılır. Mevcut oturumun modeli korunur.|Per suggerimenti, esercizi, messaggi e feedback. Le sessioni mantengono il modello attivo.|Para sugerencias, ejercicios, mensajes y comentarios. Se conserva el modelo activo.|Für Vorschläge, Übungen, Nachrichten und Feedback. Aktive Sitzungen behalten ihr Modell.|Pour les suggestions, exercices, messages et retours. Les séances gardent leur modèle actif.
chain.live|Live conversation|Canlı konuşma|Conversazione dal vivo|Conversación en vivo|Live-Gespräch|Conversation en direct
chain.liveHint|Audio-capable Live models only. Changes apply on the next connection.|Yalnızca ses destekli Live modelleri. Değişiklikler sonraki bağlantıda uygulanır.|Solo modelli Live audio. Valido dalla prossima connessione.|Solo modelos Live de audio. Se aplica en la próxima conexión.|Nur Live-Audiomodelle. Gilt ab der nächsten Verbindung.|Modèles Live audio uniquement. Appliqué à la prochaine connexion.
chain.speech|Listening audio|Dinleme sesi|Audio di ascolto|Audio de escucha|Höraudio|Audio d’écoute
chain.speechHint|Speech-generation models. Saved recordings can be replayed without regenerating audio.|Ses üretim modelleri. Kaydedilen ses tekrar üretilmeden dinlenir.|Modelli vocali. Le registrazioni salvate sono riutilizzate.|Modelos de voz. Las grabaciones guardadas se reutilizan.|Sprachmodelle. Gespeicherte Aufnahmen werden wiederverwendet.|Modèles vocaux. Les enregistrements sont réutilisés.
models|One model per line, first choice at the top|Her satırda bir model; ilk tercih en üstte|Un modello per riga, principale in alto|Un modelo por línea, principal arriba|Ein Modell pro Zeile, erste Wahl oben|Un modèle par ligne, premier choix en haut
fallback|Try a backup model automatically|Otomatik olarak yedek modeli dene|Prova automaticamente un modello di riserva|Probar un modelo de respaldo|Automatisch Ersatzmodell versuchen|Essayer un modèle de secours
saved|Saved|Kaydedildi|Salvato|Guardado|Gespeichert|Enregistré
error|Something went wrong. Your saved work is still here.|İşlem tamamlanamadı. Kaydedilen çalışmaların korunuyor.|Operazione non riuscita. Il lavoro salvato è conservato.|No se pudo completar. Tu trabajo guardado sigue aquí.|Fehler aufgetreten. Gespeicherte Arbeit bleibt erhalten.|Échec de l’opération. Ton travail enregistré est conservé.
yourSpace|Your practice space|Senin çalışma alanın|Il tuo spazio|Tu espacio|Dein Übungsraum|Ton espace
topic|Topic or situation (optional)|Konu veya senaryo (isteğe bağlı)|Argomento (facoltativo)|Tema (opcional)|Thema (optional)|Sujet (facultatif)
topicPlaceholder|A journey, an everyday moment, an idea…|Bir yolculuk, günlük bir durum, bir fikir…|Un viaggio, un momento, un’idea…|Un viaje, un momento, una idea…|Eine Reise, ein Moment, eine Idee…|Un voyage, un moment, une idée…
level|Level|Seviye|Livello|Nivel|Niveau|Niveau
source|Practice with|Çalışma kaynağı|Studia con|Practicar con|Üben mit|Pratiquer avec
sources.free|Free practice|Serbest çalışma|Pratica libera|Práctica libre|Freies Üben|Pratique libre
sources.notebook|My notebook|Defterimden|Il mio quaderno|Mi cuaderno|Mein Heft|Mon carnet
sources.selected|Choose words and topics|Kelime ve konu seç|Scegli parole e argomenti|Elegir palabras y temas|Wörter und Themen wählen|Choisir mots et sujets
notebookHint|Uses up to 20 learning/learned words and 5 topics you have started.|Çalıştığın/öğrendiğin en fazla 20 kelime ve başladığın 5 konu kullanılır.|Usa fino a 20 parole e 5 argomenti iniziati.|Usa hasta 20 palabras y 5 temas iniciados.|Bis zu 20 gelernte Wörter und 5 begonnene Themen.|Jusqu’à 20 mots étudiés et 5 sujets commencés.
ownText|Bring your own text (optional)|Kendi metnini getir (isteğe bağlı)|Usa un tuo testo (facoltativo)|Usar tu texto (opcional)|Eigenen Text verwenden (optional)|Apporter un texte (facultatif)
carried|The text from your previous practice will come with you.|Önceki çalışmandaki metin beraberinde gelecek.|Il testo precedente ti accompagnerà.|El texto anterior te acompañará.|Der vorherige Text wird übernommen.|Le texte précédent t’accompagnera.
start|Open my page|Sayfamı aç|Apri la mia pagina|Abrir mi página|Meine Seite öffnen|Ouvrir ma page
independent|No prerequisites. Start here, at your own pace.|Ön koşul yok. Buradan, kendi hızında başla.|Nessun prerequisito. Inizia al tuo ritmo.|Sin requisitos. Empieza a tu ritmo.|Keine Voraussetzungen. Starte in deinem Tempo.|Aucun prérequis. Commence à ton rythme.
blankPage|A page of your own|Sana ait bir sayfa|Una pagina tutta tua|Una página para ti|Deine eigene Seite|Une page à toi
materialTitle|Let’s prepare your practice|Çalışmanı hazırlayalım|Prepariamo la pratica|Preparemos tu práctica|Übung vorbereiten|Préparons ta séance
materialHint|A short text and questions, adapted to your level and selected context.|Seviyene ve seçtiğin içeriğe uygun kısa metin ve sorular.|Un testo breve e domande adatti al tuo livello.|Un texto breve y preguntas para tu nivel.|Ein kurzer Text mit passenden Fragen.|Un texte court et des questions adaptés.
generate|Prepare practice|Çalışmayı hazırla|Prepara la pratica|Preparar práctica|Übung erstellen|Préparer la séance
listenFirst|Listen at your own pace|Kendi hızında dinle|Ascolta al tuo ritmo|Escucha a tu ritmo|In deinem Tempo zuhören|Écoute à ton rythme
prepareAudio|Prepare recording|Sesi hazırla|Prepara audio|Preparar audio|Audio erstellen|Préparer l’audio
reloadAudio|Load saved recording|Kayıtlı sesi yükle|Carica registrazione|Cargar grabación|Aufnahme laden|Charger l’enregistrement
speed|Playback speed|Dinleme hızı|Velocità|Velocidad|Geschwindigkeit|Vitesse
transcript|Show transcript|Metni göster|Mostra testo|Mostrar texto|Transkript anzeigen|Afficher le texte
exercises|Try it yourself|Şimdi sen dene|Prova tu|Ahora prueba tú|Jetzt selbst probieren|À toi d’essayer
checkUnderstanding|What did you understand?|Neler anladın?|Cosa hai capito?|¿Qué entendiste?|Was hast du verstanden?|Qu’as-tu compris ?
correct|Well understood|Doğru anladın|Hai capito bene|Lo entendiste bien|Richtig verstanden|Bien compris
tryAgain|Let’s look at this one|Buna birlikte bakalım|Rivediamolo|Veamos esta respuesta|Schauen wir genauer hin|Regardons cette réponse
check|Check answers|Cevapları kontrol et|Verifica risposte|Comprobar respuestas|Antworten prüfen|Vérifier les réponses
conversationHint|Say hello or introduce your topic. There is no rush.|Merhaba de veya konunu aç. Acelemiz yok.|Saluta o presenta un argomento. Senza fretta.|Saluda o presenta un tema. Sin prisa.|Sag Hallo oder nenne ein Thema. Ohne Eile.|Dis bonjour ou propose un sujet. Sans hâte.
you|You|Sen|Tu|Tú|Du|Toi
partner|Practice partner|Çalışma arkadaşın|Compagno di pratica|Compañero de práctica|Übungspartner|Partenaire
correction|See suggestion|Öneriyi gör|Vedi suggerimento|Ver sugerencia|Vorschlag ansehen|Voir la suggestion
yourWriting|Your writing|Yazın|Il tuo testo|Tu texto|Dein Text|Ton texte
yourMessage|Your message|Mesajın|Il tuo messaggio|Tu mensaje|Deine Nachricht|Ton message
writePlaceholder|Start with your own words…|Kendi cümlelerinle başla…|Inizia con le tue parole…|Empieza con tus palabras…|Beginne mit eigenen Worten…|Commence avec tes mots…
draftLocal|Draft kept on this device|Taslak bu cihazda saklanıyor|Bozza salvata sul dispositivo|Borrador en este dispositivo|Entwurf auf diesem Gerät|Brouillon sur cet appareil
send|Send|Gönder|Invia|Enviar|Senden|Envoyer
evaluate|Get feedback|Değerlendirme al|Ricevi feedback|Recibir comentarios|Feedback erhalten|Obtenir un retour
feedback|A note on your progress|Çalışmana küçük bir not|Una nota sui progressi|Una nota sobre tu progreso|Eine Notiz zu deinem Fortschritt|Une note sur tes progrès
strengths|What works well|İyi yaptıkların|Punti di forza|Puntos fuertes|Was gut klappt|Points forts
improvements|What to try next|Geliştirebileceklerin|Da migliorare|Qué mejorar|Nächste Verbesserungen|Pistes d’amélioration
suggestedRevision|An alternative version|Alternatif bir anlatım|Versione alternativa|Versión alternativa|Alternative Fassung|Version alternative
feedbackNotice|AI feedback is guidance, not an official proficiency score.|AI geri bildirimi yol gösterir; resmî bir yeterlilik puanı değildir.|Il feedback AI è una guida, non un voto ufficiale.|La evaluación de IA orienta; no es una nota oficial.|KI-Feedback ist eine Hilfe, keine offizielle Bewertung.|Le retour IA est indicatif, pas une note officielle.
versions|Earlier versions|Önceki sürümler|Versioni precedenti|Versiones anteriores|Frühere Fassungen|Versions précédentes
hint|I’m stuck|Takıldım|Sono bloccato|Necesito ayuda|Ich komme nicht weiter|Je bloque
finish|Finish this session|Çalışmayı tamamla|Termina sessione|Terminar sesión|Sitzung abschließen|Terminer la séance
addWord|Add to my notebook|Defterime kelime ekle|Aggiungi al quaderno|Añadir al cuaderno|Zum Heft hinzufügen|Ajouter au carnet
continueWith|Take this a little further|Buradan devam etmek istersen|Continua da qui|Continúa desde aquí|Hier weiterüben|Pour aller plus loin
optional|Optional: carry this text into another kind of practice.|İsteğe bağlı: bu metni başka bir çalışmaya taşı.|Facoltativo: usa questo testo in un’altra attività.|Opcional: lleva el texto a otra actividad.|Optional: Text für eine andere Übung übernehmen.|Facultatif : utiliser ce texte dans une autre activité.
model|Session model|Oturum modeli|Modello della sessione|Modelo de sesión|Sitzungsmodell|Modèle de séance
chooseModel|Choose a model|Model seç|Scegli modello|Elegir modelo|Modell wählen|Choisir un modèle
useNow|Use now|Şimdi kullan|Usa ora|Usar ahora|Jetzt verwenden|Utiliser maintenant
word|Word or expression|Kelime veya ifade|Parola o espressione|Palabra o expresión|Wort oder Ausdruck|Mot ou expression
meaning|Meaning|Anlam|Significato|Significado|Bedeutung|Sens
example|Example in context|Bağlamdaki örnek|Esempio nel contesto|Ejemplo en contexto|Beispiel im Kontext|Exemple en contexte
live.idle|Ready when you are|Hazır olduğunda başlayalım|Pronti quando vuoi|Cuando quieras|Bereit, wenn du es bist|Quand tu veux
live.connecting|Connecting…|Bağlanıyor…|Connessione…|Conectando…|Verbindung wird hergestellt…|Connexion…
live.connected|I’m listening|Seni dinliyorum|Ti ascolto|Te escucho|Ich höre zu|Je t’écoute
microphoneNotice|Your microphone opens only when you start. Audio is sent to Google; transcripts are saved in this notebook.|Mikrofon yalnızca başlattığında açılır. Ses Google’a gönderilir; konuşma metni bu deftere kaydedilir.|Il microfono si attiva all’avvio. Audio a Google; trascrizioni nel quaderno.|El micrófono se activa al iniciar. Audio a Google; transcripciones en el cuaderno.|Mikrofon erst beim Start. Audio geht an Google; Transkripte ins Heft.|Micro activé au démarrage. Audio envoyé à Google ; transcriptions dans le carnet.
startTalking|Start conversation|Konuşmayı başlat|Inizia conversazione|Iniciar conversación|Gespräch starten|Démarrer la conversation
stopTalking|Pause microphone|Mikrofonu durdur|Pausa microfono|Pausar micrófono|Mikrofon pausieren|Mettre le micro en pause
liveError|Check microphone permission and Live model settings, then try again.|Mikrofon iznini ve Live model ayarlarını kontrol edip tekrar dene.|Controlla microfono e modello Live e riprova.|Revisa el micrófono y el modelo Live e inténtalo de nuevo.|Mikrofonberechtigung und Live-Modell prüfen.|Vérifie le micro et le modèle Live, puis réessaie.
liveClosed|The connection ended. You can start a new connection.|Bağlantı sona erdi. Yeniden bağlanabilirsin.|Connessione terminata. Puoi riconnetterti.|Conexión terminada. Puedes reconectar.|Verbindung beendet. Du kannst neu verbinden.|Connexion terminée. Tu peux te reconnecter.
errors.missing_key|Add a Gemini API key on the backend first.|Önce backend’de Gemini API anahtarını tanımla.|Configura prima la chiave Gemini.|Configura primero la clave Gemini.|Zuerst Gemini-Schlüssel hinterlegen.|Configure d’abord la clé Gemini.
errors.authentication_failed|The API key is invalid or lacks permission.|API anahtarı geçersiz veya yetkisi yok.|Chiave non valida o non autorizzata.|Clave inválida o sin permiso.|API-Schlüssel ungültig oder nicht berechtigt.|Clé invalide ou non autorisée.
errors.quota_exceeded|The configured models have reached their quota. Try later.|Yapılandırılan modellerin kotası doldu. Daha sonra dene.|Quota raggiunta. Riprova più tardi.|Cuota agotada. Inténtalo más tarde.|Kontingent erreicht. Später erneut versuchen.|Quota atteint. Réessaie plus tard.
errors.model_not_found|This model is unavailable. Check the model settings.|Model bulunamadı. Model ayarlarını kontrol et.|Modello non disponibile. Controlla le impostazioni.|Modelo no disponible. Revisa los ajustes.|Modell nicht verfügbar. Einstellungen prüfen.|Modèle indisponible. Vérifie les réglages.
errors.invalid_response|The model returned an unusable answer. Try again.|Model kullanılabilir bir yanıt vermedi. Tekrar dene.|Risposta inutilizzabile. Riprova.|Respuesta no válida. Inténtalo de nuevo.|Unbrauchbare Antwort. Erneut versuchen.|Réponse inexploitable. Réessaie.
errors.provider_unavailable|The AI service could not be reached. Your draft is safe.|AI servisine ulaşılamadı. Taslağın korunuyor.|Servizio AI non raggiungibile. Bozza conservata.|Servicio IA no disponible. Borrador conservado.|KI-Dienst nicht erreichbar. Entwurf bleibt erhalten.|Service IA inaccessible. Brouillon conservé.
errors.stale_session|This session changed elsewhere. Latest version loaded; your local draft is preserved.|Oturum başka yerde değişti. Son sürüm yüklendi; yerel taslağın korundu.|Sessione modificata altrove. Versione aggiornata; bozza conservata.|Sesión modificada. Versión actualizada; borrador conservado.|Sitzung geändert. Neu geladen; Entwurf erhalten.|Séance modifiée. Version actualisée ; brouillon conservé.
errors.empty_text|Write a little more before requesting feedback.|Değerlendirme için biraz daha yaz.|Scrivi ancora prima del feedback.|Escribe un poco más.|Schreibe noch etwas mehr.|Écris un peu plus.
'''
root = Path(__file__).resolve().parents[1] / 'frontend/src/i18n'
for index, locale in enumerate(('en', 'tr', 'it', 'es', 'de', 'fr')):
    path = root / f'{locale}.json'
    document = json.loads(path.read_text(encoding='utf-8'))
    namespace = {}
    for row in rows.strip().splitlines():
        if not row.strip():
            continue
        parts = row.split('|')
        assert len(parts) == 7, parts[0]
        node = namespace
        keys = parts[0].split('.')
        for key in keys[:-1]:
            node = node.setdefault(key, {})
        node[keys[-1]] = parts[index + 1]
    document['studio'] = namespace
    path.write_text(json.dumps(document, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
