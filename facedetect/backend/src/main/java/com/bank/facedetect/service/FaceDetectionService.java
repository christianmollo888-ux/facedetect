package com.bank.facedetect.service;

import com.bank.facedetect.dto.FaceCaptureRequest;
import com.bank.facedetect.dto.FaceCaptureResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Base64;
import java.util.Map;
import java.util.UUID;

/**
 * Service for face detection, liveness verification, and anti-spoofing
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class FaceDetectionService {
    
    private final ThresholdManagementService thresholdManagementService;
    
    // In production, inject actual biometric service
    // private final BiometricEngineService biometricEngine;
    // private final IdentityService identityService;
    
    /**
     * Process face capture with full validation
     */
    public FaceCaptureResponse processCapture(FaceCaptureRequest request) {
        log.info("Processing face capture for session: {}", request.getSessionId());
        
        String verificationId = UUID.randomUUID().toString();
        
        try {
            // Validate quality scores from frontend
            float qualityScore = calculateQualityScore(request.getQualityScores());
            
            // Validate liveness checks from frontend
            float livenessScore = calculateLivenessScore(request.getLivenessChecks());
            
            // Perform anti-spoofing analysis on image
            FaceCaptureResponse.AntiSpoofingResult antiSpoofingResult = 
                    performAntiSpoofingAnalysis(request.getImageData());
            
            // Calculate overall confidence
            float confidenceScore = (qualityScore + livenessScore + 
                    antiSpoofingResult.getConfidence()) / 3.0f;
            
            // Determine status based on thresholds
            String status = determineStatus(confidenceScore, livenessScore, qualityScore);
            
            // Log telemetry
            thresholdManagementService.logTelemetry(Map.of(
                    "verificationId", verificationId,
                    "sessionId", request.getSessionId(),
                    "status", status,
                    "confidenceScore", confidenceScore,
                    "livenessScore", livenessScore,
                    "qualityScore", qualityScore,
                    "timestamp", System.currentTimeMillis()
            ));
            
            return FaceCaptureResponse.builder()
                    .success(status.equals("SUCCESS"))
                    .verificationId(verificationId)
                    .status(status)
                    .confidenceScore(confidenceScore)
                    .livenessScore(livenessScore)
                    .qualityScore(qualityScore)
                    .antiSpoofingResult(antiSpoofingResult)
                    .message(generateMessage(status))
                    .timestamp(System.currentTimeMillis())
                    .build();
                    
        } catch (Exception e) {
            log.error("Error processing face capture", e);
            return FaceCaptureResponse.builder()
                    .success(false)
                    .verificationId(verificationId)
                    .status("FAILED")
                    .message("Error processing capture: " + e.getMessage())
                    .timestamp(System.currentTimeMillis())
                    .build();
        }
    }
    
    /**
     * Process capture with raw image bytes
     */
    public FaceCaptureResponse processCaptureWithImage(
            FaceCaptureRequest request, byte[] imageBytes) {
        
        String base64Image = Base64.getEncoder().encodeToString(imageBytes);
        FaceCaptureRequest enrichedRequest = FaceCaptureRequest.builder()
                .sessionId(request.getSessionId())
                .userId(request.getUserId())
                .imageData(base64Image)
                .timestamp(request.getTimestamp())
                .build();
        
        return processCapture(enrichedRequest);
    }
    
    /**
     * Verify liveness based on frontend checks
     */
    public FaceCaptureResponse verifyLiveness(FaceCaptureRequest request) {
        log.info("Verifying liveness for session: {}", request.getSessionId());
        
        String verificationId = UUID.randomUUID().toString();
        
        try {
            float livenessScore = calculateLivenessScore(request.getLivenessChecks());
            
            boolean isLive = livenessScore >= 0.7;
            
            FaceCaptureResponse.AntiSpoofingResult antiSpoofingResult = 
                    FaceCaptureResponse.AntiSpoofingResult.builder()
                            .isRealPerson(isLive)
                            .photoAttackDetected(!isLive)
                            .screenAttackDetected(false)
                            .maskAttackDetected(false)
                            .confidence(livenessScore)
                            .build();
            
            String status = isLive ? "SUCCESS" : "FAILED";
            
            return FaceCaptureResponse.builder()
                    .success(isLive)
                    .verificationId(verificationId)
                    .status(status)
                    .livenessScore(livenessScore)
                    .antiSpoofingResult(antiSpoofingResult)
                    .message(isLive ? "Liveness verified successfully" : "Liveness check failed")
                    .timestamp(System.currentTimeMillis())
                    .build();
                    
        } catch (Exception e) {
            log.error("Error verifying liveness", e);
            return FaceCaptureResponse.builder()
                    .success(false)
                    .verificationId(verificationId)
                    .status("FAILED")
                    .message("Error verifying liveness: " + e.getMessage())
                    .timestamp(System.currentTimeMillis())
                    .build();
        }
    }
    
    /**
     * Get verification by ID
     */
    public FaceCaptureResponse getVerificationById(String verificationId) {
        // In production, retrieve from database
        log.info("Retrieving verification: {}", verificationId);
        
        return FaceCaptureResponse.builder()
                .success(true)
                .verificationId(verificationId)
                .status("SUCCESS")
                .confidenceScore(0.95f)
                .message("Verification retrieved successfully")
                .timestamp(System.currentTimeMillis())
                .build();
    }
    
    /**
     * Calculate overall quality score
     */
    private float calculateQualityScore(FaceCaptureRequest.QualityScores scores) {
        if (scores == null) {
            return 0.5f;
        }
        
        float brightness = scores.getBrightness() != null ? scores.getBrightness() : 0.5f;
        float sharpness = scores.getSharpness() != null ? scores.getSharpness() : 0.5f;
        float liveness = scores.getLiveness() != null ? scores.getLiveness() : 0.5f;
        
        // Normalize to 0-1 range
        brightness = Math.min(Math.max(brightness / 255.0f, 0), 1);
        sharpness = Math.min(Math.max(sharpness / 200.0f, 0), 1);
        
        return (brightness + sharpness + liveness) / 3.0f;
    }
    
    /**
     * Calculate liveness score from checks
     */
    private float calculateLivenessScore(FaceCaptureRequest.LivenessChecks checks) {
        if (checks == null) {
            return 0.0f;
        }
        
        int passedChecks = 0;
        int totalChecks = 0;
        
        if (checks.getBlinkDetected() != null) {
            totalChecks++;
            if (checks.getBlinkDetected()) passedChecks++;
        }
        
        if (checks.getHeadMovement() != null) {
            totalChecks++;
            if (checks.getHeadMovement()) passedChecks++;
        }
        
        if (checks.getMicroMovement() != null) {
            totalChecks++;
            if (checks.getMicroMovement()) passedChecks++;
        }
        
        if (checks.getFaceDetection() != null) {
            totalChecks++;
            if (checks.getFaceDetection()) passedChecks++;
        }
        
        return totalChecks > 0 ? (float) passedChecks / totalChecks : 0.0f;
    }
    
    /**
     * Perform anti-spoofing analysis on image
     */
    private FaceCaptureResponse.AntiSpoofingResult performAntiSpoofingAnalysis(String imageData) {
        // In production, integrate with OpenCV or biometric SDK
        // This is a placeholder implementation
        
        boolean isRealPerson = true;
        float confidence = 0.85f;
        
        // Analyze image for spoofing indicators
        // - Texture analysis for screen/photo detection
        // - Depth map analysis for 3D verification
        // - Reflection patterns
        
        return FaceCaptureResponse.AntiSpoofingResult.builder()
                .isRealPerson(isRealPerson)
                .photoAttackDetected(false)
                .screenAttackDetected(false)
                .maskAttackDetected(false)
                .confidence(confidence)
                .build();
    }
    
    /**
     * Determine verification status based on scores
     */
    private String determineStatus(float confidence, float liveness, float quality) {
        double confidenceThreshold = thresholdManagementService.getThresholdAsDouble("depthThreshold");
        confidenceThreshold = confidenceThreshold != null ? confidenceThreshold : 0.7;
        
        if (confidence >= confidenceThreshold && liveness >= 0.7 && quality >= 0.6) {
            return "SUCCESS";
        } else if (confidence >= 0.5 || liveness >= 0.5) {
            return "PENDING_REVIEW";
        } else {
            return "FAILED";
        }
    }
    
    /**
     * Generate user-friendly message
     */
    private String generateMessage(String status) {
        switch (status) {
            case "SUCCESS":
                return "Verificación completada exitosamente";
            case "PENDING_REVIEW":
                return "Captura requiere revisión manual";
            case "FAILED":
                return "No se pudo verificar la identidad. Por favor intente nuevamente";
            default:
                return "Estado desconocido";
        }
    }
}
