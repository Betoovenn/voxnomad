const { createClient } = require('redis');

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { uid } = req.query;
  if (!uid) {
    return res.status(400).json({ error: 'Falta uid' });
  }

  let redisClient;
  try {
    redisClient = createClient({ url: process.env.REDIS_URL });
    await redisClient.connect();

    const creditsKey = `credits:${uid}`;
    let currentCredits = await redisClient.get(creditsKey);

    if (currentCredits === null) {
      // Usuario nuevo: le damos 3 traducciones gratis, igual que en translate.js
      currentCredits = 3;
      await redisClient.set(creditsKey, currentCredits);
    } else {
      currentCredits = parseInt(currentCredits, 10);
    }

    await redisClient.quit();
    res.json({ credits: currentCredits });
  } catch (error) {
    console.error('Error en credits:', error.message);
    if (redisClient && redisClient.isOpen) await redisClient.quit();
    res.status(500).json({ error: 'Error al consultar creditos' });
  }
}