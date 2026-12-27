package com.sudarsan.codeintel.project;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.util.*;

@RestController
@RequestMapping("/api/projects")
@RequiredArgsConstructor
public class ProjectController {
    private final ProjectService service;
    private final SourceService sources;

    @PostMapping(value = "/{id}/source", consumes = "multipart/form-data")
    public ProjectResponse upload(@PathVariable("id") UUID id,
            @RequestParam("file") MultipartFile file, Authentication auth) throws IOException {
        return sources.fromZip(id, auth.getName(), file.getOriginalFilename(), file.getBytes());
    }

    @PostMapping("/{id}/source/github")
    public ProjectResponse github(@PathVariable("id") UUID id,
            @RequestBody Map<String, String> body, Authentication auth) throws IOException {
        return sources.fromGithub(id, auth.getName(), body.get("url"));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectResponse create(@Valid @RequestBody ProjectRequest body, Authentication auth) {
        return service.create(body, auth.getName());
    }

    @GetMapping
    public List<ProjectResponse> list(Authentication auth) {
        return service.list(auth.getName());
    }

    @GetMapping("/{id}")
    public ProjectResponse get(@PathVariable("id") UUID id, Authentication auth) {
        return service.get(id, auth.getName());
    }

    @PutMapping("/{id}")
    public ProjectResponse update(@PathVariable("id") UUID id,
            @Valid @RequestBody ProjectRequest body, Authentication auth) {
        return service.update(id, body, auth.getName());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable("id") UUID id, Authentication auth) {
        service.delete(id, auth.getName());
    }
}
