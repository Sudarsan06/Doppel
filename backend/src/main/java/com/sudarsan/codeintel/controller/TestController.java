
package com.sudarsan.codeintel.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/test")
public class TestController {

    @GetMapping("/hello")
    public String hello() {
        return "JWT Authentication Successful!";
    }

    @GetMapping("/admin")
    public String adminAccess() {
        return "Welcome ADMIN! You have administrative access.";
    }

    @GetMapping("/developer")
    public String developerAccess() {
        return "Welcome DEVELOPER! You have developer access.";
    }
}
