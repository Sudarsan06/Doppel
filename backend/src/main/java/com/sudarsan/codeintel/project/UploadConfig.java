package com.sudarsan.codeintel.project;

import jakarta.servlet.MultipartConfigElement;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class UploadConfig {
    @Bean
    MultipartConfigElement multipartConfigElement() {
        return new MultipartConfigElement("", 20L * 1024 * 1024, 21L * 1024 * 1024, 0);
    }
}
