package com.bank.facedetect.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;
import lombok.Data;

/**
 * DTO for face capture response
 */
@Data
@Builder
public class FaceCaptureResponse {
    
    @JsonProperty("success")
    private Boolean success;
    
    @JsonProperty("verification_id")
    private String verificationId;
    
    @JsonProperty("status")
    private String status; // SUCCESS, FAILED, PENDING_REVIEW
    
    @JsonProperty("confidence_score")
    private Float confidenceScore;
    
    @JsonProperty("liveness_score")
    private Float livenessScore;
    
    @JsonProperty("quality_score")
    private Float qualityScore;
    
    @JsonProperty("anti_spoofing_result")
    private AntiSpoofingResult antiSpoofingResult;
    
    @JsonProperty("message")
    private String message;
    
    @JsonProperty("timestamp")
    private Long timestamp;
    
    @Data
    @Builder
    public static class AntiSpoofingResult {
        @JsonProperty("is_real_person")
        private Boolean isRealPerson;
        
        @JsonProperty("photo_attack_detected")
        private Boolean photoAttackDetected;
        
        @JsonProperty("screen_attack_detected")
        private Boolean screenAttackDetected;
        
        @JsonProperty("mask_attack_detected")
        private Boolean maskAttackDetected;
        
        @JsonProperty("confidence")
        private Float confidence;
    }
}
