package com.sudarsan.codeintel.project;

import java.time.LocalDateTime;
import java.util.UUID;

public record ProjectResponse(UUID id, String name, String description, String language,
        String framework, String repositoryUrl, LocalDateTime createdAt, LocalDateTime updatedAt,
        String sourceName, Integer javaFiles, Integer packageCount) {

    static ProjectResponse of(Project p) {
        return new ProjectResponse(p.getId(), p.getName(), p.getDescription(), p.getLanguage(),
                p.getFramework(), p.getRepositoryUrl(), p.getCreatedAt(), p.getUpdatedAt(),
                p.getSourceName(), p.getJavaFiles(), p.getPackageCount());
    }
}
