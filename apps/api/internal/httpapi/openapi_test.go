package httpapi

import (
	"io"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
	"gopkg.in/yaml.v3"
)

type openAPIDoc struct {
	OpenAPI string                         `yaml:"openapi"`
	Paths   map[string]map[string]yaml.Node `yaml:"paths"`
}

type openAPIOperation struct {
	OperationID string               `yaml:"operationId"`
	Responses   map[string]yaml.Node `yaml:"responses"`
}

var pathParameterPattern = regexp.MustCompile(`\{[^}]+\}`)

func normalizeRoutePattern(path string) string {
	return pathParameterPattern.ReplaceAllString(path, "{}")
}

// TestOpenAPIContractMatchesRouter fails when the checked-in OpenAPI document
// and the chi router disagree about any method + path pair. This is the
// SRS-API-005 drift check: new or removed routes must update openapi.yaml.
func TestOpenAPIContractMatchesRouter(t *testing.T) {
	data, err := os.ReadFile(filepath.Join("..", "..", "openapi.yaml"))
	if err != nil {
		t.Fatalf("read openapi.yaml: %v", err)
	}

	var doc openAPIDoc
	if err := yaml.Unmarshal(data, &doc); err != nil {
		t.Fatalf("parse openapi.yaml: %v", err)
	}
	if !strings.HasPrefix(doc.OpenAPI, "3.1.") {
		t.Fatalf("openapi version = %q, want 3.1.x", doc.OpenAPI)
	}

	specOps := make(map[string]struct{})
	operationIDs := make(map[string]string)
	for path, item := range doc.Paths {
		if !strings.HasPrefix(path, "/") {
			t.Errorf("path %q must start with /", path)
		}
		for method, node := range item {
			method = strings.ToLower(method)
			switch method {
			case "get", "post", "put", "patch", "delete", "options", "head", "trace":
			default:
				continue
			}
			var op openAPIOperation
			if err := node.Decode(&op); err != nil {
				t.Fatalf("decode %s %s: %v", method, path, err)
			}
			if strings.TrimSpace(op.OperationID) == "" {
				t.Errorf("%s %s is missing operationId", strings.ToUpper(method), path)
			} else if previous, exists := operationIDs[op.OperationID]; exists {
				t.Errorf("duplicate operationId %q on %s and %s", op.OperationID, previous, path)
			} else {
				operationIDs[op.OperationID] = strings.ToUpper(method) + " " + path
			}
			if len(op.Responses) == 0 {
				t.Errorf("%s %s has no documented responses", strings.ToUpper(method), path)
			}
			key := strings.ToUpper(method) + " " + normalizeRoutePattern("/api/v1"+path)
			specOps[key] = struct{}{}
		}
	}

	router := NewRouter(Dependencies{
		Logger: slog.New(slog.NewTextHandler(io.Discard, nil)),
	})
	routes, ok := router.(chi.Routes)
	if !ok {
		t.Fatal("NewRouter result does not implement chi.Routes")
	}

	routerOps := make(map[string]struct{})
	if err := chi.Walk(routes, func(method, route string, _ http.Handler, _ ...func(http.Handler) http.Handler) error {
		routerOps[method+" "+normalizeRoutePattern(route)] = struct{}{}
		return nil
	}); err != nil {
		t.Fatalf("walk router: %v", err)
	}

	var missingInSpec []string
	for op := range routerOps {
		if _, ok := specOps[op]; !ok {
			missingInSpec = append(missingInSpec, op)
		}
	}
	var missingInRouter []string
	for op := range specOps {
		if _, ok := routerOps[op]; !ok {
			missingInRouter = append(missingInRouter, op)
		}
	}
	sort.Strings(missingInSpec)
	sort.Strings(missingInRouter)
	if len(missingInSpec) > 0 {
		t.Errorf("router operations missing from openapi.yaml:\n  %s", strings.Join(missingInSpec, "\n  "))
	}
	if len(missingInRouter) > 0 {
		t.Errorf("openapi.yaml operations not present in router:\n  %s", strings.Join(missingInRouter, "\n  "))
	}
}
