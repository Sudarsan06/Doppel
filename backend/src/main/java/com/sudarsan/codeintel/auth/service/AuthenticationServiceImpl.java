
package com.sudarsan.codeintel.auth.service;

import com.sudarsan.codeintel.auth.dto.LoginRequest;
import com.sudarsan.codeintel.auth.dto.LoginResponse;
import com.sudarsan.codeintel.auth.dto.RegisterRequest;
import com.sudarsan.codeintel.common.exception.EmailAlreadyExistsException;
import com.sudarsan.codeintel.security.jwt.JwtService;
import com.sudarsan.codeintel.user.entity.Role;
import com.sudarsan.codeintel.user.entity.User;
import com.sudarsan.codeintel.user.repository.UserRepository;



import lombok.RequiredArgsConstructor;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.crypto.password.PasswordEncoder;

@Service
@RequiredArgsConstructor
public class AuthenticationServiceImpl implements AuthenticationService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final OtpService otpService;

    @Override
    @Transactional
    public void register(RegisterRequest request) {

        if (userRepository.existsByEmail(request.getEmail())) {
            throw new EmailAlreadyExistsException("Email already exists");
        }

        User user = User.builder()
                .firstName(request.getFirstName())
                .lastName(request.getLastName())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .role(Role.DEVELOPER)
                .enabled(true)
                .emailVerified(false)
                .build();

        User savedUser = userRepository.save(user);

        otpService.generateAndSendOtp(savedUser);
    }

    @Override
    public LoginResponse login(LoginRequest request) {

        if (!userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Email not registered yet");
        }

        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(
                        request.getEmail(),
                        request.getPassword()
                )
        );

        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        if (!Boolean.TRUE.equals(user.getEmailVerified())) {
            throw new IllegalArgumentException(
                    "Please verify your email before logging in"
            );
        }

        String token = jwtService.generateToken(authentication.getName());

        String role = authentication.getAuthorities()
                .stream()
                .map(GrantedAuthority::getAuthority)
                // Spring Security 7 also adds FACTOR_PASSWORD here
                .filter(authority -> authority.startsWith("ROLE_"))
                .findFirst()
                .map(authority -> authority.replaceFirst("^ROLE_", ""))
                .orElse("UNKNOWN");

        return LoginResponse.builder()
                .token(token)
                .tokenType("Bearer")
                .email(authentication.getName())
                .role(role)
                .build();
    }
}