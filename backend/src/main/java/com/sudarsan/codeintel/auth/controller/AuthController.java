
package com.sudarsan.codeintel.auth.controller;

import com.sudarsan.codeintel.auth.dto.RegisterRequest;
import com.sudarsan.codeintel.auth.dto.LoginRequest;
import com.sudarsan.codeintel.auth.dto.LoginResponse;
import com.sudarsan.codeintel.auth.service.AuthenticationService;
import com.sudarsan.codeintel.common.dto.ApiResponse;
import com.sudarsan.codeintel.auth.dto.ResendOtpRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

import com.sudarsan.codeintel.auth.dto.VerifyOtpRequest;
import com.sudarsan.codeintel.auth.service.OtpService;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final OtpService otpService;
    private final AuthenticationService authenticationService;

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<Void>> register(
            @Valid @RequestBody RegisterRequest request) {

        authenticationService.register(request);

        ApiResponse<Void> response = ApiResponse.<Void>builder()
                .success(true)
                .message("Registration successful. Please verify your email using the OTP sent.")
                .data(null)
                .build();

        return ResponseEntity.ok(response);
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<LoginResponse>> login(
            @Valid @RequestBody LoginRequest request) {

        LoginResponse loginResponse = authenticationService.login(request);

        ApiResponse<LoginResponse> response = ApiResponse.<LoginResponse>builder()
                .success(true)
                .message("Login successful")
                .data(loginResponse)
                .build();

        return ResponseEntity.ok(response);
    }

    @PostMapping("/verify-otp")
    public ResponseEntity<ApiResponse<Void>> verifyOtp(
            @Valid @RequestBody VerifyOtpRequest request) {

        boolean verified = otpService.verifyOtp(request);

        ApiResponse<Void> response = ApiResponse.<Void>builder()
                .success(verified)
                .message(verified
                        ? "Email verified successfully"
                        : "Invalid OTP")
                .data(null)
                .build();

        // Returned, not thrown, so the failed-attempt count is still committed
        return ResponseEntity
                .status(verified ? HttpStatus.OK : HttpStatus.BAD_REQUEST)
                .body(response);
    }

    @PostMapping("/resend-otp")
    public ResponseEntity<ApiResponse<Void>> resendOtp(
            @Valid @RequestBody ResendOtpRequest request) {

        otpService.resendOtp(request.getEmail());

        ApiResponse<Void> response = ApiResponse.<Void>builder()
                .success(true)
                .message("A new OTP has been sent to your email")
                .data(null)
                .build();

        return ResponseEntity.ok(response);
    }

}
