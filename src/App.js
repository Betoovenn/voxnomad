import React, { useState, useEffect, useRef } from 'react';
import './App.css';

const BACKEND_URL = '';
const MAINNET_ENABLED = false; // cambiar a true cuando Pi apruebe la app para Mainnet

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

  // --- Modo Conversacion ---
  const [convMode, setConvMode] = useState(false);
  const [langBottom, setLangBottom] = useState('es');
  const [langTop, setLangTop] = useState('en');
  const [recordingSide, setRecordingSide] = useState(null); // 'bottom' | 'top' | null
  const [lastSpeaker, setLastSpeaker] = useState(null); // 'bottom' | 'top' | null
  const [speakerText, setSpeakerText] = useState('');
  const [listenerText, setListenerText] = useState('');

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  const onIncompletePaymentFound = (payment) => {
    console.log('Pago incompleto:', payment);
  };

  const fetchCredits = async (uid) => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/credits?uid=${uid}`);
      const data = await response.json();
      if (typeof data.credits === 'number') {
        setCredits(data.credits);
      }
    } catch (error) {
      console.error('Error al consultar creditos:', error);
    }
  };

  const handlePiLogin = async () => {
    setLoading(true);
    try {
      const scopes = ['username', 'payments'];
      const authResult = await window.Pi.authenticate(scopes, onIncompletePaymentFound);
      setUser(authResult.user);
      if (authResult.user && authResult.user.uid) {
        await fetchCredits(authResult.user.uid);
      }
    } catch (error) {
      console.error('Error login Pi:', error);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (window.Pi) {
      window.Pi.init({ version: "2.0", sandbox: true });
      handlePiLogin();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const handleBuyCredits = async (piAmount, creditsAmount, planName) => {
    if (!window.Pi) return;
    try {
      // eslint-disable-next-line no-unused-vars
      const payment = await window.Pi.createPayment({
        amount: piAmount,
        memo: `VoxNomad - ${planName}`,
        metadata: { credits: creditsAmount }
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
          setCredits(prev => prev + creditsAmount);
          alert(`${creditsAmount} traducciones agregadas!`);
        },
        onCancel: (paymentId) => console.log('Cancelado:', paymentId),
        onError: (error) => console.error('Error pago:', error)
      });
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const handlePlanClick = (piAmount, creditsAmount, planName) => {
    if (!MAINNET_ENABLED) {
      alert('Los planes estaran disponibles cuando VoxNomad pase a Mainnet. Por ahora, disfruta las traducciones gratis!');
      return;
    }
    handleBuyCredits(piAmount, creditsAmount, planName);
    setMenuOpen(false);
  };

  // --- Modo Clasico: grabacion ---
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
      if (user && user.uid) {
        fetchCredits(user.uid);
      }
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

  // --- Modo Conversacion: grabacion ---
  const startRecordingConv = async (side) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      chunksRef.current = [];
      mediaRecorderRef.current.ondataavailable = (e) => chunksRef.current.push(e.data);
      mediaRecorderRef.current.onstop = () => handleConversationTranslate(side);
      mediaRecorderRef.current.start();
      setRecordingSide(side);
    } catch (error) {
      alert('Error al acceder al microfono');
    }
  };

  const stopRecordingConv = () => {
    mediaRecorderRef.current.stop();
    setRecordingSide(null);
    setIsTranslating(true);
  };

  const handleConversationTranslate = async (side) => {
    const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
    const formData = new FormData();
    formData.append('audio', audioBlob, 'audio.webm');
    const srcLang = side === 'bottom' ? langBottom : langTop;
    const tgtLang = side === 'bottom' ? langTop : langBottom;
    formData.append('sourceLang', srcLang);
    formData.append('targetLang', tgtLang);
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
      setLastSpeaker(side);
      setSpeakerText(original);
      setListenerText(translated);
      if (user && user.uid) {
        fetchCredits(user.uid);
      }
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

  const swapConvLangs = () => {
    const temp = langBottom;
    setLangBottom(langTop);
    setLangTop(temp);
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

    {user && (
      <button
        className="plan-btn plan-popular"
        onClick={() => { setConvMode(!convMode); setMenuOpen(false); }}
      >
        {convMode ? '🔄 Volver a Modo Clasico' : '🔄 Activar Modo Conversacion'}
      </button>
    )}

    <div className="menu-divider" />

    <p className="menu-pi-title">Planes VoxNomad</p>

    <button className="plan-btn" onClick={() => handlePlanClick(parseFloat(usdToPi(0.50)), 60, 'Pack Basico')}>
      Pack Basico · 60 traducciones · $0.50 · {usdToPi(0.50)} Pi {!MAINNET_ENABLED && '(Proximamente)'}
    </button>

    <button className="plan-btn plan-popular" onClick={() => handlePlanClick(parseFloat(usdToPi(5)), 2500, 'Mensual')}>
      Mensual · 2500 traducciones · $5 · {usdToPi(5)} Pi ⭐ {!MAINNET_ENABLED && '(Proximamente)'}
    </button>

    <button className="plan-btn" onClick={() => handlePlanClick(parseFloat(usdToPi(40)), 99999, 'Anual')}>
      Anual · Ilimitado · $40 · {usdToPi(40)} Pi {!MAINNET_ENABLED && '(Proximamente)'}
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
        ) : convMode ? (
          // ===== MODO CONVERSACION =====
          <div className="translator-box">
            <div style={{ transform: 'rotate(180deg)' }}>
              <div className="result-box" style={{ minHeight: '140px' }}>
                {lastSpeaker === 'top' && (
                  <>
                    <p className="result-label">Dijiste:</p>
                    <p className="result-text">{speakerText}</p>
                  </>
                )}
                {lastSpeaker === 'bottom' && (
                  <>
                    <p className="result-label">Traduccion:</p>
                    <p className="result-text translated">{listenerText}</p>
                  </>
                )}
              </div>
              <div className="lang-selector" style={{ justifyContent: 'center' }}>
                <select value={langTop} onChange={e => setLangTop(e.target.value)}>
                  {languages.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
                </select>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 16px' }}>
                <img src="/logo vox 3.png" alt="VoxNomad" style={{ width: '32px', height: '32px', borderRadius: '50%' }} />
                <button
                  className={recordingSide === 'top' ? 'mic-btn recording' : 'mic-btn'}
                  style={{ width: '56px', height: '56px', fontSize: '0.9em' }}
                  onMouseDown={() => startRecordingConv('top')}
                  onMouseUp={stopRecordingConv}
                  onTouchStart={() => startRecordingConv('top')}
                  onTouchEnd={stopRecordingConv}
                  disabled={isTranslating}
                >
                  {recordingSide === 'top' ? 'R' : 'M'}
                </button>
              </div>
            </div>

            <div style={{ textAlign: 'center', margin: '8px 0' }}>
              <p className="welcome" style={{ fontSize: '0.8em', margin: '2px 0' }}>{credits} traducciones</p>
              <button className="swap-btn" onClick={swapConvLangs}>⇅</button>
            </div>

            <div>
              <div className="result-box" style={{ minHeight: '140px' }}>
                {lastSpeaker === 'bottom' && (
                  <>
                    <p className="result-label">Dijiste:</p>
                    <p className="result-text">{speakerText}</p>
                  </>
                )}
                {lastSpeaker === 'top' && (
                  <>
                    <p className="result-label">Traduccion:</p>
                    <p className="result-text translated">{listenerText}</p>
                  </>
                )}
              </div>
              <div className="lang-selector" style={{ justifyContent: 'center' }}>
                <select value={langBottom} onChange={e => setLangBottom(e.target.value)}>
                  {languages.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
                </select>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 16px' }}>
                <img src="/logo vox 3.png" alt="VoxNomad" style={{ width: '32px', height: '32px', borderRadius: '50%' }} />
                <button
                  className={recordingSide === 'bottom' ? 'mic-btn recording' : 'mic-btn'}
                  style={{ width: '56px', height: '56px', fontSize: '0.9em' }}
                  onMouseDown={() => startRecordingConv('bottom')}
                  onMouseUp={stopRecordingConv}
                  onTouchStart={() => startRecordingConv('bottom')}
                  onTouchEnd={stopRecordingConv}
                  disabled={isTranslating}
                >
                  {recordingSide === 'bottom' ? 'R' : 'M'}
                </button>
              </div>
            </div>
          </div>
            ) : (
          // ===== MODO CLASICO =====
          <div className="translator-box">
            <p className="welcome">Bienvenido, {user.username} - {credits} traducciones</p>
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