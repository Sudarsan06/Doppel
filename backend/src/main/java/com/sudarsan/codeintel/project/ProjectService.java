package com.sudarsan.codeintel.project;

import com.sudarsan.codeintel.user.entity.User;
import com.sudarsan.codeintel.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.*;

/** The owner always comes from the verified JWT (its subject is the email), never from the request. */
@Service
@RequiredArgsConstructor
@Transactional
public class ProjectService {
    private final ProjectRepository projects;
    private final UserRepository users;

    public List<ProjectResponse> list(String email) {
        return projects.findByOwnerIdOrderByUpdatedAtDesc(user(email).getId())
                .stream().map(ProjectResponse::of).toList();
    }

    public ProjectResponse get(UUID id, String email) {
        return ProjectResponse.of(owned(id, email));
    }

    public ProjectResponse create(ProjectRequest request, String email) {
        Project project = new Project();
        project.setOwner(user(email));
        apply(project, request);
        project.setCreatedAt(project.getUpdatedAt());
        return ProjectResponse.of(projects.save(project));
    }

    public ProjectResponse update(UUID id, ProjectRequest request, String email) {
        Project project = owned(id, email);
        apply(project, request);
        return ProjectResponse.of(project);
    }

    public void delete(UUID id, String email) {
        projects.delete(owned(id, email));
        try {
            Files.deleteIfExists(Path.of("uploads", id + ".zip"));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private void apply(Project p, ProjectRequest r) {
        p.setName(r.name().trim());
        p.setDescription(r.description());
        p.setLanguage(r.language());
        p.setFramework(r.framework());
        p.setRepositoryUrl(r.repositoryUrl());
        p.setUpdatedAt(LocalDateTime.now());
    }

    private User user(String email) {
        return users.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    // Someone else's project looks exactly like a missing one
    Project owned(UUID id, String email) {
        return projects.findByIdAndOwnerId(id, user(email).getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
}
