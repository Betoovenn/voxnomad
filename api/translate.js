const OpenAI = require('openai');
const axios = require('axios');
const { IncomingForm } = require('formidable');
const fs = require('fs');
const { createClient } = require('redis');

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
    const uid = fields.uid ? fields.uid[0] : null;
    const audioFile = files.audio[0];

    let redisClient;

    try {
      // Conexion a Redis para chequear creditos
      redisClient = createClient({ url: process.env.REDIS_URL });
      await redisClient.connect();

      if (uid) {
        const creditsKey = `credits:${uid}`;
        let currentCredits = await redisClient.get(creditsKey);

        if (currentCredits === null) {
          // Usuario nuevo: le damos 3 traducciones gratis
          currentCredits = 3;
          await redisClient.set(creditsKey, currentCredits);
        } else {
          currentCredits = parseInt(currentCredits, 10);
        }

        if (currentCredits <= 0) {
          await redisClient.quit();
          fs.unlinkSync(audioFile.filepath);
          return res.status(402).json({ error: 'sin_creditos' });
        }

        // Descontamos 1 antes de procesar
        await redisClient.decr(creditsKey);
      }

      await redisClient.quit();

      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      const groq = new OpenAI({
        apiKey: process.env.GROQ_API_KEY,
        baseURL: 'https://api.groq.com/openai/v1'
      });

      // Paso 1: STT con Groq
      const transcription = await groq.audio.transcriptions.create({
        file: fs.createReadStream(audioFile.filepath),
        model: 'whisper-large-v3-turbo',
        language: sourceLang
      });
      const originalText = transcription.text;

      // Paso 2: DeepL traduccion
      const deeplResponse = await axios.post(
        'https://api-free.deepl.com/v2/translate',
        { text: [originalText], target_lang: targetLang.toUpperCase() },
        { headers: { Authorization: `DeepL-Auth-Key ${process.env.DEEPL_API_KEY}` } }
      );
      const translatedText = deeplResponse.data.translations[0].text;

      // Paso 3: OpenAI TTS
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
      if (redisClient && redisClient.isOpen) await redisClient.quit();
      if (audioFile) fs.unlinkSync(audioFile.filepath);
      res.status(500).json({ error: 'Error en traduccion' });
    }
  });
}