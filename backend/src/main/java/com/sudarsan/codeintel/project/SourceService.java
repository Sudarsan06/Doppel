package com.sudarsan.codeintel.project;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import java.io.*;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.regex.*;
import java.util.zip.*;

/** Reads the ZIP in memory and stores it unextracted for the parser to use later. */
@Service
@RequiredArgsConstructor
public class SourceService {
    private static final int MAX_ZIP = 20 * 1024 * 1024;
    private static final long MAX_UNZIPPED = 200L * 1024 * 1024;
    // Only github.com repository URLs, so the server cannot be pointed anywhere else
    private static final Pattern GITHUB =
            Pattern.compile("https://github\\.com/([\\w.-]+)/([\\w.-]+?)(\\.git)?/?");
    private static final Pattern PACKAGE =
            Pattern.compile("(?m)^\\s*package\\s+([\\w.]+)\\s*;");

    private final ProjectService projectService;
    private final ProjectRepository projects;

    public ProjectResponse fromGithub(UUID id, String email, String url) throws IOException {
        Matcher m = GITHUB.matcher(url == null ? "" : url.trim());
        if (!m.matches()) {
            throw new IllegalArgumentException("Enter a URL like https://github.com/owner/repository");
        }
        projectService.owned(id, email);
        HttpRequest request = HttpRequest.newBuilder(URI.create(
                        "https://api.github.com/repos/" + m.group(1) + "/" + m.group(2) + "/zipball"))
                .header("User-Agent", "doppel").timeout(Duration.ofSeconds(60)).build();
        try (HttpClient client = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NORMAL).build()) {
            HttpResponse<InputStream> response =
                    client.send(request, HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream in = response.body()) {
                if (response.statusCode() != 200) {
                    throw new IllegalArgumentException("Could not download. Is the repository public?");
                }
                ProjectResponse saved = fromZip(id, email, m.group(1) + "/" + m.group(2),
                        in.readNBytes(MAX_ZIP + 1));
                Project project = projectService.owned(id, email);
                project.setRepositoryUrl(url.trim());
                projects.save(project);
                return saved;
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException(e);
        }
    }

    public ProjectResponse fromZip(UUID id, String email, String name, byte[] zip) throws IOException {
        Project project = projectService.owned(id, email);
        if (zip.length > MAX_ZIP) {
            throw new IllegalArgumentException("The source must be 20 MB or smaller when zipped.");
        }
        int java = 0;
        long total = 0;
        Set<String> packages = new HashSet<>();
        try (ZipInputStream in = new ZipInputStream(new ByteArrayInputStream(zip))) {
            byte[] buffer = new byte[8192];
            for (ZipEntry e; (e = in.getNextEntry()) != null; ) {
                boolean isJava = !e.isDirectory() && e.getName().endsWith(".java");
                ByteArrayOutputStream text = new ByteArrayOutputStream();
                for (int n; (n = in.read(buffer)) > 0; ) {
                    total += n;
                    if (total > MAX_UNZIPPED) {
                        throw new IllegalArgumentException("The unzipped source is too large.");
                    }
                    if (isJava) text.write(buffer, 0, n);
                }
                if (isJava) {
                    java++;
                    Matcher m = PACKAGE.matcher(text.toString(StandardCharsets.UTF_8));
                    if (m.find()) packages.add(m.group(1));
                }
            }
        }
        if (java == 0) {
            throw new IllegalArgumentException("No .java files found. Upload a ZIP of a Java project.");
        }
        Path folder = Files.createDirectories(Path.of("uploads"));
        Files.write(folder.resolve(id + ".zip"), zip);
        project.setSourceName(name);
        project.setJavaFiles(java);
        project.setPackageCount(packages.size());
        project.setUpdatedAt(LocalDateTime.now());
        return ProjectResponse.of(projects.save(project));
    }
}
