package com.bank.facedetect.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;
import lombok.Data;

/**
 * DTO for face capture requests from the frontend
 */
@Data
@Builder
public class FaceCaptureRequest {
    
    @JsonProperty("image_data")
    private String imageData; // Base64 encoded image
    
    @JsonProperty("session_id")
    private String sessionId;
    
    @JsonProperty("user_id")
    private String userId;
    
    @JsonProperty("quality_scores")
    private QualityScores qualityScores;
    
    @JsonProperty("liveness_checks")
    private LivenessChecks livenessChecks;
    
    @JsonProperty("device_info")
    private DeviceInfo deviceInfo;
    
    @JsonProperty("timestamp")
    private Long timestamp;
    
    @Data
    @Builder
    public static class QualityScores {
        private Float brightness;
        private Float sharpness;
        private Boolean faceDetected;
        private Float liveness;
    }
    
    @Data
    @Builder
    public static class LivenessChecks {
        @JsonProperty("blink_detected")
        private Boolean blinkDetected;
        
        @JsonProperty("head_movement")
        private Boolean headMovement;
        
        @JsonProperty("micro_movement")
        private Boolean microMovement;
        
        @JsonProperty("face_detection")
        private Boolean faceDetection;
    }
    
    @Data
    @Builder
    public static class DeviceInfo {
        @JsonProperty("user_agent")
        private String userAgent;
        
        @JsonProperty("screen_resolution")
        private String screenResolution;
        
        @JsonProperty("platform")
        private String platform;
    }
}
