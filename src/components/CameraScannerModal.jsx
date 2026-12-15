import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';

export default function CameraScannerModal({
  area,
  onClose,
  onCodeDetected,
  onRequestManual
}) {
  const videoRef = useRef(null);
  const controlsRef = useRef(null);
  const fileInputRef = useRef(null);
  const detectedLockRef = useRef(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [statusMsg, setStatusMsg] = useState(
    'Cámara apagada para ahorrar batería. Tocá "Activar cámara" o "Leer desde foto".'
  );
  const [errorMsg, setErrorMsg] = useState('');

  const stopCamera = () => {
    try {
      if (controlsRef.current) {
        controlsRef.current.stop();
        controlsRef.current = null;
      }
    } catch {
      // Ignorar errores al detener el stream
    }

    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks();
      tracks.forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }

    setTorchOn(false);
    setTorchSupported(false);
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setErrorMsg('');
    detectedLockRef.current = false;
    setStatusMsg('Iniciando cámara trasera...');
    setCameraActive(true);

    try {
      const reader = new BrowserMultiFormatReader();
      const constraints = {
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      };

      const controls = await reader.decodeFromConstraints(
        constraints,
        videoRef.current,
        (result, err) => {
          if (result && !detectedLockRef.current) {
            detectedLockRef.current = true;
            const rawText = result.getText();
            stopCamera();
            onCodeDetected(rawText);
          }

          if (err && err.name !== 'NotFoundException') {
            // NotFoundException ocurre en cada frame sin código visible; es normal
          }
        }
      );

      controlsRef.current = controls;
      if (videoRef.current) {
        try {
      await videoRef.current.play();
      } catch {
        // Safari puede requerir reproducción automática ya en curso
      }
      }
      setStatusMsg('Apuntá al código de barras o QR...');

      // Detectar si el track soporta linterna / torch
      const stream = videoRef.current?.srcObject;
      const track = stream?.getVideoTracks?.()?.[0];
      if (track && typeof track.getCapabilities === 'function') {
        const capabilities = track.getCapabilities();
        if (capabilities.torch) {
          setTorchSupported(true);
        }
      }
    } catch (err) {
      stopCamera();
      setErrorMsg(
        err?.message ||
          'No se pudo acceder a la cámara. Revisá los permisos en Safari o usá "Leer desde foto".'
      );
    }
  };

  const toggleTorch = async () => {
    const stream = videoRef.current?.srcObject;
    const track = stream?.getVideoTracks?.()?.[0];
    if (!track || !torchSupported) return;

    try {
      const nextState = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: nextState }]
      });
      setTorchOn(nextState);
    } catch {
      setErrorMsg('Este dispositivo o navegador no permitió cambiar la luz desde la web.');
    }
  };

  const handlePhotoFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    stopCamera();
    setErrorMsg('');
    setStatusMsg('Analizando código en la foto...');

    const imgUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = imgUrl;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const reader = new BrowserMultiFormatReader();
      const result = await reader.decodeFromImageElement(img);
      URL.revokeObjectURL(imgUrl);
      onCodeDetected(result.getText());
    } catch {
      URL.revokeObjectURL(imgUrl);
      setStatusMsg('No se detectó un código claro en la foto.');
      setErrorMsg(
        'No se pudo leer el código desde la imagen. Probá con otra foto o cargalo manualmente.'
      );
    } finally {
      event.target.value = '';
    }
  };

  const handleCloseModal = () => {
    stopCamera();
    onClose();
  };

  const handleManualClick = () => {
    stopCamera();
    onRequestManual('');
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card scanner-modal">
        <div className="modal-header">
          <div>
            <span className="modal-eyebrow">Escaneando en: {area}</span>
            <h2>Lector de Código / QR</h2>
          </div>
          <button
            type="button"
            className="btn-ghost"
            onClick={handleCloseModal}
          >
            Cerrar lector
          </button>
        </div>

        <div className="scanner-viewport">
          {cameraActive ? (
            <video
              ref={videoRef}
              className="scanner-video"
              playsInline
              muted
            />
          ) : (
            <div className="scanner-placeholder">
              <p>{statusMsg}</p>
            </div>
          )}
          {cameraActive && <div className="scanner-reticle" aria-hidden="true" />}
        </div>

        {cameraActive && (
          <p className="scanner-status-text">{statusMsg}</p>
        )}

        {errorMsg && <div className="alert-error">{errorMsg}</div>}

        <div className="scanner-actions">
          {!cameraActive ? (
            <button
              type="button"
              className="btn-primary btn-lg"
              onClick={startCamera}
            >
              Activar cámara
            </button>
          ) : (
            <button
              type="button"
              className="btn-secondary btn-lg"
              onClick={stopCamera}
            >
              Apagar cámara
            </button>
          )}

          {cameraActive && torchSupported && (
            <button
              type="button"
              className={`btn-torch btn-lg ${torchOn ? 'is-on' : ''}`}
              onClick={toggleTorch}
            >
              {torchOn ? 'Apagar luz' : 'Encender luz'}
            </button>
          )}

          <button
            type="button"
            className="btn-outline btn-lg"
            onClick={() => fileInputRef.current?.click()}
          >
            Tomar foto / Leer imagen
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={handlePhotoFileChange}
          />

          <button
            type="button"
            className="btn-ghost"
            onClick={handleManualClick}
          >
            Carga manual sin escanear
          </button>
        </div>
      </div>
    </div>
  );
}
