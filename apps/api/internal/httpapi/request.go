package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
)

const maxRequestBodyBytes = 1 << 20 // 1 MiB

type httpError struct {
	status  int
	code    string
	message string
}

func (e *httpError) Error() string {
	return e.message
}

func newHTTPError(status int, code, message string) *httpError {
	return &httpError{status: status, code: code, message: message}
}

// decodeJSON parses a required JSON object body. Unknown fields are ignored
// for forward compatibility, bodies are capped at 1 MiB, and trailing JSON
// values are rejected.
func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) *httpError {
	return decodeJSONWithOptions(w, r, dst, false)
}

// decodeOptionalJSON is decodeJSON but treats an absent/empty body as success.
func decodeOptionalJSON(w http.ResponseWriter, r *http.Request, dst any) *httpError {
	if r.Body == nil || r.ContentLength == 0 {
		return nil
	}
	return decodeJSONWithOptions(w, r, dst, true)
}

func decodeJSONWithOptions(w http.ResponseWriter, r *http.Request, dst any, allowEmpty bool) *httpError {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mediaType != "application/json" {
		return newHTTPError(http.StatusUnsupportedMediaType, "unsupported_media_type", "Content-Type must be application/json")
	}

	body := http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)
	decoder := json.NewDecoder(body)

	if err := decoder.Decode(dst); err != nil {
		var maxBytesErr *http.MaxBytesError
		if errors.As(err, &maxBytesErr) {
			return newHTTPError(http.StatusRequestEntityTooLarge, "payload_too_large", "request body must not exceed 1 MiB")
		}
		if allowEmpty && errors.Is(err, io.EOF) {
			return nil
		}
		return newHTTPError(http.StatusBadRequest, "invalid_json", "request body must be valid JSON")
	}

	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return newHTTPError(http.StatusBadRequest, "invalid_json", "request body must contain a single JSON value")
	}
	return nil
}
