/**
 * VisionService - Servicio de Visión Artificial con MediaPipe
 * 
 * Orquesta la captura de video, detección facial con MediaPipe Face Landmarker,
 * y comunicación con el Web Worker para procesamiento biométrico.
 * 
 * Características:
 * - Carga diferida de modelos WASM
 * - Procesamiento a 30 FPS con GPU acceleration
 * - Zero-copy transfer con ImageBitmap
 * - Gestión reactiva con Signals (Angular 21+)
 */

import { Injectable, Signal, signal, computed } from '@angular/core';
import { FilesetResolver, FaceLandmarker, FaceLandmarkerResult } from '@mediapipe/tasks-vision';
import { thresholdService, BiometricThresholds } from '../services/threshold.service';

// Tipos de eventos del worker
interface WorkerMessage {
    type: string;
    data: any;
}

// Estado del frame procesado
interface FrameAnalysis {
    frameId: number;
    timestamp: number;
    liveness: {
        isLive: boolean;
        blinkDetected: boolean;
        headMovementDetected: boolean;
        microMotionDetected: boolean;
        scores: {
            blink: number;
            movement: number;
            microMotion: number;
        };
        details: any;
        poseWithinLimits: boolean;
    };
    quality: {
        isAcceptable: boolean;
        compositeScore: number;
        metrics: {
            sharpness: number;
            illumination: number;
            interOcularDistance: number;
            faceSize: number;
            pose: number;
        };
        issues: string[];
    };
    antiSpoof: {
        isReal: boolean;
        score: number;
        checks: {
            depthAnalysis: boolean;
            textureAnalysis: boolean;
            motionConsistency: boolean;
        };
        details: any;
    };
    compositeScore: number;
    isReadyForCapture: boolean;
}

@Injectable({
    providedIn: 'root'
})
export class VisionService {
    // Signals para estado reactivo (Angular 21+)
    private readonly isReadySignal = signal<boolean>(false);
    private readonly isProcessingSignal = signal<boolean>(false);
    private readonly faceDetectedSignal = signal<boolean>(false);
    private readonly currentFrameSignal = signal<FrameAnalysis | null>(null);
    private readonly errorSignal = signal<string | null>(null);
    private readonly loadingProgressSignal = signal<number>(0);
    
    // Computed signals para derivar estado
    readonly isReady: Signal<boolean> = computed(() => this.isReadySignal());
    readonly isProcessing: Signal<boolean> = computed(() => this.isProcessingSignal());
    readonly faceDetected: Signal<boolean> = computed(() => this.faceDetectedSignal());
    readonly currentFrame: Signal<FrameAnalysis | null> = computed(() => this.currentFrameSignal());
    readonly error: Signal<string | null> = computed(() => this.errorSignal());
    readonly loadingProgress: Signal<number> = computed(() => this.loadingProgressSignal());
    
    // Estado derivado útil para UI
    readonly captureReady: Signal<boolean> = computed(() => {
        const frame = this.currentFrameSignal();
        return frame?.isReadyForCapture === true && 
               frame.liveness.isLive === true && 
               frame.antiSpoof.isReal === true;
    });
    
    readonly qualityIssues: Signal<string[]> = computed(() => {
        const frame = this.currentFrameSignal();
        return frame?.quality.issues || [];
    });
    
    // Referencias internas
    private faceLandmarker: FaceLandmarker | null = null;
    private visionWorker: Worker | null = null;
    private videoElement: HTMLVideoElement | null = null;
    private canvasElement: HTMLCanvasElement | null = null;
    private animationFrameId: number | null = null;
    private lastProcessTime: number = 0;
    private targetFrameInterval: number = 33; // ~30 FPS
    
    /**
     * Inicializa el servicio cargando modelos MediaPipe y worker
     */
    async initialize(): Promise<boolean> {
        try {
            this.loadingProgressSignal.set(10);
            
            // 1. Inicializar Web Worker
            await this.initializeWorker();
            this.loadingProgressSignal.set(30);
            
            // 2. Cargar modelo Face Landmarker desde CDN
            await this.loadFaceLandmarker();
            this.loadingProgressSignal.set(80);
            
            // 3. Configurar umbrales desde ThresholdService
            this.setupThresholdListeners();
            this.loadingProgressSignal.set(100);
            
            this.isReadySignal.set(true);
            this.errorSignal.set(null);
            
            console.log('[VisionService] Inicialización completada');
            return true;
            
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
            this.errorSignal.set(`Error inicializando VisionService: ${errorMessage}`);
            this.isReadySignal.set(false);
            console.error('[VisionService] Error de inicialización:', error);
            return false;
        }
    }
    
    /**
     * Inicializa el Web Worker para procesamiento biométrico
     */
    private async initializeWorker(): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                // Crear worker desde archivo externo
                this.visionWorker = new Worker(
                    new URL('../workers/vision-worker.js', import.meta.url)
                );
                
                // Configurar handler de mensajes
                this.visionWorker.onmessage = (e: MessageEvent<WorkerMessage>) => {
                    this.handleWorkerMessage(e);
                };
                
                this.visionWorker.onerror = (error) => {
                    console.error('[VisionService] Error en worker:', error);
                    this.errorSignal.set('Error en procesamiento biométrico');
                };
                
                // Enviar configuración inicial
                const thresholds = thresholdService.getCurrentThresholds();
                this.visionWorker.postMessage({
                    type: 'INIT',
                    data: { thresholds }
                });
                
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    }
    
    /**
     * Carga el modelo Face Landmarker de MediaPipe
     */
    private async loadFaceLandmarker(): Promise<void> {
        try {
            const filesetResolver = await FilesetResolver.forVisionTasks(
                'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
            );
            
            this.faceLandmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
                baseOptions: {
                    modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
                    delegate: 'GPU' // Aceleración por hardware
                },
                outputFaceBlendshapes: true,
                runningMode: 'VIDEO',
                numFaces: 1
            });
            
            console.log('[VisionService] Face Landmarker cargado correctamente');
        } catch (error) {
            console.error('[VisionService] Error cargando modelo:', error);
            throw new Error('No se pudo cargar el modelo biométrico');
        }
    }
    
    /**
     * Configura listeners para cambios en umbrales
     */
    private setupThresholdListeners(): void {
        thresholdService.onChange((thresholds: BiometricThresholds) => {
            console.log('[VisionService] Umbrales actualizados, notificando al worker...');
            
            if (this.visionWorker) {
                this.visionWorker.postMessage({
                    type: 'INIT',
                    data: { thresholds }
                });
            }
        });
    }
    
    /**
     * Maneja mensajes provenientes del worker
     */
    private handleWorkerMessage(event: MessageEvent<WorkerMessage>): void {
        const { type, data } = event.data;
        
        switch (type) {
            case 'INITIALIZED':
                console.log('[VisionService] Worker listo');
                break;
                
            case 'FRAME_PROCESSED':
                this.currentFrameSignal.set(data as FrameAnalysis);
                this.faceDetectedSignal.set(true);
                this.isProcessingSignal.set(false);
                break;
                
            case 'ERROR':
                this.errorSignal.set(data.message);
                this.isProcessingSignal.set(false);
                console.error('[VisionService] Error del worker:', data);
                break;
                
            case 'THRESHOLDS':
                console.log('[VisionService] Umbrales recibidos del worker:', data);
                break;
                
            default:
                console.warn('[VisionService] Tipo de mensaje desconocido:', type);
        }
    }
    
    /**
     * Configura el elemento de video para captura
     */
    async setupVideo(videoElement: HTMLVideoElement): Promise<boolean> {
        try {
            this.videoElement = videoElement;
            
            // Solicitar acceso a cámara con optimizaciones
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    facingMode: 'user',
                    frameRate: { ideal: 30 }
                },
                audio: false
            });
            
            videoElement.srcObject = stream;
            
            return new Promise((resolve) => {
                videoElement.onloadedmetadata = () => {
                    videoElement.play();
                    console.log('[VisionService] Video configurado:', 
                        `${videoElement.videoWidth}x${videoElement.videoHeight}`);
                    resolve(true);
                };
            });
            
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
            this.errorSignal.set(`Error accediendo a cámara: ${errorMessage}`);
            console.error('[VisionService] Error configurando video:', error);
            return false;
        }
    }
    
    /**
     * Inicia el loop de procesamiento de frames
     */
    startProcessing(): void {
        if (!this.videoElement || !this.faceLandmarker) {
            console.error('[VisionService] No se puede iniciar: video o landmarker no disponibles');
            return;
        }
        
        const processLoop = () => {
            if (this.videoElement && this.videoElement.readyState >= 2) {
                this.processFrame();
            }
            
            this.animationFrameId = requestAnimationFrame(processLoop);
        };
        
        processLoop();
        console.log('[VisionService] Procesamiento iniciado');
    }
    
    /**
     * Detiene el loop de procesamiento
     */
    stopProcessing(): void {
        if (this.animationFrameId !== null) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
            console.log('[VisionService] Procesamiento detenido');
        }
    }
    
    /**
     * Procesa un frame individual
     */
    private processFrame(): void {
        if (!this.videoElement || !this.faceLandmarker || !this.visionWorker) {
            return;
        }
        
        const now = performance.now();
        
        // Throttle para mantener ~30 FPS
        if (now - this.lastProcessTime < this.targetFrameInterval) {
            return;
        }
        
        this.lastProcessTime = now;
        this.isProcessingSignal.set(true);
        
        try {
            // 1. Detectar landmarks con MediaPipe
            const startTime = performance.now();
            const landmarkerResult = this.faceLandmarker.detectForVideo(
                this.videoElement,
                startTime
            );
            
            // 2. Verificar si hay rostro detectado
            if (!landmarkerResult.faceLandmarks || landmarkerResult.faceLandmarks.length === 0) {
                this.faceDetectedSignal.set(false);
                this.isProcessingSignal.set(false);
                return;
            }
            
            const landmarks = landmarkerResult.faceLandmarks[0];
            const faceGeometry = this.extractFaceGeometry(landmarkerResult);
            
            // 3. Crear ImageBitmap para zero-copy transfer
            createImageBitmap(this.videoElement).then(imageBitmap => {
                // 4. Enviar al worker para análisis biométrico
                this.visionWorker!.postMessage({
                    type: 'PROCESS_FRAME',
                    data: {
                        imageBitmap,
                        landmarks,
                        faceGeometry,
                        timestamp: Date.now()
                    }
                }, [imageBitmap]); // Transferir ownership
            });
            
        } catch (error) {
            console.error('[VisionService] Error procesando frame:', error);
            this.errorSignal.set('Error procesando frame de video');
            this.isProcessingSignal.set(false);
        }
    }
    
    /**
     * Extrae geometría facial desde resultados de MediaPipe
     */
    private extractFaceGeometry(result: FaceLandmarkerResult): any {
        if (!result.faceLandmarks || result.faceLandmarks.length === 0) {
            return null;
        }
        
        const landmarks = result.faceLandmarks[0];
        
        // Calcular pose cefálica aproximada desde blendshapes o landmarks
        let yaw = 0, pitch = 0, roll = 0;
        
        if (result.faceBlendshapes && result.faceBlendshapes.length > 0) {
            // Usar blendshapes para estimar pose más precisa
            const blendshapes = result.faceBlendshapes[0].categories;
            // Extracción simplificada - en producción usar matriz completa
        } else {
            // Estimación básica desde landmarks
            const noseTip = landmarks[1];
            const leftEye = landmarks[33];
            const rightEye = landmarks[263];
            const mouthLeft = landmarks[61];
            const mouthRight = landmarks[291];
            
            // Yaw: diferencia horizontal entre ojos
            yaw = (rightEye.x - leftEye.x) * 50;
            
            // Pitch: posición vertical de nariz respecto a ojos
            pitch = ((leftEye.y + rightEye.y) / 2 - noseTip.y) * 80;
            
            // Roll: inclinación de la línea de los ojos
            roll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * 57.3;
        }
        
        return {
            pose: { yaw, pitch, roll, yawDegrees: yaw, pitchDegrees: pitch, rollDegrees: roll },
            landmarks: landmarks
        };
    }
    
    /**
     * Captura el frame actual como imagen Base64
     */
    captureFrame(): Promise<{ imageData: string; metadata: any } | null> {
        return new Promise((resolve) => {
            if (!this.videoElement || !this.canvasElement) {
                resolve(null);
                return;
            }
            
            const canvas = document.createElement('canvas');
            canvas.width = this.videoElement.videoWidth;
            canvas.height = this.videoElement.videoHeight;
            const ctx = canvas.getContext('2d');
            
            if (!ctx) {
                resolve(null);
                return;
            }
            
            ctx.drawImage(this.videoElement, 0, 0);
            
            const imageData = canvas.toDataURL('image/jpeg', 0.92);
            const metadata = this.currentFrameSignal();
            
            resolve({
                imageData,
                metadata: metadata ? {
                    liveness: metadata.liveness,
                    quality: metadata.quality,
                    antiSpoof: metadata.antiSpoof,
                    compositeScore: metadata.compositeScore,
                    capturedAt: new Date().toISOString()
                } : null
            });
        });
    }
    
    /**
     * Configura canvas para overlay visual
     */
    setCanvas(canvasElement: HTMLCanvasElement): void {
        this.canvasElement = canvasElement;
    }
    
    /**
     * Libera recursos del servicio
     */
    dispose(): void {
        this.stopProcessing();
        
        if (this.visionWorker) {
            this.visionWorker.postMessage({ type: 'RESET' });
            this.visionWorker.terminate();
            this.visionWorker = null;
        }
        
        if (this.faceLandmarker) {
            this.faceLandmarker.close();
            this.faceLandmarker = null;
        }
        
        if (this.videoElement && this.videoElement.srcObject) {
            const tracks = (this.videoElement.srcObject as MediaStream).getTracks();
            tracks.forEach(track => track.stop());
            this.videoElement.srcObject = null;
        }
        
        // Reset signals
        this.isReadySignal.set(false);
        this.faceDetectedSignal.set(false);
        this.currentFrameSignal.set(null);
        
        console.log('[VisionService] Recursos liberados');
    }
    
    /**
     * Obtiene estadísticas de rendimiento
     */
    getPerformanceStats(): {
        fps: number;
        processingTime: number;
        isUsingGPU: boolean;
    } {
        return {
            fps: 1000 / this.targetFrameInterval,
            processingTime: performance.now() - this.lastProcessTime,
            isUsingGPU: true // GPU delegate activado por defecto
        };
    }
}
