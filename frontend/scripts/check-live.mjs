// Manual integration check on the isolated backend: synthetic text, no microphone.
import { GoogleGenAI, Modality } from '@google/genai';
const base = 'http://127.0.0.1:8011';
async function post(path, body) {
  const response = await fetch(base + path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: body ? JSON.stringify(body) : undefined});
  if (!response.ok) throw new Error(`Backend status ${response.status}: ${await response.text()}`);
  return response.json();
}
const s = await post('/languages/1/practice', {mode: 'speaking', topic: 'A short greeting', level: 'A2'});
const settings = await (await fetch(base + '/settings/ai')).json();
const candidate = settings.live.models[0];
const provision = await post(`/languages/1/practice/${s.id}/live-token?model=${encodeURIComponent(candidate)}`);
const client = new GoogleGenAI({apiKey: provision.token, httpOptions: {apiVersion: 'v1beta'}});
let bytes = 0;
let done;
let failed;
const received = new Promise((resolve, reject) => {done = resolve; failed = reject});
const timer = setTimeout(() => failed(new Error('No audio received in 30 seconds')), 30000);
let live;
try {
  live = await client.live.connect({model: candidate, config: {responseModalities: [Modality.AUDIO], inputAudioTranscription: {}, outputAudioTranscription: {}, systemInstruction: provision.config.systemInstruction}, callbacks: {
    onmessage: message => {
      for (const part of message.serverContent?.modelTurn?.parts ?? []) if (part.inlineData?.data) bytes += Buffer.from(part.inlineData.data, 'base64').length;
      if (message.serverContent?.turnComplete && bytes) done();
    },
    onerror: () => failed(new Error('Live provider connection error')),
    onclose: () => { if (!bytes) failed(new Error('Live provider closed before audio')) },
  }});
  live.sendClientContent({turns: [{role: 'user', parts: [{text: 'Say hello in English in one short sentence.'}]}], turnComplete: true});
  await received;
  console.log(JSON.stringify({model: candidate, audioBytes: bytes, microphoneUsed: false, ok: true}));
} finally {clearTimeout(timer); live?.close()}
