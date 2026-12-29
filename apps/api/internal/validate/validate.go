// Package validate holds the shared field-level validation error shape used by
// services and mapped to the API error envelope by HTTP handlers.
package validate

// FieldError is a single validation failure suitable for the API error details.
type FieldError struct {
	Field   string `json:"field"`
	Code    string `json:"code"`
	Message string `json:"message"`
}

// ValidationError carries one or more field-level validation failures.
type ValidationError struct {
	Fields []FieldError
}

func (e *ValidationError) Error() string {
	return "validation failed"
}

// New builds a ValidationError from field failures.
func New(fields ...FieldError) *ValidationError {
	return &ValidationError{Fields: fields}
}
