
package com.sudarsan.codeintel.auth.service;

import com.sudarsan.codeintel.auth.entity.EmailOtp;
import com.sudarsan.codeintel.auth.repository.EmailOtpRepository;
import com.sudarsan.codeintel.auth.dto.VerifyOtpRequest;
import com.sudarsan.codeintel.common.exception.TooManyRequestsException;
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

    private static final int MAX_SENDS_PER_HOUR = 5;

    private final SecureRandom secureRandom = new SecureRandom();

    @Transactional
    public void generateAndSendOtp(User user) {

        countSend(user);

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

    private void countSend(User user) {
        LocalDateTime now = LocalDateTime.now();

        if (user.getOtpWindowStart() == null
                || user.getOtpWindowStart().plusHours(1).isBefore(now)) {
            user.setOtpWindowStart(now);
            user.setOtpSendCount(0);
        }

        if (user.getOtpSendCount() >= MAX_SENDS_PER_HOUR) {
            throw new TooManyRequestsException(
                    "Too many OTP requests. Try again in an hour.");
        }

        user.setOtpSendCount(user.getOtpSendCount() + 1);
    }

    @Transactional
    public boolean verifyOtp(VerifyOtpRequest request) {

        User user = userRepository.findByEmailForUpdate(request.getEmail())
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
            throw new TooManyRequestsException(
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
        return userRepository.findByEmailForUpdate(email)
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
                        throw new TooManyRequestsException(
                                "Please wait 60 seconds before requesting another OTP.");
                    }
                });

        generateAndSendOtp(user);
    }
}
