
package com.sudarsan.codeintel.auth.service;

import com.sudarsan.codeintel.auth.entity.EmailOtp;
import com.sudarsan.codeintel.auth.repository.EmailOtpRepository;
import com.sudarsan.codeintel.auth.dto.VerifyOtpRequest;
import com.sudarsan.codeintel.user.entity.User;
import com.sudarsan.codeintel.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class OtpService {
    private final UserRepository userRepository;
    private final EmailOtpRepository emailOtpRepository;
    private final EmailService emailService;
    private final PasswordEncoder passwordEncoder;

    private final SecureRandom secureRandom = new SecureRandom();

    @Transactional
    public void generateAndSendOtp(User user) {

        String otp = String.format("%06d", secureRandom.nextInt(1_000_000));

        emailOtpRepository.deleteByUser(user);

        EmailOtp emailOtp = EmailOtp.builder()
                .user(user)
                .otpHash(passwordEncoder.encode(otp))
                .expiresAt(LocalDateTime.now().plusMinutes(5))
                .lastSentAt(LocalDateTime.now())
                .attempts(0)
                .verified(false)
                .build();

        emailOtpRepository.save(emailOtp);

        emailService.sendOtp(user.getEmail(), otp);
    }

    @Transactional
    public boolean verifyOtp(VerifyOtpRequest request) {

        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() ->
                        new IllegalArgumentException("User not found"));

        if (Boolean.TRUE.equals(user.getEmailVerified())) {
            return true;
        }

        EmailOtp emailOtp = emailOtpRepository
                .findByUserAndVerifiedFalse(user)
                .orElseThrow(() ->
                        new IllegalArgumentException("No active OTP found"));

        if (emailOtp.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException(
                    "OTP has expired. Request a new OTP.");
        }

        if (emailOtp.getAttempts() >= 5) {
            throw new IllegalArgumentException(
                    "Maximum OTP attempts exceeded. Request a new OTP.");
        }

        if (!passwordEncoder.matches(
                request.getOtp(), emailOtp.getOtpHash())) {

            emailOtp.setAttempts(emailOtp.getAttempts() + 1);
            emailOtpRepository.save(emailOtp);

            return false;
        }

        emailOtp.setVerified(true);
        user.setEmailVerified(true);

        emailOtpRepository.save(emailOtp);

        return true;
    }

    private User getUserByEmail(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new IllegalArgumentException("User not found")
                );
    }

    @Transactional
    public void resendOtp(String email) {

        User user = getUserByEmail(email);

        if (Boolean.TRUE.equals(user.getEmailVerified())) {
            throw new IllegalArgumentException("Email is already verified");
        }

        // No OTP row is fine (e.g. an earlier email failed): just send one.
        emailOtpRepository.findByUserAndVerifiedFalse(user)
                .ifPresent(existingOtp -> {
                    if (LocalDateTime.now()
                            .isBefore(existingOtp.getLastSentAt().plusSeconds(60))) {
                        throw new IllegalArgumentException(
                                "Please wait 60 seconds before requesting another OTP.");
                    }
                });

        generateAndSendOtp(user);
    }
}
