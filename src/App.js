import React, { useState, useEffect } from 'react';
import './App.css';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Inicializar Pi SDK
    if (window.Pi) {
      window.Pi.init({ version: "2.0", sandbox: true });
    }
  }, []);

  const handlePiLogin = async () => {
    setLoading(true);
    try {
      const scopes = ['username', 'payments'];
      const authResult = await window.Pi.authenticate(scopes, onIncompletePaymentFound);
      setUser(authResult.user);
    } catch (error) {
      console.error('Error al iniciar sesión con Pi:', error);
    }
    setLoading(false);
  };

  const onIncompletePaymentFound = (payment) => {
    console.log('Pago incompleto encontrado:', payment);
  };

  return (
    <div className="app">
      <div className="hero">
        <img src="/vox_2.jpg" alt="VoxNomad" className="logo" />
        <h1 className="title">VOX<span>NOMAD</span></h1>
        <p className="subtitle">Traduce sin límites</p>

        {!user ? (
          <button className="pi-btn" onClick={handlePiLogin} disabled={loading}>
            {loading ? '⏳ Conectando...' : '🟣 Iniciar sesión con Pi'}
          </button>
        ) : (
          <div className="welcome-box">
            <p className="welcome">👋 Bienvenido, <strong>{user.username}</strong></p>
            <button className="translate-btn">🎙️ Iniciar traducción</button>
          </div>
        )}

        <div className="features">
          <div className="feature">🎙️ Voz en tiempo real</div>
          <div className="feature">🌍 10+ idiomas</div>
          <div className="feature">🪙 Pagos en Pi</div>
        </div>
      </div>
    </div>
  );
}

export default App;