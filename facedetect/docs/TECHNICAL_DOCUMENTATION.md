# Componente Facedetect - Documentación Técnica

## Visión General

El componente **Facedetect** es el núcleo de seguridad y experiencia de usuario para la verificación de identidad digital en aplicaciones bancarias. Implementa pruebas de vida (liveness detection) y anti-spoofing directamente en el navegador.

## Arquitectura

```
┌─────────────────────────────────────────────────────────────┐
│                      Frontend (Browser)                      │
│  ┌──────────────────────────────────────────────────────┐   │
│  │           FaceDetectComponent (JavaScript)            │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌────────────┐  │   │
│  │  │   Liveness   │  │    Quality   │  │   Capture  │  │   │
│  │  │  Detection   │  │    Control   │  │   Manager  │  │   │
│  │  └──────────────┘  └──────────────┘  └────────────┘  │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                            │
                            │ HTTPS / JSON
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                   Backend (Spring Boot)                      │
│  ┌────────────────┐  ┌────────────────┐  ┌──────────────┐  │
│  │     Face       │  │   Threshold    │  │   Identity   │  │
│  │  Detection     │  │  Management    │  │   Service    │  │
│  │   Service      │  │    Service     │  │  (External)  │  │
│  └────────────────┘  └────────────────┘  └──────────────┘  │
└─────────────────────────────────────────────────────────────┘
                            │
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│              External Services                               │
│  ┌──────────────┐  ┌──────────────┐  ┌─────────────────┐   │
│  │   Keycloak   │  │   Biometric  │  │    Analytics    │   │
│  │     (IAM)    │  │    Engine    │  │   (Telemetry)   │   │
│  └──────────────┘  └──────────────┘  └─────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## Características Principales

### 1. Detección de Vida (Liveness Detection)

#### A. Detección de Parpadeo (EAR - Eye Aspect Ratio)
- Monitorea la apertura ocular en tiempo real
- Umbral configurable (default: 0.25)
- Detecta parpadeos humanos naturales vs. estáticos

#### B. Análisis de Movimiento Dinámico
- Solicita giros leves de cabeza (Yaw/Pitch/Roll)
- Verifica tridimensionalidad del rostro
- Umbral de movimiento: 15 grados (configurable)

#### C. Micro-movimiento
- Detecta variaciones mínimas de facciones
- Diferencia entre imagen estática y sujeto vivo
- Análisis de varianza entre frames consecutivos

### 2. Anti-Spoofing 3D

- **Detección de Fotografías**: Ausencia de relieve 3D
- **Detección de Pantallas**: Texturas de píxeles y brillos artificiales
- **Detección de Máscaras**: Análisis de profundidad facial

### 3. Control de Calidad Automático

| Parámetro | Mínimo | Máximo | Descripción |
|-----------|--------|--------|-------------|
| Brillo | 80 | 200 | Evita sobre/sub exposición |
| Nitidez | 100 | - | Rechaza imágenes borrosas |
| Tamaño Rostro | 0.3 | - | Porcentaje mínimo del frame |

### 4. Sistema de Calibración (Threshold Management)

#### Perfiles Predefinidos

**Perfil Estricto** (Alto Riesgo)
```javascript
{
  earThreshold: 0.20,
  brightnessMin: 100,
  brightnessMax: 180,
  blurThreshold: 150,
  depthThreshold: 0.8,
  textureThreshold: 0.7
}
```

**Perfil Estándar** (Default)
```javascript
{
  earThreshold: 0.25,
  brightnessMin: 80,
  brightnessMax: 200,
  blurThreshold: 100,
  depthThreshold: 0.7,
  textureThreshold: 0.6
}
```

**Perfil Flexible** (Gama Baja)
```javascript
{
  earThreshold: 0.30,
  brightnessMin: 60,
  brightnessMax: 220,
  blurThreshold: 80,
  depthThreshold: 0.6,
  textureThreshold: 0.5
}
```

## API Endpoints

### Frontend → Backend

#### POST `/api/v1/facedetect/capture`
Procesa captura facial completa
```json
{
  "session_id": "uuid",
  "user_id": "user123",
  "image_data": "base64...",
  "quality_scores": {
    "brightness": 150,
    "sharpness": 120,
    "faceDetected": true,
    "liveness": 0.85
  },
  "liveness_checks": {
    "blink_detected": true,
    "head_movement": true,
    "micro_movement": true,
    "face_detection": true
  }
}
```

#### Response
```json
{
  "success": true,
  "verification_id": "uuid",
  "status": "SUCCESS",
  "confidence_score": 0.92,
  "liveness_score": 0.88,
  "quality_score": 0.85,
  "anti_spoofing_result": {
    "is_real_person": true,
    "photo_attack_detected": false,
    "screen_attack_detected": false,
    "mask_attack_detected": false,
    "confidence": 0.90
  }
}
```

#### PUT `/api/v1/facedetect/thresholds` (Admin)
Actualiza umbrales en tiempo real

#### GET `/api/v1/facedetect/thresholds?profile=standard` (Admin)
Obtiene configuración actual

## Integración

### Frontend (HTML/JS)

```html
<!-- Incluir el componente -->
<script src="facedetect.js"></script>

<!-- Inicializar -->
<script>
const faceDetect = new FaceDetectComponent({
  profile: 'standard',
  earThreshold: 0.25
});

await faceDetect.initialize('videoElement', 'canvasElement');

// Configurar callbacks
faceDetect.on('onProgress', (data) => {
  console.log('Progreso:', data);
});

faceDetect.on('onCapture', async (capture) => {
  // Enviar al backend
  const response = await fetch('/api/v1/facedetect/capture', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      session_id: sessionId,
      image_data: capture.blob,
      quality_scores: capture.quality
    })
  });
});

// Iniciar captura
await faceDetect.startCapture();
</script>
```

### Backend (Spring Boot)

```java
@RestController
@RequestMapping("/api/v1/facedetect")
public class FaceDetectionController {
    
    @Autowired
    private FaceDetectionService faceDetectionService;
    
    @PostMapping("/capture")
    public ResponseEntity<FaceCaptureResponse> processCapture(
            @RequestBody FaceCaptureRequest request) {
        
        FaceCaptureResponse response = 
            faceDetectionService.processCapture(request);
        
        return ResponseEntity.ok(response);
    }
}
```

## Requisitos Técnicos

### Frontend
- Navegadores modernos con soporte WebRTC
- Cámara frontal mínima 720p
- JavaScript ES6+
- Conexión HTTPS obligatoria

### Backend
- Java 17+
- Spring Boot 3.x
- OpenCV (opcional, para procesamiento avanzado)
- PostgreSQL (almacenamiento de verificaciones)

## Cumplimiento Normativo

- **ISO 29794-5**: Estándar de biometría facial
- **GDPR**: Protección de datos biométricos
- **PCI-DSS**: Seguridad en transacciones

## Métricas y Telemetría

El sistema reporta eventos para análisis de conversión:
- Tasa de éxito en primer intento
- Tiempo promedio de captura
- Motivos de rechazo más comunes
- Impacto de umbrales en conversión

## Seguridad

- Todas las comunicaciones cifradas (TLS 1.3)
- Imágenes biométricas nunca almacenadas en frontend
- Sesiones vinculadas a tokens JWT (Keycloak)
- Logs sin datos sensibles

## Próximas Mejoras

1. Integración con SDKs nativos (iOS/Android)
2. Machine Learning para detección de spoofing
3. Soporte para verificación continua
4. Análisis de emociones para UX

---

**Versión**: 1.0.0  
**Última Actualización**: 2024  
**Contacto**: equipo-seguridad@banco.com
