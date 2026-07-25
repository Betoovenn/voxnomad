const OpenAI = require('openai');
const axios = require('axios');
const { IncomingForm } = require('formidable');
const fs = require('fs');

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const form = new IncomingForm({ keepExtensions: true });
  
  form.parse(req, async (err, fields, files) => {
    if (err) return res.status(500).json({ error: 'Error parsing form' });

    const sourceLang = fields.sourceLang[0] || 'es';
    const targetLang = fields.targetLang[0] || 'en';
    const audioFile = files.audio[0];

    try {
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

      // Cliente Groq (compatible con SDK de OpenAI, solo cambia baseURL y key)
      const groq = new OpenAI({
        apiKey: process.env.GROQ_API_KEY,
        baseURL: 'https://api.groq.com/openai/v1'
      });

      // Paso 1: STT con Groq (antes era OpenAI Whisper)
      const transcription = await groq.audio.transcriptions.create({
        file: fs.createReadStream(audioFile.filepath),
        model: 'whisper-large-v3-turbo',
        language: sourceLang
      });
      const originalText = transcription.text;

      // Paso 2: DeepL traduccion (sin cambios)
      const deeplResponse = await axios.post(
        'https://api-free.deepl.com/v2/translate',
        { text: [originalText], target_lang: targetLang.toUpperCase() },
        { headers: { Authorization: `DeepL-Auth-Key ${process.env.DEEPL_API_KEY}` } }
      );
      const translatedText = deeplResponse.data.translations[0].text;

      // Paso 3: OpenAI TTS (sin cambios)
      const ttsResponse = await openai.audio.speech.create({
        model: 'tts-1',
        voice: 'alloy',
        input: translatedText
      });

      fs.unlinkSync(audioFile.filepath);

      const audioBuffer = Buffer.from(await ttsResponse.arrayBuffer());
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('X-Original-Text', encodeURIComponent(originalText));
      res.setHeader('X-Translated-Text', encodeURIComponent(translatedText));
      res.send(audioBuffer);

    } catch (error) {
      console.error('Error:', error.message);
      if (audioFile) fs.unlinkSync(audioFile.filepath);
      res.status(500).json({ error: 'Error en traduccion' });
    }
  });
}