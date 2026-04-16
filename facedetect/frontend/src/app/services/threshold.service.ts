/**
 * ThresholdService - Servicio de Gestión de Umbrales Dinámicos
 * 
 * Permite ajustar umbrales de seguridad en tiempo real sin redeploy.
 * Soporta perfiles predefinidos (Estricto/Estándar/Flexible) y configuración personalizada.
 * 
 * Integración con backend para sincronización de configuración vía API REST.
 */

export interface ThresholdProfile {
    id: string;
    name: string;
    description: string;
    thresholds: BiometricThresholds;
    createdAt?: Date;
    updatedAt?: Date;
}

export interface BiometricThresholds {
    // Liveness Detection
    earThreshold: number;
    earCloseThreshold: number;
    minBlinksRequired: number;
    blinkWindowMs: number;
    
    // Head Pose
    maxYawDegrees: number;
    maxPitchDegrees: number;
    maxRollDegrees: number;
    minHeadMovementDegrees: number;
    
    // Anti-Spoofing 3D
    antiSpoofThreshold: number;
    minDepthRange: number;
    microMotionMin: number;
    microMotionMax: number;
    microMotionStaticFrames: number;
    
    // Quality Control (ISO 29794-5)
    qualityScoreMin: number;
    blurThreshold: number;
    minInterOcularPx: number;
    lumaMin: number;
    lumaMax: number;
    
    // Operational
    sessionTimeoutMs: number;
    maxRetries: number;
    captureTimeoutMs: number;
}

export class ThresholdService {
    private static instance: ThresholdService;
    
    // Perfil activo actual
    private activeProfile: ThresholdProfile | null = null;
    
    // Cache de perfiles disponibles
    private profilesCache: Map<string, ThresholdProfile> = new Map();
    
    // Callbacks para cambios en umbrales
    private onChangeCallbacks: ((thresholds: BiometricThresholds) => void)[] = [];
    
    // Configuración base por defecto
    private readonly DEFAULT_THRESHOLDS: BiometricThresholds = {
        // Liveness Detection
        earThreshold: 0.23,
        earCloseThreshold: 0.18,
        minBlinksRequired: 1,
        blinkWindowMs: 400,
        
        // Head Pose
        maxYawDegrees: 25,
        maxPitchDegrees: 20,
        maxRollDegrees: 12,
        minHeadMovementDegrees: 5,
        
        // Anti-Spoofing 3D
        antiSpoofThreshold: 0.70,
        minDepthRange: 0.12,
        microMotionMin: 0.0008,
        microMotionMax: 0.025,
        microMotionStaticFrames: 15,
        
        // Quality Control (ISO 29794-5)
        qualityScoreMin: 65,
        blurThreshold: 60,
        minInterOcularPx: 90,
        lumaMin: 70,
        lumaMax: 220,
        
        // Operational
        sessionTimeoutMs: 120000,
        maxRetries: 3,
        captureTimeoutMs: 30000
    };
    
    // Perfiles predefinidos
    private readonly PRESET_PROFILES: ThresholdProfile[] = [
        {
            id: 'strict',
            name: 'Estricto',
            description: 'Máxima seguridad para transacciones de alto riesgo',
            thresholds: {
                ...this.DEFAULT_THRESHOLDS,
                antiSpoofThreshold: 0.85,
                qualityScoreMin: 80,
                blurThreshold: 80,
                minInterOcularPx: 100,
                maxRollDegrees: 8,
                maxYawDegrees: 15,
                maxPitchDegrees: 12,
                minBlinksRequired: 2
            }
        },
        {
            id: 'standard',
            name: 'Estándar',
            description: 'Configuración balanceada para uso general',
            thresholds: this.DEFAULT_THRESHOLDS
        },
        {
            id: 'flexible',
            name: 'Flexible',
            description: 'Para dispositivos gama baja o condiciones adversas',
            thresholds: {
                ...this.DEFAULT_THRESHOLDS,
                antiSpoofThreshold: 0.60,
                qualityScoreMin: 50,
                blurThreshold: 45,
                minInterOcularPx: 75,
                maxRollDegrees: 18,
                maxYawDegrees: 35,
                maxPitchDegrees: 28,
                minBlinksRequired: 1
            }
        }
    ];
    
    private constructor() {
        // Inicializar con perfil estándar por defecto
        this.loadPreset('standard');
        this.initializePresets();
    }
    
    /**
     * Obtiene instancia singleton del servicio
     */
    public static getInstance(): ThresholdService {
        if (!ThresholdService.instance) {
            ThresholdService.instance = new ThresholdService();
        }
        return ThresholdService.instance;
    }
    
    /**
     * Inicializa los perfiles predefinidos en cache
     */
    private initializePresets(): void {
        this.PRESET_PROFILES.forEach(profile => {
            this.profilesCache.set(profile.id, profile);
        });
    }
    
    /**
     * Carga un perfil predefinido
     */
    public loadPreset(profileId: string): boolean {
        const preset = this.PRESET_PROFILES.find(p => p.id === profileId);
        
        if (!preset) {
            console.warn(`[ThresholdService] Perfil "${profileId}" no encontrado`);
            return false;
        }
        
        this.activeProfile = { ...preset };
        this.notifyChange();
        
        console.log(`[ThresholdService] Perfil cargado: ${preset.name}`);
        return true;
    }
    
    /**
     * Obtiene el perfil activo
     */
    public getActiveProfile(): ThresholdProfile | null {
        return this.activeProfile;
    }
    
    /**
     * Obtiene los umbrales actuales
     */
    public getCurrentThresholds(): BiometricThresholds {
        return this.activeProfile?.thresholds || this.DEFAULT_THRESHOLDS;
    }
    
    /**
     * Obtiene un umbral específico por nombre
     */
    public getThreshold<K extends keyof BiometricThresholds>(key: K): BiometricThresholds[K] {
        const thresholds = this.getCurrentThresholds();
        return thresholds[key];
    }
    
    /**
     * Actualiza un umbral individual en tiempo real
     */
    public updateThreshold<K extends keyof BiometricThresholds>(
        key: K, 
        value: BiometricThresholds[K],
        persist: boolean = false
    ): boolean {
        if (!this.activeProfile) {
            console.error('[ThresholdService] No hay perfil activo');
            return false;
        }
        
        // Validar rango del valor
        if (!this.validateThresholdRange(key, value)) {
            console.warn(`[ThresholdService] Valor fuera de rango para ${key}: ${value}`);
            return false;
        }
        
        this.activeProfile.thresholds[key] = value;
        this.activeProfile.updatedAt = new Date();
        
        if (persist) {
            this.persistToBackend(key, value);
        }
        
        this.notifyChange();
        console.log(`[ThresholdService] Umbral actualizado: ${key} = ${value}`);
        return true;
    }
    
    /**
     * Actualiza múltiples umbrales simultáneamente
     */
    public updateThresholds(
        updates: Partial<BiometricThresholds>,
        persist: boolean = false
    ): boolean {
        if (!this.activeProfile) {
            return false;
        }
        
        let hasChanges = false;
        
        for (const [key, value] of Object.entries(updates)) {
            const typedKey = key as keyof BiometricThresholds;
            
            if (this.validateThresholdRange(typedKey, value as any)) {
                this.activeProfile.thresholds[typedKey] = value as any;
                hasChanges = true;
            }
        }
        
        if (hasChanges) {
            this.activeProfile.updatedAt = new Date();
            
            if (persist) {
                this.persistFullConfigToBackend();
            }
            
            this.notifyChange();
        }
        
        return hasChanges;
    }
    
    /**
     * Valida que un valor esté dentro del rango aceptable para cada umbral
     */
    private validateThresholdRange<K extends keyof BiometricThresholds>(
        key: K,
        value: BiometricThresholds[K]
    ): boolean {
        const ranges: Record<keyof BiometricThresholds, { min: number; max: number }> = {
            // Probabilidades y ratios (0-1)
            earThreshold: { min: 0.15, max: 0.35 },
            earCloseThreshold: { min: 0.10, max: 0.25 },
            antiSpoofThreshold: { min: 0.40, max: 0.95 },
            minDepthRange: { min: 0.05, max: 0.25 },
            microMotionMin: { min: 0.0001, max: 0.005 },
            microMotionMax: { min: 0.01, max: 0.1 },
            
            // Grados angulares
            maxYawDegrees: { min: 10, max: 45 },
            maxPitchDegrees: { min: 10, max: 35 },
            maxRollDegrees: { min: 5, max: 25 },
            minHeadMovementDegrees: { min: 2, max: 15 },
            
            // Píxeles y scores
            qualityScoreMin: { min: 30, max: 90 },
            blurThreshold: { min: 30, max: 100 },
            minInterOcularPx: { min: 60, max: 120 },
            lumaMin: { min: 30, max: 100 },
            lumaMax: { min: 180, max: 255 },
            
            // Tiempos (ms)
            blinkWindowMs: { min: 200, max: 800 },
            sessionTimeoutMs: { min: 30000, max: 300000 },
            captureTimeoutMs: { min: 10000, max: 60000 },
            
            // Contadores
            minBlinksRequired: { min: 1, max: 5 },
            microMotionStaticFrames: { min: 5, max: 30 },
            maxRetries: { min: 1, max: 10 }
        };
        
        const range = ranges[key];
        if (!range) return true; // Sin validación si no está definido
        
        const numValue = value as number;
        return numValue >= range.min && numValue <= range.max;
    }
    
    /**
     * Registra callback para cambios en umbrales
     */
    public onChange(callback: (thresholds: BiometricThresholds) => void): () => void {
        this.onChangeCallbacks.push(callback);
        
        // Retornar función para remover el listener
        return () => {
            const index = this.onChangeCallbacks.indexOf(callback);
            if (index > -1) {
                this.onChangeCallbacks.splice(index, 1);
            }
        };
    }
    
    /**
     * Notifica a todos los listeners sobre cambios
     */
    private notifyChange(): void {
        const thresholds = this.getCurrentThresholds();
        this.onChangeCallbacks.forEach(callback => callback(thresholds));
    }
    
    /**
     * Persiste un cambio individual al backend
     */
    private async persistToBackend<K extends keyof BiometricThresholds>(
        key: K,
        value: BiometricThresholds[K]
    ): Promise<void> {
        try {
            // En producción: llamada real a API REST del backend
            // await fetch('/api/thresholds', { method: 'PATCH', body: JSON.stringify({ key, value }) });
            
            console.log(`[ThresholdService] Pendiente de persistir: ${key} = ${value}`);
        } catch (error) {
            console.error('[ThresholdService] Error persistiendo umbral:', error);
        }
    }
    
    /**
     * Persiste configuración completa al backend
     */
    private async persistFullConfigToBackend(): Promise<void> {
        if (!this.activeProfile) return;
        
        try {
            // En producción: llamada real a API REST
            // await fetch('/api/thresholds/profile', { 
            //     method: 'PUT', 
            //     body: JSON.stringify(this.activeProfile) 
            // });
            
            console.log('[ThresholdService] Pendiente de persistir perfil completo');
        } catch (error) {
            console.error('[ThresholdService] Error persistiendo perfil:', error);
        }
    }
    
    /**
     * Carga configuración desde el backend
     */
    public async loadFromBackend(profileId?: string): Promise<boolean> {
        try {
            // Simulación de carga desde backend
            // En producción: fetch(`/api/thresholds/${profileId || 'active'}`)
            
            console.log('[ThresholdService] Cargando configuración desde backend...');
            
            // Simular delay de red
            await new Promise(resolve => setTimeout(resolve, 100));
            
            // Por ahora usar preset local
            if (profileId) {
                return this.loadPreset(profileId);
            }
            
            return true;
        } catch (error) {
            console.error('[ThresholdService] Error cargando desde backend:', error);
            return false;
        }
    }
    
    /**
     * Exporta configuración actual como JSON
     */
    public exportConfig(): string {
        if (!this.activeProfile) {
            throw new Error('No hay perfil activo para exportar');
        }
        
        return JSON.stringify({
            profile: this.activeProfile,
            exportedAt: new Date().toISOString()
        }, null, 2);
    }
    
    /**
     * Importa configuración desde JSON
     */
    public importConfig(jsonString: string): boolean {
        try {
            const data = JSON.parse(jsonString);
            
            if (!data.profile || !data.profile.thresholds) {
                throw new Error('Formato de configuración inválido');
            }
            
            // Validar umbrales antes de aplicar
            for (const [key, value] of Object.entries(data.profile.thresholds)) {
                const typedKey = key as keyof BiometricThresholds;
                if (!this.validateThresholdRange(typedKey, value as any)) {
                    throw new Error(`Umbral inválido: ${key} = ${value}`);
                }
            }
            
            this.activeProfile = {
                ...data.profile,
                createdAt: data.profile.createdAt ? new Date(data.profile.createdAt) : undefined,
                updatedAt: data.profile.updatedAt ? new Date(data.profile.updatedAt) : undefined
            };
            
            this.notifyChange();
            console.log('[ThresholdService] Configuración importada exitosamente');
            return true;
            
        } catch (error) {
            console.error('[ThresholdService] Error importando configuración:', error);
            return false;
        }
    }
    
    /**
     * Resetea a valores de fábrica
     */
    public resetToDefaults(): void {
        this.activeProfile = {
            id: 'standard',
            name: 'Estándar',
            description: 'Configuración por defecto',
            thresholds: { ...this.DEFAULT_THRESHOLDS }
        };
        
        this.notifyChange();
        console.log('[ThresholdService] Reset a valores por defecto completado');
    }
    
    /**
     * Obtiene métricas de telemetría para análisis de conversión
     */
    public getTelemetryData(): {
        profileId: string;
        thresholds: BiometricThresholds;
        appliedAt: Date;
    } | null {
        if (!this.activeProfile) return null;
        
        return {
            profileId: this.activeProfile.id,
            thresholds: this.getCurrentThresholds(),
            appliedAt: this.activeProfile.updatedAt || new Date()
        };
    }
}

// Exportar instancia singleton para conveniencia
export const thresholdService = ThresholdService.getInstance();
