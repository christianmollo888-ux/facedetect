/**
 * FaceCaptureComponent - Componente Angular para Captura Biométrica
 * 
 * Implementa la UI de captura de rostro con:
 * - Guía visual de encuadre (overlay SVG)
 * - Indicadores de calidad en tiempo real
 * - Feedback de liveness detection
 * - Panel de configuración de umbrales (admin)
 * 
 * @version 2.0 - Angular 21+ con Signals
 */

import { Component, OnInit, OnDestroy, ElementRef, ViewChild, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VisionService } from '../../services/vision.service';
import { thresholdService, BiometricThresholds } from '../../services/threshold.service';
import { Subscription } from 'rxjs';

interface QualityIndicator {
    name: string;
    value: number;
    status: 'good' | 'warning' | 'error';
    icon: string;
}

@Component({
    selector: 'app-face-capture',
    standalone: true,
    imports: [CommonModule, FormsModule],
    template: `
        <div class="face-capture-container">
            <!-- Header -->
            <header class="capture-header">
                <h1>Verificación de Identidad</h1>
                <p class="subtitle">Posicione su rostro dentro del marco y siga las instrucciones</p>
            </header>

            <!-- Main Content -->
            <main class="capture-main">
                <!-- Video Container -->
                <div class="video-wrapper" [class.ready]="visionService.isReady()">
                    <video 
                        #videoElement 
                        autoplay 
                        playsinline 
                        muted
                        class="video-feed"
                        [class.hidden]="!visionService.isReady()">
                    </video>
                    
                    <!-- Overlay de guía -->
                    <svg class="face-guide-overlay" viewBox="0 0 400 500">
                        <!-- Silueta facial -->
                        <ellipse cx="200" cy="220" rx="120" ry="160" 
                                 class="guide-oval" 
                                 [class.valid]="captureReady()"
                                 [class.invalid]="qualityIssues().length > 0"/>
                        
                        <!-- Líneas de alineación -->
                        <line x1="200" y1="80" x2="200" y2="380" class="guide-line vertical"/>
                        <line x1="100" y1="220" x2="300" y2="220" class="guide-line horizontal"/>
                        
                        <!-- Indicadores de ojos -->
                        <circle cx="160" cy="190" r="15" class="eye-guide left"/>
                        <circle cx="240" cy="190" r="15" class="eye-guide right"/>
                        
                        <!-- Mensaje de estado -->
                        <text x="200" y="450" text-anchor="middle" class="status-text">
                            {{ getStatusMessage() }}
                        </text>
                    </svg>

                    <!-- Loading Overlay -->
                    <div class="loading-overlay" *ngIf="!visionService.isReady()">
                        <div class="spinner"></div>
                        <p>Cargando modelo biométrico...</p>
                        <div class="progress-bar">
                            <div class="progress-fill" [style.width.%]="visionService.loadingProgress()"></div>
                        </div>
                    </div>

                    <!-- Error Overlay -->
                    <div class="error-overlay" *ngIf="visionService.error()">
                        <div class="error-icon">⚠️</div>
                        <p>{{ visionService.error() }}</p>
                        <button (click)="retryInitialization()" class="btn-retry">Reintentar</button>
                    </div>
                </div>

                <!-- Side Panel - Quality Indicators -->
                <aside class="quality-panel">
                    <h3>Calidad de Captura</h3>
                    
                    <div class="quality-indicators">
                        @for (indicator of qualityIndicators(); track indicator.name) {
                            <div class="quality-item" [class]="'status-' + indicator.status">
                                <span class="indicator-icon">{{ indicator.icon }}</span>
                                <div class="indicator-info">
                                    <span class="indicator-name">{{ indicator.name }}</span>
                                    <div class="indicator-bar">
                                        <div class="indicator-fill" 
                                             [style.width.%]="indicator.value"
                                             [class]="'fill-' + indicator.status">
                                        </div>
                                    </div>
                                    <span class="indicator-value">{{ indicator.value }}%</span>
                                </div>
                            </div>
                        }
                    </div>

                    <!-- Issues List -->
                    <div class="issues-list" *ngIf="qualityIssues().length > 0">
                        <h4>Problemas Detectados:</h4>
                        <ul>
                            @for (issue of qualityIssues(); track issue) {
                                <li class="issue-item">⚠️ {{ formatIssue(issue) }}</li>
                            }
                        </ul>
                    </div>

                    <!-- Liveness Status -->
                    <div class="liveness-status">
                        <h4>Prueba de Vida:</h4>
                        <div class="liveness-checks">
                            <div class="check-item" [class.completed]="blinkDetected()">
                                <span class="check-icon">{{ blinkDetected() ? '✅' : '⏳' }}</span>
                                <span>Parpadeo detectado</span>
                            </div>
                            <div class="check-item" [class.completed]="movementDetected()">
                                <span class="check-icon">{{ movementDetected() ? '✅' : '⏳' }}</span>
                                <span>Movimiento de cabeza</span>
                            </div>
                        </div>
                    </div>
                </aside>
            </main>

            <!-- Footer Actions -->
            <footer class="capture-footer">
                <div class="score-display" *ngIf="compositeScore() > 0">
                    <span class="score-label">Puntuación:</span>
                    <span class="score-value" [class]="'score-' + getScoreClass()">
                        {{ compositeScore() | number:'1.0-0' }}
                    </span>
                </div>

                <div class="action-buttons">
                    <button 
                        class="btn-cancel" 
                        (click)="onCancel()"
                        [disabled]="isCapturing()">
                        Cancelar
                    </button>
                    
                    <button 
                        class="btn-capture" 
                        (click)="onCapture()"
                        [disabled]="!captureReady()"
                        [class.pulsing]="captureReady()">
                        <span class="btn-icon">📸</span>
                        <span class="btn-text">
                            {{ captureReady() ? 'Capturar' : 'Esperando...' }}
                        </span>
                    </button>
                </div>

                <!-- Admin Toggle -->
                <button class="btn-admin-toggle" (click)="toggleAdminPanel()" title="Configuración">
                    ⚙️
                </button>
            </footer>

            <!-- Admin Panel (Modal) -->
            <div class="admin-modal-overlay" *ngIf="showAdminPanel()" (click)="toggleAdminPanel()">
                <div class="admin-modal" (click)="$event.stopPropagation()">
                    <div class="modal-header">
                        <h2>Configuración de Umbrales</h2>
                        <button class="modal-close" (click)="toggleAdminPanel()">✕</button>
                    </div>
                    
                    <div class="modal-content">
                        <!-- Profile Selector -->
                        <div class="config-section">
                            <label>Perfil Predefinido:</label>
                            <select 
                                [value]="currentProfileId()" 
                                (change)="onProfileChange($event)">
                                <option value="strict">Estricto (Alto Riesgo)</option>
                                <option value="standard">Estándar (Default)</option>
                                <option value="flexible">Flexible (Gama Baja)</option>
                            </select>
                        </div>

                        <!-- Threshold Sliders -->
                        <div class="config-section">
                            <h3>Umbrales Personalizados</h3>
                            
                            @for (config of thresholdConfigs; track config.key) {
                                <div class="threshold-control">
                                    <label>
                                        <span>{{ config.label }}</span>
                                        <span class="threshold-value">{{ getThresholdValue(config.key) }}</span>
                                    </label>
                                    <input 
                                        type="range" 
                                        [min]="config.min" 
                                        [max]="config.max" 
                                        [step]="config.step"
                                        [value]="getThresholdValue(config.key)"
                                        (input)="onThresholdChange(config.key, $event)"
                                        class="threshold-slider"/>
                                    <div class="threshold-range">
                                        <span>{{ config.min }}</span>
                                        <span>{{ config.max }}</span>
                                    </div>
                                </div>
                            }
                        </div>

                        <!-- Actions -->
                        <div class="config-actions">
                            <button class="btn-reset" (click)="resetToDefaults()">
                                Restaurar Defaults
                            </button>
                            <button class="btn-export" (click)="exportConfig()">
                                Exportar JSON
                            </button>
                            <button class="btn-save" (click)="saveConfig()">
                                Guardar Cambios
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `,
    styles: [`
        .face-capture-container {
            max-width: 1200px;
            margin: 0 auto;
            padding: 20px;
            font-family: 'Segoe UI', system-ui, sans-serif;
        }

        .capture-header {
            text-align: center;
            margin-bottom: 30px;
        }

        .capture-header h1 {
            color: #1a1a2e;
            font-size: 28px;
            margin-bottom: 8px;
        }

        .subtitle {
            color: #666;
            font-size: 16px;
        }

        .capture-main {
            display: grid;
            grid-template-columns: 1fr 350px;
            gap: 30px;
            margin-bottom: 30px;
        }

        .video-wrapper {
            position: relative;
            aspect-ratio: 4/5;
            background: #000;
            border-radius: 16px;
            overflow: hidden;
            box-shadow: 0 8px 32px rgba(0,0,0,0.15);
        }

        .video-feed {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }

        .video-feed.hidden {
            visibility: hidden;
        }

        .face-guide-overlay {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            pointer-events: none;
        }

        .guide-oval {
            fill: none;
            stroke: rgba(255,255,255,0.4);
            stroke-width: 3;
            transition: stroke 0.3s ease;
        }

        .guide-oval.valid {
            stroke: #4ade80;
            stroke-width: 4;
        }

        .guide-oval.invalid {
            stroke: #f87171;
            stroke-width: 4;
        }

        .guide-line {
            stroke: rgba(255,255,255,0.2);
            stroke-width: 1;
        }

        .eye-guide {
            fill: rgba(255,255,255,0.3);
        }

        .status-text {
            fill: white;
            font-size: 16px;
            font-weight: 500;
        }

        .loading-overlay, .error-overlay {
            position: absolute;
            inset: 0;
            background: rgba(0,0,0,0.85);
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            color: white;
        }

        .spinner {
            width: 50px;
            height: 50px;
            border: 4px solid rgba(255,255,255,0.2);
            border-top-color: #4ade80;
            border-radius: 50%;
            animation: spin 1s linear infinite;
        }

        @keyframes spin {
            to { transform: rotate(360deg); }
        }

        .progress-bar {
            width: 200px;
            height: 6px;
            background: rgba(255,255,255,0.2);
            border-radius: 3px;
            margin-top: 20px;
            overflow: hidden;
        }

        .progress-fill {
            height: 100%;
            background: #4ade80;
            transition: width 0.3s ease;
        }

        .error-icon {
            font-size: 48px;
            margin-bottom: 16px;
        }

        .btn-retry {
            margin-top: 20px;
            padding: 12px 32px;
            background: #4ade80;
            border: none;
            border-radius: 8px;
            color: #000;
            font-weight: 600;
            cursor: pointer;
        }

        .quality-panel {
            background: #f8fafc;
            border-radius: 12px;
            padding: 24px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.08);
        }

        .quality-panel h3 {
            margin-bottom: 20px;
            color: #1a1a2e;
        }

        .quality-indicators {
            display: flex;
            flex-direction: column;
            gap: 16px;
            margin-bottom: 24px;
        }

        .quality-item {
            display: flex;
            align-items: center;
            gap: 12px;
        }

        .indicator-icon {
            font-size: 24px;
            width: 32px;
        }

        .indicator-info {
            flex: 1;
        }

        .indicator-name {
            font-size: 14px;
            color: #666;
            display: block;
            margin-bottom: 4px;
        }

        .indicator-bar {
            height: 8px;
            background: #e2e8f0;
            border-radius: 4px;
            overflow: hidden;
        }

        .indicator-fill {
            height: 100%;
            border-radius: 4px;
            transition: width 0.3s ease, background 0.3s ease;
        }

        .fill-good { background: #4ade80; }
        .fill-warning { background: #fbbf24; }
        .fill-error { background: #f87171; }

        .indicator-value {
            font-size: 12px;
            color: #999;
            float: right;
            margin-top: 4px;
        }

        .issues-list {
            background: #fef3c7;
            border: 1px solid #fbbf24;
            border-radius: 8px;
            padding: 16px;
            margin-bottom: 20px;
        }

        .issues-list h4 {
            color: #92400e;
            font-size: 14px;
            margin-bottom: 8px;
        }

        .issue-item {
            color: #92400e;
            font-size: 13px;
            margin: 4px 0;
        }

        .liveness-status {
            background: #dbeafe;
            border: 1px solid #93c5fd;
            border-radius: 8px;
            padding: 16px;
        }

        .liveness-status h4 {
            color: #1e40af;
            font-size: 14px;
            margin-bottom: 12px;
        }

        .liveness-checks {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }

        .check-item {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 14px;
            color: #666;
        }

        .check-item.completed {
            color: #16a34a;
            font-weight: 500;
        }

        .capture-footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 20px;
            background: #f8fafc;
            border-radius: 12px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.08);
        }

        .score-display {
            display: flex;
            align-items: center;
            gap: 12px;
        }

        .score-label {
            font-size: 16px;
            color: #666;
        }

        .score-value {
            font-size: 32px;
            font-weight: 700;
        }

        .score-high { color: #16a34a; }
        .score-medium { color: #f59e0b; }
        .score-low { color: #ef4444; }

        .action-buttons {
            display: flex;
            gap: 16px;
        }

        .btn-cancel, .btn-capture {
            padding: 14px 32px;
            border-radius: 8px;
            font-size: 16px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.2s ease;
        }

        .btn-cancel {
            background: #e2e8f0;
            border: none;
            color: #475569;
        }

        .btn-cancel:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }

        .btn-capture {
            background: #4ade80;
            border: none;
            color: #000;
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .btn-capture:disabled {
            background: #cbd5e1;
            cursor: not-allowed;
        }

        .btn-capture:not(:disabled):hover {
            background: #22c55e;
            transform: translateY(-2px);
        }

        .btn-capture.pulsing {
            animation: pulse 2s infinite;
        }

        @keyframes pulse {
            0%, 100% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0.7); }
            50% { box-shadow: 0 0 0 16px rgba(74, 222, 128, 0); }
        }

        .btn-admin-toggle {
            background: transparent;
            border: none;
            font-size: 24px;
            cursor: pointer;
            opacity: 0.6;
            transition: opacity 0.2s;
        }

        .btn-admin-toggle:hover {
            opacity: 1;
        }

        /* Admin Modal */
        .admin-modal-overlay {
            position: fixed;
            inset: 0;
            background: rgba(0,0,0,0.6);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 1000;
        }

        .admin-modal {
            background: white;
            border-radius: 16px;
            width: 90%;
            max-width: 500px;
            max-height: 80vh;
            overflow-y: auto;
        }

        .modal-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 20px 24px;
            border-bottom: 1px solid #e2e8f0;
        }

        .modal-header h2 {
            font-size: 20px;
            color: #1a1a2e;
        }

        .modal-close {
            background: none;
            border: none;
            font-size: 24px;
            cursor: pointer;
            color: #666;
        }

        .modal-content {
            padding: 24px;
        }

        .config-section {
            margin-bottom: 24px;
        }

        .config-section label {
            display: block;
            font-weight: 600;
            margin-bottom: 8px;
            color: #475569;
        }

        .config-section select {
            width: 100%;
            padding: 10px;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            font-size: 14px;
        }

        .threshold-control {
            margin-bottom: 20px;
        }

        .threshold-control label {
            display: flex;
            justify-content: space-between;
            font-size: 14px;
            color: #64748b;
            margin-bottom: 8px;
        }

        .threshold-value {
            font-weight: 600;
            color: #1a1a2e;
        }

        .threshold-slider {
            width: 100%;
            height: 6px;
            appearance: none;
            background: #e2e8f0;
            border-radius: 3px;
            outline: none;
        }

        .threshold-slider::-webkit-slider-thumb {
            appearance: none;
            width: 18px;
            height: 18px;
            background: #4ade80;
            border-radius: 50%;
            cursor: pointer;
        }

        .threshold-range {
            display: flex;
            justify-content: space-between;
            font-size: 12px;
            color: #94a3b8;
            margin-top: 4px;
        }

        .config-actions {
            display: flex;
            gap: 12px;
            padding-top: 20px;
            border-top: 1px solid #e2e8f0;
        }

        .config-actions button {
            flex: 1;
            padding: 10px;
            border: none;
            border-radius: 6px;
            font-weight: 600;
            cursor: pointer;
        }

        .btn-reset { background: #f1f5f9; color: #64748b; }
        .btn-export { background: #dbeafe; color: #1e40af; }
        .btn-save { background: #4ade80; color: #000; }

        @media (max-width: 768px) {
            .capture-main {
                grid-template-columns: 1fr;
            }
            
            .quality-panel {
                order: -1;
            }
        }
    `]
})
export class FaceCaptureComponent implements OnInit, OnDestroy {
    @ViewChild('videoElement') videoElement!: ElementRef<HTMLVideoElement>;
    
    // Signals
    private subscription = new Subscription();
    showAdminPanelSignal = signal<boolean>(false);
    currentProfileIdSignal = signal<string>('standard');
    isCapturingSignal = signal<boolean>(false);
    
    // Public signals from services
    constructor(public visionService: VisionService) {}
    
    // Computed signals
    captureReady = computed(() => this.visionService.captureReady());
    qualityIssues = computed(() => this.visionService.qualityIssues());
    compositeScore = computed(() => {
        const frame = this.visionService.currentFrame();
        return frame?.compositeScore || 0;
    });
    
    blinkDetected = computed(() => {
        const frame = this.visionService.currentFrame();
        return frame?.liveness.blinkDetected || false;
    });
    
    movementDetected = computed(() => {
        const frame = this.visionService.currentFrame();
        return frame?.liveness.headMovementDetected || false;
    });
    
    // Quality indicators computed
    qualityIndicators = computed<QualityIndicator[]>(() => {
        const frame = this.visionService.currentFrame();
        if (!frame) return [];
        
        return [
            {
                name: 'Nitidez',
                value: Math.round(frame.quality.metrics.sharpness),
                status: frame.quality.metrics.sharpness >= 60 ? 'good' : 
                       frame.quality.metrics.sharpness >= 40 ? 'warning' : 'error',
                icon: '📷'
            },
            {
                name: 'Iluminación',
                value: Math.round(frame.quality.metrics.illumination * 100),
                status: frame.quality.metrics.illumination >= 0.6 ? 'good' :
                       frame.quality.metrics.illumination >= 0.4 ? 'warning' : 'error',
                icon: '💡'
            },
            {
                name: 'Encuadre',
                value: Math.round(frame.quality.metrics.faceSize * 200),
                status: frame.quality.metrics.faceSize >= 0.15 ? 'good' : 'warning',
                icon: '🖼️'
            },
            {
                name: 'Anti-Spoof',
                value: Math.round(frame.antiSpoof.score * 100),
                status: frame.antiSpoof.score >= 0.7 ? 'good' :
                       frame.antiSpoof.score >= 0.5 ? 'warning' : 'error',
                icon: '🛡️'
            }
        ];
    });
    
    // Threshold configs for admin panel
    thresholdConfigs = [
        { key: 'antiSpoofThreshold', label: 'Umbral Anti-Spoof', min: 0.4, max: 0.95, step: 0.05 },
        { key: 'qualityScoreMin', label: 'Score Mínimo Calidad', min: 30, max: 90, step: 5 },
        { key: 'blurThreshold', label: 'Umbral Nitidez', min: 30, max: 100, step: 5 },
        { key: 'maxRollDegrees', label: 'Inclinación Máx (grados)', min: 5, max: 25, step: 1 }
    ];
    
    ngOnInit(): void {
        this.initializeComponent();
    }
    
    ngOnDestroy(): void {
        this.subscription.unsubscribe();
        this.visionService.dispose();
    }
    
    async initializeComponent(): Promise<void> {
        await this.visionService.initialize();
        
        if (this.videoElement?.nativeElement) {
            await this.visionService.setupVideo(this.videoElement.nativeElement);
            this.visionService.startProcessing();
        }
    }
    
    getStatusMessage(): string {
        if (!this.visionService.isReady()) return 'Inicializando...';
        if (!this.visionService.faceDetected()) return 'Acercando rostro al marco';
        if (this.qualityIssues().length > 0) return 'Ajustando posición...';
        if (!this.blinkDetected()) return 'Parpadee por favor';
        if (!this.movementDetected()) return 'Mueva ligeramente la cabeza';
        if (this.captureReady()) return '¡Perfecto! Puede capturar';
        return 'Procesando...';
    }
    
    getScoreClass(): string {
        const score = this.compositeScore();
        if (score >= 80) return 'high';
        if (score >= 60) return 'medium';
        return 'low';
    }
    
    formatIssue(issue: string): string {
        const map: Record<string, string> = {
            'DISTANCIA_INTER_OCULAR_BAJA': 'Acérquese a la cámara',
            'ROSTRO_MUY_PEQUENO': 'Acérquese para mejor captura',
            'INCLINACION_EXCESIVA': 'Enderece su cabeza',
            'IMAGEN_BORROSA': 'Mantenga el dispositivo estable',
            'ILUMINACION_INADECUADA': 'Mejore la iluminación de su rostro'
        };
        return map[issue] || issue;
    }
    
    async onCapture(): Promise<void> {
        if (!this.captureReady()) return;
        
        this.isCapturingSignal.set(true);
        
        try {
            const result = await this.visionService.captureFrame();
            
            if (result) {
                console.log('Captura exitosa:', result);
                // Emitir evento o navegar a siguiente paso
                alert('✅ Captura exitosa! Puntuación: ' + result.metadata?.compositeScore);
            }
        } catch (error) {
            console.error('Error en captura:', error);
            alert('❌ Error capturando imagen');
        } finally {
            this.isCapturingSignal.set(false);
        }
    }
    
    onCancel(): void {
        this.visionService.stopProcessing();
        // Navegar atrás o cancelar flujo
    }
    
    toggleAdminPanel(): void {
        this.showAdminPanelSignal.update(v => !v);
    }
    
    onProfileChange(event: Event): void {
        const select = event.target as HTMLSelectElement;
        const profileId = select.value;
        
        if (thresholdService.loadPreset(profileId)) {
            this.currentProfileIdSignal.set(profileId);
        }
    }
    
    getThresholdValue(key: string): number {
        return thresholdService.getThreshold(key as keyof BiometricThresholds);
    }
    
    onThresholdChange(key: string, event: Event): void {
        const input = event.target as HTMLInputElement;
        const value = parseFloat(input.value);
        
        thresholdService.updateThreshold(key as keyof BiometricThresholds, value, false);
    }
    
    resetToDefaults(): void {
        thresholdService.resetToDefaults();
        this.currentProfileIdSignal.set('standard');
    }
    
    exportConfig(): void {
        const json = thresholdService.exportConfig();
        console.log('Config exportada:', json);
        // En producción: descargar archivo o copiar al clipboard
    }
    
    saveConfig(): void {
        // Persistir cambios al backend
        alert('✅ Configuración guardada');
        this.toggleAdminPanel();
    }
    
    retryInitialization(): void {
        this.initializeComponent();
    }
}
