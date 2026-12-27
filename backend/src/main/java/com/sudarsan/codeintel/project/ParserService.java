package com.sudarsan.codeintel.project;

import com.github.javaparser.JavaParser;
import com.github.javaparser.ParserConfiguration;
import com.github.javaparser.ast.body.ClassOrInterfaceDeclaration;
import com.github.javaparser.ast.body.MethodDeclaration;
import com.github.javaparser.ast.body.TypeDeclaration;
import com.github.javaparser.ast.CompilationUnit;
import com.github.javaparser.ast.expr.Expression;
import com.github.javaparser.ast.expr.MethodCallExpr;
import com.github.javaparser.ast.expr.MethodReferenceExpr;
import com.github.javaparser.symbolsolver.JavaSymbolSolver;
import com.github.javaparser.symbolsolver.resolution.typesolvers.CombinedTypeSolver;
import com.github.javaparser.symbolsolver.resolution.typesolvers.JavaParserTypeSolver;
import com.github.javaparser.symbolsolver.resolution.typesolvers.ReflectionTypeSolver;
import org.springframework.stereotype.Service;
import org.springframework.util.FileSystemUtils;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.zip.ZipFile;

/** Lists the types and methods in a project's stored source ZIP. */
@Service
public class ParserService {

    public record ParsedType(String name, String file, List<String> methods) {}

    public List<ParsedType> parse(UUID projectId) throws IOException {
        Path source = Path.of("uploads", projectId + ".zip");
        if (!Files.exists(source)) {
            throw new IllegalArgumentException("This project has no imported source.");
        }
        JavaParser parser = new JavaParser(new ParserConfiguration()
                .setLanguageLevel(ParserConfiguration.LanguageLevel.JAVA_21));
        List<ParsedType> types = new ArrayList<>();

        try (ZipFile zip = new ZipFile(source.toFile())) {
            for (var entry : Collections.list(zip.entries())) {
                if (entry.isDirectory() || !entry.getName().endsWith(".java")) continue;
                try (var in = zip.getInputStream(entry)) {
                    String code = new String(in.readAllBytes(), StandardCharsets.UTF_8);
                    parser.parse(code).getResult().ifPresent(unit -> {
                        for (TypeDeclaration<?> type : unit.findAll(TypeDeclaration.class)) {
                            List<String> methods = type.getMethods().stream()
                                    .map(MethodDeclaration::getNameAsString).toList();
                            types.add(new ParsedType(
                                    type.getFullyQualifiedName().orElse(type.getNameAsString()),
                                    entry.getName(), methods));
                        }
                    });
                }
            }
        }
        return types;
    }

    public record Call(String from, String to) {}

    public record CallGraph(List<Call> calls, int unmatched) {}

    /** Calls between methods declared in this project. Library and generated methods are not linked. */
    public CallGraph calls(UUID projectId) throws IOException {
        Path source = Path.of("uploads", projectId + ".zip");
        if (!Files.exists(source)) {
            throw new IllegalArgumentException("This project has no imported source.");
        }
        Path root = Files.createTempDirectory("doppel");
        try {
            // Lay the files out by package so the symbol solver can find them
            JavaParser plain = new JavaParser(new ParserConfiguration()
                    .setLanguageLevel(ParserConfiguration.LanguageLevel.JAVA_21));
            List<Path> files = new ArrayList<>();
            try (ZipFile zip = new ZipFile(source.toFile())) {
                for (var entry : Collections.list(zip.entries())) {
                    if (entry.isDirectory() || !entry.getName().endsWith(".java")) continue;
                    try (var in = zip.getInputStream(entry)) {
                        String code = new String(in.readAllBytes(), StandardCharsets.UTF_8);
                        String folder = plain.parse(code).getResult()
                                .flatMap(CompilationUnit::getPackageDeclaration)
                                .map(p -> p.getNameAsString().replace('.', '/')).orElse("");
                        Path dir = Files.createDirectories(root.resolve(folder));
                        Path file = dir.resolve(Path.of(entry.getName()).getFileName().toString());
                        Files.writeString(file, code);
                        files.add(file);
                    }
                }
            }

            var solver = new CombinedTypeSolver(new ReflectionTypeSolver(), new JavaParserTypeSolver(root));
            JavaParser parser = new JavaParser(new ParserConfiguration()
                    .setLanguageLevel(ParserConfiguration.LanguageLevel.JAVA_21)
                    .setSymbolResolver(new JavaSymbolSolver(solver)));
            List<TypeDeclaration<?>> types = new ArrayList<>();
            for (Path file : files) {
                parser.parse(file).getResult().ifPresent(unit -> {
                    for (TypeDeclaration<?> type : unit.findAll(TypeDeclaration.class)) types.add(type);
                });
            }

            Map<String, Set<String>> declared = new HashMap<>();
            for (var type : types) {
                type.getFullyQualifiedName().ifPresent(name -> declared.put(name,
                        new HashSet<>(type.getMethods().stream().map(MethodDeclaration::getNameAsString).toList())));
            }

            // Interfaces that extend something else (repositories) also have inherited methods
            Set<String> extending = new HashSet<>();
            for (var type : types) {
                if (type instanceof ClassOrInterfaceDeclaration c && c.isInterface()
                        && !c.getExtendedTypes().isEmpty()) {
                    c.getFullyQualifiedName().ifPresent(extending::add);
                }
            }

            Set<Call> calls = new LinkedHashSet<>();
            int unmatched = 0;
            for (var type : types) {
                String owner = type.getFullyQualifiedName().orElse(type.getNameAsString());
                for (MethodDeclaration method : type.getMethods()) {
                    // Method references such as ProjectResponse::of count as calls
                    for (MethodReferenceExpr ref : method.findAll(MethodReferenceExpr.class)) {
                        String target = targetType(Optional.of(ref.getScope()), owner, declared.keySet());
                        if (target != null && declared.getOrDefault(target, Set.of()).contains(ref.getIdentifier())) {
                            calls.add(new Call(owner + "." + method.getNameAsString(),
                                    target + "." + ref.getIdentifier()));
                        }
                    }
                    for (MethodCallExpr call : method.findAll(MethodCallExpr.class)) {
                        String target = targetType(call.getScope(), owner, declared.keySet());
                        if (target != null && (extending.contains(target)
                                || declared.getOrDefault(target, Set.of()).contains(call.getNameAsString()))) {
                            calls.add(new Call(owner + "." + method.getNameAsString(),
                                    target + "." + call.getNameAsString()));
                        } else {
                            unmatched++;
                        }
                    }
                }
            }
            // Link each interface method to the classes that implement it
            for (var type : types) {
                if (!(type instanceof ClassOrInterfaceDeclaration c) || c.isInterface()) continue;
                String impl = c.getFullyQualifiedName().orElse(c.getNameAsString());
                for (var parent : c.getImplementedTypes()) {
                    for (var entry : declared.entrySet()) {
                        if (!entry.getKey().endsWith("." + parent.getNameAsString())) continue;
                        for (MethodDeclaration m : c.getMethods()) {
                            String name = m.getNameAsString();
                            if (entry.getValue().contains(name)) {
                                calls.add(new Call(entry.getKey() + "." + name, impl + "." + name));
                            }
                        }
                    }
                }
            }
            return new CallGraph(List.copyOf(calls), unmatched);
        } finally {
            FileSystemUtils.deleteRecursively(root);
        }
    }

    // Uses the type of the object being called, so unknown argument types do not break the link
    private String targetType(Optional<Expression> target, String owner, Set<String> projectTypes) {
        if (target.isEmpty()) return owner;
        Expression scope = target.get();
        try {
            var type = scope.calculateResolvedType();
            return type.isReferenceType() ? type.asReferenceType().getQualifiedName() : null;
        } catch (RuntimeException e) {
            // Static calls such as ProjectResponse.of(...)
            return projectTypes.stream().filter(n -> n.endsWith("." + scope)).findFirst().orElse(null);
        }
    }

    public record Affected(String method, int distance) {}

    public record Impact(String changed, List<Affected> affected) {}

    /** Walks the call links backwards from the changed method, nearest callers first. */
    public Impact impact(UUID projectId, String method) throws IOException {
        List<Call> all = calls(projectId).calls();
        List<String> matches = all.stream()
                .flatMap(c -> java.util.stream.Stream.of(c.from(), c.to()))
                .filter(n -> n.equals(method) || n.endsWith("." + method))
                .distinct().toList();
        if (matches.size() != 1) {
            throw new IllegalArgumentException(matches.isEmpty()
                    ? "No call links found for that method."
                    : "Be more specific, several methods match: " + String.join(", ", matches));
        }
        Map<String, Integer> seen = new LinkedHashMap<>();
        Deque<String> queue = new ArrayDeque<>();
        seen.put(matches.get(0), 0);
        queue.add(matches.get(0));
        while (!queue.isEmpty()) {
            String current = queue.remove();
            for (Call call : all) {
                if (call.to().equals(current) && !seen.containsKey(call.from())) {
                    seen.put(call.from(), seen.get(current) + 1);
                    queue.add(call.from());
                }
            }
        }
        return new Impact(matches.get(0), seen.entrySet().stream()
                .filter(e -> e.getValue() > 0)
                .map(e -> new Affected(e.getKey(), e.getValue())).toList());
    }
}
