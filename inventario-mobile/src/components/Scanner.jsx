import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

export default function Scanner({ onScanSuccess }) {
  const [isScanning, setIsScanning] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState(null);

  const html5QrcodeRef = useRef(null);
  const activeTrackRef = useRef(null);

  const ELEMENT_ID = "reader-canvas";

  // Sonido Beep
  const playBeepSound = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start();
      osc.stop(audioCtx.currentTime + 0.15);
    } catch (_) {}
  };

  // Vibración
  const triggerVibration = () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([100, 50, 100]);
    }
  };

  const startScanner = async () => {
    setIsScanning(true);
    setFeedbackMsg(null);

    try {
      // 1. SOLICITUD DE PERMISO EXPLÍCITA NATIVA
      // Esto gatilla el cartel del navegador ("Permitir acceso a la cámara")
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { exact: "environment" } }
      }).catch(async () => {
        // Fallback para dispositivos que no soportan el constraint "exact"
        return await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      });

      // Liberar el stream temporal para que Html5Qrcode tome el control del hardware
      stream.getTracks().forEach(track => track.stop());

      // 2. Inicializar Html5Qrcode
      const html5Qrcode = new Html5Qrcode(ELEMENT_ID);
      html5QrcodeRef.current = html5Qrcode;

      const config = {
        fps: 15,
        qrbox: (w, h) => {
          const minEdge = Math.min(w, h);
          return {
            width: Math.floor(minEdge * 0.85),
            height: Math.floor(minEdge * 0.45)
          };
        },
        aspectRatio: 1.0
      };

      // 3. Arrancar la cámara usando facingMode estándar
      await html5Qrcode.start(
        { facingMode: "environment" },
        config,
        async (decodedText) => {
          await stopScanner();
          playBeepSound();
          triggerVibration();
          setFeedbackMsg(`¡Leído! Código: ${decodedText}`);
          onScanSuccess(decodedText);
        },
        () => {}
      );

      // 4. Aplicar mejoras de Enfoque Continuo y Detección de Linterna una vez abierta la cámara
      const videoElem = document.querySelector(`#${ELEMENT_ID} video`);
      if (videoElem && videoElem.srcObject) {
        const track = videoElem.srcObject.getVideoTracks()[0];
        activeTrackRef.current = track;

        const capabilities = track.getCapabilities ? track.getCapabilities() : {};

        // Sombra / Linterna
        if (capabilities.torch) {
          setTorchAvailable(true);
        }

        // Intento de forzar enfoque continuo
        if (capabilities.focusMode && capabilities.focusMode.includes('continuous')) {
          track.applyConstraints({
            advanced: [{ focusMode: 'continuous' }]
          }).catch(() => {});
        }
      }

    } catch (err) {
      console.error("Error al acceder a la cámara:", err);
      setIsScanning(false);
      setFeedbackMsg("⚠️ No se puede acceder a la cámara. Revisá los permisos del navegador o la PWA.");
    }
  };

  const stopScanner = async () => {
    if (html5QrcodeRef.current && html5QrcodeRef.current.isScanning) {
      try {
        await html5QrcodeRef.current.stop();
        html5QrcodeRef.current.clear();
      } catch (err) {
        console.warn("Error deteniendo el scanner:", err);
      }
    }
    activeTrackRef.current = null;
    setTorchAvailable(false);
    setTorchOn(false);
    setIsScanning(false);
  };

  const toggleTorch = async () => {
    if (!activeTrackRef.current) return;
    const nextState = !torchOn;
    try {
      await activeTrackRef.current.applyConstraints({
        advanced: [{ torch: nextState }]
      });
      setTorchOn(nextState);
    } catch (err) {
      console.warn("Error al cambiar estado de la linterna:", err);
    }
  };

  // INICIO AUTOMÁTICO: Dispara el pedido de permisos penas se monta el componente
  useEffect(() => {
    startScanner();
    return () => {
      stopScanner();
    };
  }, []);

  return (
    <div style={{ width: '100%', maxWidth: '420px', margin: '0 auto', textAlign: 'center' }}>
      
      <div 
        style={{ 
          position: 'relative', 
          width: '100%', 
          minHeight: isScanning ? '280px' : '0px', 
          backgroundColor: '#111', 
          borderRadius: '12px', 
          overflow: 'hidden',
          marginBottom: '12px',
          display: isScanning ? 'block' : 'none'
        }}
      >
        <div id={ELEMENT_ID} style={{ width: '100%' }}></div>

        {torchAvailable && (
          <button
            type="button"
            onClick={toggleTorch}
            style={{
              position: 'absolute',
              top: '12px',
              right: '12px',
              zIndex: 10,
              padding: '8px 14px',
              borderRadius: '20px',
              border: 'none',
              backgroundColor: torchOn ? '#f59e0b' : 'rgba(0,0,0,0.6)',
              color: '#fff',
              fontWeight: 'bold',
              cursor: 'pointer',
              backdropFilter: 'blur(4px)'
            }}
          >
            {torchOn ? '💡 Apagar Luz' : '🔦 Encender Luz'}
          </button>
        )}
      </div>

      {feedbackMsg && (
        <div style={{
          padding: '12px',
          marginBottom: '12px',
          borderRadius: '8px',
          backgroundColor: feedbackMsg.includes('⚠️') ? '#fee2e2' : '#d1fae5',
          color: feedbackMsg.includes('⚠️') ? '#991b1b' : '#065f46',
          fontWeight: '600',
          fontSize: '0.95rem',
          border: `1px solid ${feedbackMsg.includes('⚠️') ? '#fca5a5' : '#a7f3d0'}`
        }}>
          {feedbackMsg}
        </div>
      )}

      {!isScanning && (
        <button
          type="button"
          onClick={startScanner}
          style={{
            width: '100%',
            padding: '14px',
            fontSize: '1rem',
            fontWeight: 'bold',
            borderRadius: '8px',
            backgroundColor: '#2563eb',
            color: '#ffffff',
            border: 'none',
            cursor: 'pointer',
            boxShadow: '0 2px 6px rgba(37,99,235,0.3)'
          }}
        >
          📷 Reintentar / Activar Cámara
        </button>
      )}
    </div>
  );
}