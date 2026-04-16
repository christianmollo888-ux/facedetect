package com.bank.facedetect.service;

import com.bank.facedetect.dto.FaceCaptureRequest;
import com.bank.facedetect.dto.FaceCaptureResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.UUID;

/**
 * Service for managing security thresholds dynamically
 * Enables real-time adjustment without code deployment
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ThresholdManagementService {
    
    // In-memory storage for threshold configurations
    // In production, use database or configuration service
    private Map<String, Map<String, Object>> thresholdProfiles = Map.of(
            "strict", createStrictProfile(),
            "standard", createStandardProfile(),
            "flexible", createFlexibleProfile()
    );
    
    private Map<String, Object> currentConfig = createStandardProfile();
    
    /**
     * Update threshold configuration
     */
    public Map<String, Object> updateThresholds(
            com.bank.facedetect.dto.ThresholdConfigRequest request) {
        
        log.info("Updating thresholds for profile: {}", request.getProfileName());
        
        if (request.getProfileName() != null) {
            // Apply preset profile
            currentConfig = getProfile(request.getProfileName());
        } else {
            // Apply custom thresholds
            if (request.getEarThreshold() != null) {
                currentConfig.put("earThreshold", request.getEarThreshold());
            }
            if (request.getBrightnessMin() != null) {
                currentConfig.put("brightnessMin", request.getBrightnessMin());
            }
            if (request.getBrightnessMax() != null) {
                currentConfig.put("brightnessMax", request.getBrightnessMax());
            }
            if (request.getBlurThreshold() != null) {
                currentConfig.put("blurThreshold", request.getBlurThreshold());
            }
            if (request.getDepthThreshold() != null) {
                currentConfig.put("depthThreshold", request.getDepthThreshold());
            }
            if (request.getTextureThreshold() != null) {
                currentConfig.put("textureThreshold", request.getTextureThreshold());
            }
        }
        
        log.info("Thresholds updated successfully");
        return currentConfig;
    }
    
    /**
     * Get current threshold configuration
     */
    public Map<String, Object> getCurrentThresholds(String profile) {
        if (profile != null && !profile.equals("current")) {
            return getProfile(profile);
        }
        return currentConfig;
    }
    
    /**
     * Get threshold value by key
     */
    public Object getThreshold(String key) {
        return currentConfig.get(key);
    }
    
    /**
     * Get numeric threshold value
     */
    public Double getThresholdAsDouble(String key) {
        Object value = currentConfig.get(key);
        if (value instanceof Number) {
            return ((Number) value).doubleValue();
        }
        return null;
    }
    
    /**
     * Log telemetry for conversion tracking
     */
    public void logTelemetry(Map<String, Object> eventData) {
        log.info("Facedetect Telemetry: {}", eventData);
        // In production, send to analytics service
    }
    
    private Map<String, Object> getProfile(String profileName) {
        return thresholdProfiles.getOrDefault(profileName, createStandardProfile());
    }
    
    private Map<String, Object> createStrictProfile() {
        return Map.of(
                "profileName", "strict",
                "earThreshold", 0.20,
                "brightnessMin", 100,
                "brightnessMax", 180,
                "blurThreshold", 150,
                "depthThreshold", 0.8,
                "textureThreshold", 0.7,
                "faceSizeMin", 0.35,
                "headMovementThreshold", 20.0
        );
    }
    
    private Map<String, Object> createStandardProfile() {
        return Map.of(
                "profileName", "standard",
                "earThreshold", 0.25,
                "brightnessMin", 80,
                "brightnessMax", 200,
                "blurThreshold", 100,
                "depthThreshold", 0.7,
                "textureThreshold", 0.6,
                "faceSizeMin", 0.3,
                "headMovementThreshold", 15.0
        );
    }
    
    private Map<String, Object> createFlexibleProfile() {
        return Map.of(
                "profileName", "flexible",
                "earThreshold", 0.30,
                "brightnessMin", 60,
                "brightnessMax", 220,
                "blurThreshold", 80,
                "depthThreshold", 0.6,
                "textureThreshold", 0.5,
                "faceSizeMin", 0.25,
                "headMovementThreshold", 10.0
        );
    }
}
