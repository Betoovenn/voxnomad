const axios = require('axios');
const { createClient } = require('redis');

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { paymentId, txid } = req.body;

  try {
    const response = await axios.post(
      `https://api.minepi.com/v2/payments/${paymentId}/complete`,
      { txid },
      { headers: { Authorization: `Key ${process.env.PI_API_KEY}` } }
    );

    const payment = response.data;
    const uid = payment.user_uid;
    const creditsToAdd = payment.metadata && payment.metadata.credits ? payment.metadata.credits : 0;

    if (uid && creditsToAdd > 0) {
      const redisClient = createClient({ url: process.env.REDIS_URL });
      await redisClient.connect();

      const creditsKey = `credits:${uid}`;
      const current = await redisClient.get(creditsKey);
      const currentValue = current !== null ? parseInt(current, 10) : 0;
      await redisClient.set(creditsKey, currentValue + creditsToAdd);

      await redisClient.quit();
    }

    res.json({ message: 'Completado', payment: response.data });
  } catch (error) {
    console.error('Error en complete:', error.message);
    res.status(500).json({ error: 'Error al completar pago' });
  }
}