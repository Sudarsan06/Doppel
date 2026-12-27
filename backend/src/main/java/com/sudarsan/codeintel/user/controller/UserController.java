package com.sudarsan.codeintel.user.controller;

import com.sudarsan.codeintel.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class UserController {
    private final UserRepository users;

    @GetMapping("/api/users/me")
    public Map<String, String> me(Authentication auth) {
        var u = users.findByEmail(auth.getName()).orElseThrow();
        return Map.of("firstName", u.getFirstName(), "lastName", u.getLastName(),
                "email", u.getEmail(), "role", u.getRole().name());
    }
}
