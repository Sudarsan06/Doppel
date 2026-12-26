package com.sudarsan.codeintel.common.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;

import java.util.Map;

@Data
@Builder
@AllArgsConstructor
public class ValidationErrorResponse {

    private boolean success;

    private String message;

    private Map<String, String> errors;
}