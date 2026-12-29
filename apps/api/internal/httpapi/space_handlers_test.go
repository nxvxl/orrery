package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/nxvxl/orrery/apps/api/internal/space"
	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

type stubSpaceService struct {
	spaces    []space.Space
	listErr   error
	listCalls int

	createResult space.Space
	createErr    error
	lastCreate   space.CreateInput

	getResult space.Space
	getErr    error
	getCalls  int

	updateResult space.Space
	updateErr    error
	lastUpdate   space.UpdateInput
	updateCalls  int

	deleteErr  error
	deleteCall int

	membersResult []space.Member
	membersErr    error

	updateMemberResult space.Member
	updateMemberErr    error
	lastMemberRole     string

	removeMemberErr error
	lastRemoveUser  uuid.UUID

	leaveErr error

	transferResult   space.OwnershipTransfer
	transferErr      error
	lastTransferUser uuid.UUID

	invitationResult space.Invitation
	invitationErr    error
	lastInvitation   space.InvitationInput
	inviteCalls      int
	spaceInvitations []space.Invitation
	spaceInvitesErr  error
	revokeErr        error
	lastRevokeID     uuid.UUID
	inbox            []space.Invitation
	inboxErr         error
	acceptResult     space.Member
	acceptErr        error
	lastAcceptID     uuid.UUID
	declineErr       error
	lastDeclineID    uuid.UUID
}

func (s *stubSpaceService) List(_ context.Context, _ uuid.UUID) ([]space.Space, error) {
	s.listCalls++
	return s.spaces, s.listErr
}

func (s *stubSpaceService) Create(_ context.Context, _ uuid.UUID, input space.CreateInput) (space.Space, error) {
	s.lastCreate = input
	return s.createResult, s.createErr
}

func (s *stubSpaceService) Get(_ context.Context, _, _ uuid.UUID) (space.Space, error) {
	s.getCalls++
	return s.getResult, s.getErr
}

func (s *stubSpaceService) Update(_ context.Context, _, _ uuid.UUID, input space.UpdateInput) (space.Space, error) {
	s.updateCalls++
	s.lastUpdate = input
	return s.updateResult, s.updateErr
}

func (s *stubSpaceService) Delete(_ context.Context, _, _ uuid.UUID) error {
	s.deleteCall++
	return s.deleteErr
}

func (s *stubSpaceService) ListMembers(_ context.Context, _, _ uuid.UUID) ([]space.Member, error) {
	return s.membersResult, s.membersErr
}

func (s *stubSpaceService) UpdateMemberRole(_ context.Context, _, _, _ uuid.UUID, role string) (space.Member, error) {
	s.lastMemberRole = role
	return s.updateMemberResult, s.updateMemberErr
}

func (s *stubSpaceService) RemoveMember(_ context.Context, _, _, target uuid.UUID) error {
	s.lastRemoveUser = target
	return s.removeMemberErr
}

func (s *stubSpaceService) LeaveSpace(_ context.Context, _, _ uuid.UUID) error {
	return s.leaveErr
}

func (s *stubSpaceService) TransferOwnership(_ context.Context, _, _, target uuid.UUID) (space.OwnershipTransfer, error) {
	s.lastTransferUser = target
	return s.transferResult, s.transferErr
}

func (s *stubSpaceService) CreateInvitation(_ context.Context, _, _ uuid.UUID, input space.InvitationInput) (space.Invitation, error) {
	s.inviteCalls++
	s.lastInvitation = input
	return s.invitationResult, s.invitationErr
}

func (s *stubSpaceService) ListSpaceInvitations(_ context.Context, _, _ uuid.UUID) ([]space.Invitation, error) {
	return s.spaceInvitations, s.spaceInvitesErr
}

func (s *stubSpaceService) RevokeInvitation(_ context.Context, _, _, invitationID uuid.UUID) error {
	s.lastRevokeID = invitationID
	return s.revokeErr
}

func (s *stubSpaceService) ListInbox(_ context.Context, _ uuid.UUID) ([]space.Invitation, error) {
	return s.inbox, s.inboxErr
}

func (s *stubSpaceService) AcceptInvitation(_ context.Context, _, invitationID uuid.UUID) (space.Member, error) {
	s.lastAcceptID = invitationID
	return s.acceptResult, s.acceptErr
}

func (s *stubSpaceService) DeclineInvitation(_ context.Context, _, invitationID uuid.UUID) error {
	s.lastDeclineID = invitationID
	return s.declineErr
}

func newSpaceTestRouter(svc SpaceService) http.Handler {
	return NewRouter(Dependencies{
		Logger:         slog.New(slog.NewTextHandler(io.Discard, nil)),
		Version:        "test",
		AllowedOrigins: []string{"http://localhost:5173"},
		Readiness:      stubReadiness{},
		Auth:           &stubAuthService{authenticateUser: testUser()},
		Spaces:         svc,
	})
}

func TestListSpacesReturnsEnvelopeAndNullOnboardingFields(t *testing.T) {
	spaceID := uuid.MustParse("00000000-0000-0000-0000-0000000000b1")
	svc := &stubSpaceService{spaces: []space.Space{{
		ID:                 spaceID,
		Name:               "Personal",
		BaseCurrency:       nil,
		Timezone:           nil,
		OnboardingComplete: false,
		Role:               "owner",
	}}}
	rec := doRequest(t, newSpaceTestRouter(svc), http.MethodGet, "/api/v1/spaces", "", map[string]string{
		"Authorization": "Bearer access-1",
	})

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), `"base_currency":null`) || !strings.Contains(rec.Body.String(), `"timezone":null`) {
		t.Errorf("incomplete space should serialize null currency/timezone: %s", rec.Body.String())
	}
	var body space.ListResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if len(body.Spaces) != 1 || body.Spaces[0].ID != spaceID || body.Spaces[0].Role != "owner" {
		t.Errorf("spaces = %+v", body.Spaces)
	}
}

func TestListSpacesNormalizesNilToEmptyArray(t *testing.T) {
	svc := &stubSpaceService{spaces: nil}
	rec := doRequest(t, newSpaceTestRouter(svc), http.MethodGet, "/api/v1/spaces", "", map[string]string{
		"Authorization": "Bearer access-1",
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if strings.TrimSpace(rec.Body.String()) != `{"spaces":[]}` {
		t.Errorf("body = %s, want {\"spaces\":[]}", strings.TrimSpace(rec.Body.String()))
	}
}

func TestListSpacesRequiresBearer(t *testing.T) {
	svc := &stubSpaceService{}
	rec := doRequest(t, newSpaceTestRouter(svc), http.MethodGet, "/api/v1/spaces", "", nil)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
	if svc.listCalls != 0 {
		t.Fatal("List must not be called without a bearer token")
	}
}

func TestCreateSpace(t *testing.T) {
	currency, timezone := "IDR", "Asia/Jakarta"
	svc := &stubSpaceService{createResult: space.Space{
		ID:                 uuid.New(),
		Name:               "Household",
		BaseCurrency:       &currency,
		Timezone:           &timezone,
		OnboardingComplete: true,
		Role:               "owner",
	}}
	rec := doRequest(t, newSpaceTestRouter(svc), http.MethodPost, "/api/v1/spaces",
		`{"name":"Household","base_currency":"IDR","timezone":"Asia/Jakarta"}`,
		map[string]string{"Authorization": "Bearer access-1"})

	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201: %s", rec.Code, rec.Body.String())
	}
	if svc.lastCreate.Name != "Household" || svc.lastCreate.BaseCurrency != "IDR" || svc.lastCreate.Timezone != "Asia/Jakarta" {
		t.Errorf("Create input = %+v", svc.lastCreate)
	}
	var body space.Space
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || body.Role != "owner" || !body.OnboardingComplete {
		t.Fatalf("body = %+v, err = %v", body, err)
	}
}

func TestCreateSpaceValidationError(t *testing.T) {
	svc := &stubSpaceService{createErr: validate.New(
		validate.FieldError{Field: "base_currency", Code: "invalid_currency", Message: "bad currency"},
		validate.FieldError{Field: "timezone", Code: "invalid_timezone", Message: "bad timezone"},
	)}
	rec := doRequest(t, newSpaceTestRouter(svc), http.MethodPost, "/api/v1/spaces",
		`{"name":"X","base_currency":"XYZ","timezone":"Mars/Olympus"}`,
		map[string]string{"Authorization": "Bearer access-1"})

	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("status = %d, want 422", rec.Code)
	}
	var body errorEnvelope
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if body.Error.Code != "validation_error" || len(body.Error.Details) != 2 {
		t.Errorf("error = %+v, want validation_error with 2 details", body.Error)
	}
}

func TestUpdateSpacePassesPointersAndMapsErrors(t *testing.T) {
	spaceID := "00000000-0000-0000-0000-0000000000b1"

	t.Run("success", func(t *testing.T) {
		currency, timezone := "USD", "Asia/Jakarta"
		svc := &stubSpaceService{updateResult: space.Space{
			ID:                 uuid.MustParse(spaceID),
			Name:               "Personal",
			BaseCurrency:       &currency,
			Timezone:           &timezone,
			OnboardingComplete: true,
			Role:               "owner",
		}}
		rec := doRequest(t, newSpaceTestRouter(svc), http.MethodPatch, "/api/v1/spaces/"+spaceID,
			`{"base_currency":"USD","timezone":"Asia/Jakarta"}`,
			map[string]string{"Authorization": "Bearer access-1"})
		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
		}
		if svc.lastUpdate.Name != nil || svc.lastUpdate.BaseCurrency == nil || *svc.lastUpdate.BaseCurrency != "USD" {
			t.Errorf("Update input = %+v", svc.lastUpdate)
		}
		if svc.lastUpdate.Timezone == nil || *svc.lastUpdate.Timezone != "Asia/Jakarta" {
			t.Errorf("Update timezone input = %v", svc.lastUpdate.Timezone)
		}
	})

	tests := []struct {
		name       string
		err        error
		wantStatus int
		wantCode   string
	}{
		{name: "not found", err: space.ErrNotFound, wantStatus: http.StatusNotFound, wantCode: "not_found"},
		{name: "forbidden", err: space.ErrForbidden, wantStatus: http.StatusForbidden, wantCode: "forbidden"},
		{name: "currency locked", err: space.ErrBaseCurrencyLocked, wantStatus: http.StatusConflict, wantCode: "base_currency_locked"},
		{name: "validation", err: validate.New(validate.FieldError{Field: "base_currency", Code: "required", Message: "required"}), wantStatus: http.StatusUnprocessableEntity, wantCode: "validation_error"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			svc := &stubSpaceService{updateErr: tt.err}
			rec := doRequest(t, newSpaceTestRouter(svc), http.MethodPatch, "/api/v1/spaces/"+spaceID,
				`{"base_currency":"EUR"}`, map[string]string{"Authorization": "Bearer access-1"})
			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d: %s", rec.Code, tt.wantStatus, rec.Body.String())
			}
			var body errorEnvelope
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatalf("decode response: %v", err)
			}
			if body.Error.Code != tt.wantCode {
				t.Errorf("code = %q, want %q", body.Error.Code, tt.wantCode)
			}
		})
	}
}

func TestInvalidSpaceIDIsNotFoundWithoutServiceCall(t *testing.T) {
	svc := &stubSpaceService{}
	router := newSpaceTestRouter(svc)
	headers := map[string]string{"Authorization": "Bearer access-1"}

	for _, tt := range []struct {
		method string
		path   string
		body   string
	}{
		{method: http.MethodGet, path: "/api/v1/spaces/not-a-uuid"},
		{method: http.MethodPatch, path: "/api/v1/spaces/not-a-uuid", body: `{"name":"x"}`},
		{method: http.MethodDelete, path: "/api/v1/spaces/not-a-uuid"},
	} {
		rec := doRequest(t, router, tt.method, tt.path, tt.body, headers)
		if rec.Code != http.StatusNotFound {
			t.Errorf("%s %s status = %d, want 404", tt.method, tt.path, rec.Code)
		}
	}
	if svc.getCalls != 0 || svc.updateCalls != 0 || svc.deleteCall != 0 {
		t.Fatal("service must not be called for an invalid space id")
	}
}

func TestDeleteSpace(t *testing.T) {
	spaceID := "00000000-0000-0000-0000-0000000000b1"
	svc := &stubSpaceService{}
	rec := doRequest(t, newSpaceTestRouter(svc), http.MethodDelete, "/api/v1/spaces/"+spaceID, "",
		map[string]string{"Authorization": "Bearer access-1"})
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204: %s", rec.Code, rec.Body.String())
	}
	if svc.deleteCall != 1 {
		t.Errorf("Delete calls = %d, want 1", svc.deleteCall)
	}
}

var _ AuthService = (*stubAuthService)(nil)
