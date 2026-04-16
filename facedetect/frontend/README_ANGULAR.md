# FACEDETEC - Sistema de Captura Biométrica

## 📋 Descripción

**FACEDETEC** es un componente crítico del ecosistema **SIFv3** diseñado para el Onboarding Digital bancario. Realiza captura de rostro con validación de identidad en tiempo real, asegurando la presencia física del usuario (**Liveness Detection**) y mitigando ataques de suplantación (**Anti-spoofing**).

### Características Principales

- ✅ **Liveness Detection Híbrida**: Parpadeo (EAR), movimiento cefálico, micro-movimientos
- ✅ **Anti-Spoofing 3D**: Detección de profundidad Z, análisis de textura, consistencia de movimiento
- ✅ **Control de Calidad ISO 29794-5**: Nitidez, iluminación, distancia inter-ocular, pose
- ✅ **Procesamiento en Browser**: Sin envío de video al servidor, privacidad garantizada
- ✅ **Web Workers + WASM**: Procesamiento paralelo a 30 FPS sin bloquear UI
- ✅ **Threshold Management**: Umbrales ajustables en tiempo real sin redeploy

---

## 🏗️ Arquitectura

```
┌─────────────────────────────────────────────────────────────────┐
│                    Hilo Principal (Main Thread)                  │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────┐  │
│  │ CameraStream │ -> │ VisionService│ -> │ FaceCapture UI   │  │
│  └──────────────┘    └──────────────┘    └──────────────────┘  │
│                              ↓                                  │
│                    (ImageBitmap Transfer)                       │
│                              ↓                                  │
└─────────────────────────────────────────────────────────────────┘
                                ↓
┌─────────────────────────────────────────────────────────────────┐
│                   Hilo Secundario (Web Worker)                   │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────┐  │
│  │VisionWorker  │ -> │AlgoritmosBio │ -> │CalidadImagen     │  │
│  └──────────────┘    └──────────────┘    └──────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 📁 Estructura del Proyecto

```
facedetect/
├── frontend/
│   ├── index.html              # Demo standalone (vanilla JS)
│   ├── facedetect.js           # Componente vanilla JS
│   └── src/
│       ├── app/
│       │   ├── components/     # Componentes Angular
│       │   └── services/
│       │       ├── threshold.service.ts  # Gestión de umbrales
│       │       └── vision.service.ts     # Motor de visión
│       └── workers/
│           └── vision-worker.js  # Procesamiento biométrico
├── backend/
│   ├── FaceDetectionController.java
│   ├── FaceDetectionService.java
│   ├── ThresholdManagementService.java
│   └── DTOs...
└── docs/
    ├── README.md
    └── TECHNICAL_DOCUMENTATION.md
```

---

## 🚀 Tecnologías Utilizadas

| Tecnología | Función |
|------------|---------|
| **Angular 21+** | Framework con Signals y reactividad |
| **MediaPipe Tasks Vision** | Face Landmarker (478 puntos) |
| **Web Workers** | Procesamiento paralelo sin bloqueos |
| **WebAssembly (WASM)** | Inferencia a velocidad nativa |
| **GPU Delegate (WebGL)** | Aceleración hardware |
| **ImageBitmap** | Zero-copy transfer entre threads |

---

## 🔧 Configuración de Umbrales

El sistema incluye 3 perfiles predefinidos:

### Perfil Estricto (Alto Riesgo)
```typescript
{
  antiSpoofThreshold: 0.85,
  qualityScoreMin: 80,
  blurThreshold: 80,
  minInterOcularPx: 100,
  maxRollDegrees: 8,
  minBlinksRequired: 2
}
```

### Perfil Estándar (Default)
```typescript
{
  antiSpoofThreshold: 0.70,
  qualityScoreMin: 65,
  blurThreshold: 60,
  minInterOcularPx: 90,
  maxRollDegrees: 12,
  minBlinksRequired: 1
}
```

### Perfil Flexible (Gama Baja)
```typescript
{
  antiSpoofThreshold: 0.60,
  qualityScoreMin: 50,
  blurThreshold: 45,
  minInterOcularPx: 75,
  maxRollDegrees: 18,
  minBlinksRequired: 1
}
```

---

## 📖 Uso Rápido

### Opción 1: Demo Standalone

```bash
# Abrir directamente en navegador
open facedetect/frontend/index.html
```

### Opción 2: Integración Angular

```typescript
// 1. Inyectar servicios
constructor(
  private visionService: VisionService,
  private thresholdService: ThresholdService
) {}

// 2. Inicializar
async ngOnInit() {
  await this.visionService.initialize();
  await this.visionService.setupVideo(this.videoElement);
  this.visionService.startProcessing();
}

// 3. Suscribirse a estado
this.visionService.captureReady.subscribe(ready => {
  if (ready) {
    // Habilitar botón de captura
  }
});

// 4. Capturar
const result = await this.visionService.captureFrame();
console.log(result.imageData); // Base64
console.log(result.metadata);  // Liveness + Quality scores
```

### Opción 3: Cambiar Perfil de Seguridad

```typescript
// Cargar perfil estricto
thresholdService.loadPreset('strict');

// O ajustar umbral individual
thresholdService.updateThreshold('antiSpoofThreshold', 0.75, true);
```

---

## 🧪 Algoritmos Implementados

### 1. Eye Aspect Ratio (EAR)
```
EAR = (||p2-p6|| + ||p3-p5||) / (2 * ||p1-p4||)
```
- Umbral de cierre: < 0.18
- Detecta parpadeos humanos naturales

### 2. Profundidad Z (Anti-Spoofing)
```
depthRange = max(Z) - min(Z)
```
- Mínimo aceptable: > 0.12
- Rechaza fotografías planas

### 3. Micro-Motion (Señal Vital)
```
delta = avg(distance3D(prev[i], current[i]))
```
- Rango válido: 0.0008 – 0.025
- Detecta temblores naturales vs. estática

### 4. Composite Quality Score
```
score = (sharpness * 0.3) + (illumination * 0.2) + 
        (interOcular * 0.2) + (pose * 0.15) + (faceSize * 0.15)
```
- Mínimo para captura: >= 65

---

## 🔒 Seguridad y Privacidad

- ✅ **No se envía video al servidor**: Todo el procesamiento es local
- ✅ **Solo se transmite la captura final**: Imagen JPEG comprimida + metadatos
- ✅ **Cifrado en tránsito**: TLS 1.3 para comunicación con backend
- ✅ **Session binding**: Cada captura vinculada a token JWT de sesión
- ✅ **Sin almacenamiento local**: Los frames no se persisten en el cliente

---

## 📊 Métricas de Rendimiento

| Métrica | Valor Objetivo |
|---------|---------------|
| FPS de procesamiento | 30 |
| Latencia de inferencia | < 33ms |
| Uso de CPU (promedio) | < 25% |
| Uso de memoria | < 150MB |
| Tiempo de carga inicial | < 3s |
| Tasa de falso rechazo | < 5% |
| Tasa de falso aceptación | < 0.1% |

---

## 🔗 Integración con Backend

El componente se integra con:

- **Identity Service (Spring Boot)**: Validación biométrica final
- **Keycloak (IAM)**: Autenticación y cifrado de sesión
- **Threshold Management API**: Ajuste remoto de umbrales
- **Analytics Service**: Telemetría de conversión y abandonos

### Endpoints Relacionados

```
POST   /api/face/capture          # Enviar captura biométrica
POST   /api/face/verify           # Verificar contra fuente oficial
GET    /api/thresholds/profile    # Obtener perfil activo
PUT    /api/thresholds/profile    # Actualizar perfil (admin)
POST   /api/telemetry/face-event  # Reportar evento de captura
```

---

## 🛠️ Desarrollo

### Prerrequisitos

- Node.js 18+
- Angular CLI 17+
- Navegador moderno con WebGL 2.0

### Instalación

```bash
cd facedetect/frontend
npm install
ng serve
```

### Build de Producción

```bash
ng build --configuration production
```

---

## 📄 Licencia

Propietario - Banco [Nombre]. Uso restringido a sistemas internos.

---

## 👥 Autores

- **Equipo de Arquitectura SIFv3**
- **Componente Biométrico** - Versión 2.0

---

## 📞 Soporte

Para incidencias o consultas técnicas:
- Email: arquitectura@banco.local
- Slack: #sifv3-biometria
