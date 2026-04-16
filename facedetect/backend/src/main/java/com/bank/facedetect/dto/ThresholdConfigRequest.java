package com.bank.facedetect.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;
import lombok.Data;

/**
 * DTO for threshold configuration updates
 */
@Data
@Builder
public class ThresholdConfigRequest {
    
    @JsonProperty("profile_name")
    private String profileName;
    
    @JsonProperty("ear_threshold")
    private Float earThreshold;
    
    @JsonProperty("brightness_min")
    private Integer brightnessMin;
    
    @JsonProperty("brightness_max")
    private Integer brightnessMax;
    
    @JsonProperty("blur_threshold")
    private Integer blurThreshold;
    
    @JsonProperty("depth_threshold")
    private Float depthThreshold;
    
    @JsonProperty("texture_threshold")
    private Float textureThreshold;
    
    @JsonProperty("face_size_min")
    private Float faceSizeMin;
    
    @JsonProperty("head_movement_threshold")
    private Float headMovementThreshold;
}
