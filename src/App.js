import React, { useState, useEffect, useRef } from 'react';
import './App.css';

const BACKEND_URL = '';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [credits, setCredits] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [originalText, setOriginalText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [sourceLang, setSourceLang] = useState('es');
  const [targetLang, setTargetLang] = useState('en');
  const [piPrice, setPiPrice] = useState(0.093);
  const [menuOpen, setMenuOpen] = useState(false);

useEffect(() => {
  const fetchPiPrice = async () => {
    try {
      const response = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=pi-network&vs_currencies=usd');
      const data = await response.json();
      if (data['pi-network']) {
        setPiPrice(data['pi-network'].usd);
      }
    } catch (error) {
      console.log('Usando precio por defecto');
    }
  };
  fetchPiPrice();
  const interval = setInterval(fetchPiPrice, 60000);
  return () => clearInterval(interval);
}, []);

const usdToPi = (usd) => (usd / piPrice).toFixed(2);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  useEffect(() => {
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
      console.error('Error login Pi:', error);
    }
    setLoading(false);
  };

  const onIncompletePaymentFound = (payment) => {
    console.log('Pago incompleto:', payment);
  };

  const handleBuyCredits = async () => {
    if (!window.Pi) return;
    try {
      // eslint-disable-next-line no-unused-vars
      const payment = await window.Pi.createPayment({
        amount: 1,
        memo: "VoxNomad - 60 minutos de traduccion",
        metadata: { credits: 60 }
      }, {
        onReadyForServerApproval: async (paymentId) => {
          await fetch(`${BACKEND_URL}/api/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paymentId })
          });
        },
        onReadyForServerCompletion: async (paymentId, txid) => {
          await fetch(`${BACKEND_URL}/api/complete`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paymentId, txid })
          });
          setCredits(prev => prev + 60);
          alert('60 minutos de traduccion agregados!');
        },
        onCancel: (paymentId) => console.log('Cancelado:', paymentId),
        onError: (error) => console.error('Error pago:', error)
      });
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      chunksRef.current = [];
      mediaRecorderRef.current.ondataavailable = (e) => chunksRef.current.push(e.data);
      mediaRecorderRef.current.onstop = handleTranslate;
      mediaRecorderRef.current.start();
      setIsRecording(true);
    } catch (error) {
      alert('Error al acceder al microfono');
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current.stop();
    setIsRecording(false);
    setIsTranslating(true);
  };

  const handleTranslate = async () => {
  const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
  const formData = new FormData();
  formData.append('audio', audioBlob, 'audio.webm');
  formData.append('sourceLang', sourceLang);
  formData.append('targetLang', targetLang);
  if (user && user.uid) {
    formData.append('uid', user.uid);
  }
  try {
    const response = await fetch(`${BACKEND_URL}/api/translate`, {
      method: 'POST',
      body: formData
    });

    if (response.status === 402) {
      alert('Se acabaron tus traducciones gratis. Elegi un plan para seguir traduciendo.');
      setMenuOpen(true);
      setIsTranslating(false);
      return;
    }

    if (!response.ok) throw new Error('Error en traduccion');
    const original = decodeURIComponent(response.headers.get('X-Original-Text') || '');
    const translated = decodeURIComponent(response.headers.get('X-Translated-Text') || '');
    setOriginalText(original);
    setTranslatedText(translated);
    const audioBuffer = await response.arrayBuffer();
    const audioContext = new AudioContext();
    const audioData = await audioContext.decodeAudioData(audioBuffer);
    const source = audioContext.createBufferSource();
    source.buffer = audioData;
    source.connect(audioContext.destination);
    source.start();
  } catch (error) {
    console.error('Error:', error);
    alert('Error en la traduccion');
  }
  setIsTranslating(false);
};

  const languages = [
    { code: 'es', label: 'Espanol' },
    { code: 'en', label: 'Ingles' },
    { code: 'zh', label: 'Chino' },
    { code: 'id', label: 'Indonesio' },
    { code: 'vi', label: 'Vietnamita' },
    { code: 'hi', label: 'Hindi' },
    { code: 'tl', label: 'Filipino' },
    { code: 'ko', label: 'Coreano' },
    { code: 'ja', label: 'Japones' },
    { code: 'de', label: 'Aleman' },
    { code: 'pt', label: 'Portugues' },
    { code: 'fr', label: 'Frances' },
  ];

  return (
    <div className="app">
      <div className="hero">
        <img src="/logo vox 3.png" alt="VoxNomad" className="logo" />

<div className="menu-container">
  <button className="menu-btn" onClick={() => setMenuOpen(!menuOpen)}>
    ☰
  </button>
  {menuOpen && (
  <div className="menu-dropdown">
    <button className="menu-close" onClick={() => setMenuOpen(false)}>✕</button>
    <img src="/logo vox 3.png" alt="VoxNomad" className="menu-logo" />
    <p className="menu-title">VoxNomad</p>
    <p className="menu-subtitle">Traduce sin límites</p>

    <div className="menu-divider" />

    <div className="pi-ticker">
      <img src="/pi-icon-VERIFICADO-transparente.png" alt="Pi" className="pi-logo-small" />
      <span className="pi-ticker-text">Pi = ${piPrice.toFixed(4)} USD</span>
    </div>

    <div className="menu-divider" />

    <p className="menu-pi-title">Planes VoxNomad</p>

    <button className="plan-btn" onClick={() => { handleBuyCredits(); setMenuOpen(false); }}>
      Pack Basico · 60 min · $0.50 · {usdToPi(0.50)} Pi
    </button>

    <button className="plan-btn plan-popular" onClick={() => { handleBuyCredits(); setMenuOpen(false); }}>
      Mensual · 2500 min · $5 · {usdToPi(5)} Pi ⭐
    </button>

    <button className="plan-btn" onClick={() => { handleBuyCredits(); setMenuOpen(false); }}>
      Anual · Ilimitado · $40 · {usdToPi(40)} Pi
    </button>

    <div className="menu-divider" />

    <p className="menu-pi-title">¿No tenés Pi todavía?</p>
    <p className="menu-pi-text">Pi es una nueva moneda digital desarrollada por doctorados de Stanford, con más de 55 millones de usuarios a nivel mundial.</p>
    <a 
      href="https://minepi.com/Betoovenn" 
      target="_blank" 
      rel="noreferrer"
      className="menu-pi-btn"
    >
      🪙 Ganá Pi gratis · Código: Betoovenn
    </a>

    <div className="menu-divider" />
    <p className="menu-version">VoxNomad v1.0 · Powered by Pi Network</p>
  </div>
)}
</div>
        {!user ? (
          <button className="pi-btn" onClick={handlePiLogin} disabled={loading}>
            {loading ? 'Conectando...' : 'Iniciar sesion con Pi'}
          </button>
        ) : (
          <div className="translator-box">
            <p className="welcome">Bienvenido, {user.username} - {credits} min</p>
            <div className="lang-selector">
  <select value={sourceLang} onChange={e => setSourceLang(e.target.value)}>
    {languages.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
  </select>
  <button className="swap-btn" onClick={() => {
    const temp = sourceLang;
    setSourceLang(targetLang);
    setTargetLang(temp);
  }}>⇄</button>
  <select value={targetLang} onChange={e => setTargetLang(e.target.value)}>
    {languages.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
  </select>
</div>
            <button
              className={isRecording ? 'mic-btn recording' : 'mic-btn'}
              onMouseDown={startRecording}
              onMouseUp={stopRecording}
              onTouchStart={startRecording}
              onTouchEnd={stopRecording}
              disabled={isTranslating}
            >
              {isTranslating ? 'T' : isRecording ? 'R' : 'M'}
            </button>
            <p className="mic-hint">
              {isTranslating ? 'Traduciendo...' : isRecording ? 'Grabando...' : 'Mantene presionado para hablar'}
            </p>
            {originalText && (
              <div className="result-box">
                <p className="result-label">Dijiste:</p>
                <p className="result-text">{originalText}</p>
                <p className="result-label">Traduccion:</p>
                <p className="result-text translated">{translatedText}</p>
              </div>
            )}
            
          </div>
        )}
        <div className="features">
          <div className="feature">Voz en tiempo real</div>
          <div className="feature">12 idiomas</div>
          <div className="feature">Pagos en Pi</div>
        </div>
      </div>
    </div>
  );
}

export default App;