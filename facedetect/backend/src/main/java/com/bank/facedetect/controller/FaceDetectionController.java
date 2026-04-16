package com.bank.facedetect.controller;

import com.bank.facedetect.dto.FaceCaptureRequest;
import com.bank.facedetect.dto.FaceCaptureResponse;
import com.bank.facedetect.dto.ThresholdConfigRequest;
import com.bank.facedetect.service.FaceDetectionService;
import com.bank.facedetect.service.ThresholdManagementService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

/**
 * REST Controller for Face Detection operations
 */
@RestController
@RequestMapping("/api/v1/facedetect")
@RequiredArgsConstructor
@Slf4j
public class FaceDetectionController {
    
    private final FaceDetectionService faceDetectionService;
    private final ThresholdManagementService thresholdManagementService;
    
    /**
     * Process face capture and perform liveness detection
     */
    @PostMapping("/capture")
    public ResponseEntity<FaceCaptureResponse> processFaceCapture(
            @RequestBody FaceCaptureRequest request) {
        
        log.info("Processing face capture for session: {}", request.getSessionId());
        
        try {
            FaceCaptureResponse response = faceDetectionService.processCapture(request);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            log.error("Error processing face capture", e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    /**
     * Process face capture with image upload
     */
    @PostMapping("/capture/upload")
    public ResponseEntity<FaceCaptureResponse> processFaceCaptureUpload(
            @RequestParam("image") MultipartFile image,
            @RequestParam("sessionId") String sessionId,
            @RequestParam(value = "userId", required = false) String userId) {
        
        log.info("Processing face capture upload for session: {}", sessionId);
        
        try {
            FaceCaptureRequest request = FaceCaptureRequest.builder()
                    .sessionId(sessionId)
                    .userId(userId)
                    .timestamp(System.currentTimeMillis())
                    .build();
            
            FaceCaptureResponse response = faceDetectionService.processCaptureWithImage(
                    request, image.getBytes());
            
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            log.error("Error processing face capture upload", e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    /**
     * Verify liveness score from frontend checks
     */
    @PostMapping("/verify-liveness")
    public ResponseEntity<FaceCaptureResponse> verifyLiveness(
            @RequestBody FaceCaptureRequest request) {
        
        log.info("Verifying liveness for session: {}", request.getSessionId());
        
        try {
            FaceCaptureResponse response = faceDetectionService.verifyLiveness(request);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            log.error("Error verifying liveness", e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    /**
     * Update threshold configuration (Admin only)
     */
    @PutMapping("/thresholds")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> updateThresholds(
            @RequestBody ThresholdConfigRequest request) {
        
        log.info("Updating threshold configuration: {}", request.getProfileName());
        
        try {
            Map<String, Object> updatedConfig = thresholdManagementService.updateThresholds(request);
            return ResponseEntity.ok(updatedConfig);
        } catch (Exception e) {
            log.error("Error updating thresholds", e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    /**
     * Get current threshold configuration (Admin only)
     */
    @GetMapping("/thresholds")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> getCurrentThresholds(
            @RequestParam(value = "profile", defaultValue = "standard") String profile) {
        
        log.info("Getting current threshold configuration for profile: {}", profile);
        
        try {
            Map<String, Object> config = thresholdManagementService.getCurrentThresholds(profile);
            return ResponseEntity.ok(config);
        } catch (Exception e) {
            log.error("Error getting thresholds", e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    /**
     * Get verification status by ID
     */
    @GetMapping("/verification/{verificationId}")
    public ResponseEntity<FaceCaptureResponse> getVerificationStatus(
            @PathVariable String verificationId) {
        
        log.info("Getting verification status for: {}", verificationId);
        
        try {
            FaceCaptureResponse response = faceDetectionService.getVerificationById(verificationId);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            log.error("Error getting verification status", e);
            return ResponseEntity.notFound().build();
        }
    }
    
    /**
     * Health check endpoint
     */
    @GetMapping("/health")
    public ResponseEntity<Map<String, String>> healthCheck() {
        return ResponseEntity.ok(Map.of(
                "status", "UP",
                "service", "facedetect",
                "timestamp", String.valueOf(System.currentTimeMillis())
        ));
    }
}
