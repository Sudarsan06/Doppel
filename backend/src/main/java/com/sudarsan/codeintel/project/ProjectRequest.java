package com.sudarsan.codeintel.project;

import jakarta.validation.constraints.*;

public record ProjectRequest(
        @NotBlank @Size(max = 100) String name,
        @Size(max = 500) String description,
        @NotBlank @Size(max = 40) String language,
        @Size(max = 60) String framework,
        @Size(max = 255) @Pattern(regexp = "^$|^https?://.+") String repositoryUrl) {
}
