package httpapi

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/nxvxl/orrery/apps/api/internal/space"
)

const testSpaceID = "00000000-0000-0000-0000-0000000000b1"

func authHeaders() map[string]string {
	return map[string]string{"Authorization": "Bearer access-1"}
}

func TestInvitationCreateListInboxAcceptDeclineRevoke(t *testing.T) {
	invitationID := "00000000-0000-0000-0000-0000000000c9"
	expires := time.Now().UTC().Add(7 * 24 * time.Hour)
	inv := space.Invitation{
		ID:                 uuid.MustParse(invitationID),
		SpaceID:            uuid.MustParse(testSpaceID),
		SpaceName:          "Personal",
		InviteeUsername:    "bob",
		InviterUsername:    "alice_01",
		Role:               "editor",
		Status:             "pending",
		ExpiresAt:          expires,
		CreatedAt:          time.Now().UTC(),
		InviterDisplayName: "Alice",
	}
	svc := &stubSpaceService{invitationResult: inv, spaceInvitations: []space.Invitation{inv}, inbox: []space.Invitation{inv}}
	router := newSpaceTestRouter(svc)

	rec := doRequest(t, router, http.MethodPost, "/api/v1/spaces/"+testSpaceID+"/invitations",
		`{"username":"bob","role":"editor"}`, authHeaders())
	if rec.Code != http.StatusCreated {
		t.Fatalf("create invitation status = %d, want 201: %s", rec.Code, rec.Body.String())
	}
	if svc.lastInvitation.Username != "bob" || svc.lastInvitation.Role != "editor" {
		t.Errorf("CreateInvitation input = %+v", svc.lastInvitation)
	}

	rec = doRequest(t, router, http.MethodGet, "/api/v1/spaces/"+testSpaceID+"/invitations", "", authHeaders())
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"invitations":[`) {
		t.Fatalf("list space invitations = %d %s", rec.Code, rec.Body.String())
	}

	rec = doRequest(t, router, http.MethodGet, "/api/v1/invitations", "", authHeaders())
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"invitee_username":"bob"`) {
		t.Fatalf("inbox = %d %s", rec.Code, rec.Body.String())
	}

	rec = doRequest(t, router, http.MethodDelete, "/api/v1/spaces/"+testSpaceID+"/invitations/"+invitationID, "", authHeaders())
	if rec.Code != http.StatusNoContent {
		t.Fatalf("revoke invitation status = %d, want 204: %s", rec.Code, rec.Body.String())
	}
	if svc.lastRevokeID != uuid.MustParse(invitationID) {
		t.Errorf("revoke invitation id = %v", svc.lastRevokeID)
	}

	svc.acceptResult = space.Member{
		SpaceID:     uuid.MustParse(testSpaceID),
		UserID:      testUser().ID,
		Username:    "alice_01",
		DisplayName: "Alice",
		Role:        "editor",
		JoinedAt:    time.Now().UTC(),
	}
	rec = doRequest(t, router, http.MethodPost, "/api/v1/invitations/"+invitationID+"/accept", "", authHeaders())
	if rec.Code != http.StatusOK {
		t.Fatalf("accept invitation status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if svc.lastAcceptID != uuid.MustParse(invitationID) {
		t.Errorf("accept invitation id = %v", svc.lastAcceptID)
	}
	var member space.Member
	if err := json.Unmarshal(rec.Body.Bytes(), &member); err != nil || member.Role != "editor" {
		t.Fatalf("accept body = %+v, err = %v", member, err)
	}

	rec = doRequest(t, router, http.MethodPost, "/api/v1/invitations/"+invitationID+"/decline", "", authHeaders())
	if rec.Code != http.StatusNoContent {
		t.Fatalf("decline invitation status = %d, want 204: %s", rec.Code, rec.Body.String())
	}
	if svc.lastDeclineID != uuid.MustParse(invitationID) {
		t.Errorf("decline invitation id = %v", svc.lastDeclineID)
	}
}

func TestInvitationErrorsMapToConflictAndNotFound(t *testing.T) {
	tests := []struct {
		name       string
		err        error
		wantStatus int
		wantCode   string
	}{
		{name: "unknown username", err: space.ErrUserNotFound, wantStatus: http.StatusNotFound, wantCode: "user_not_found"},
		{name: "already member", err: space.ErrAlreadyMember, wantStatus: http.StatusConflict, wantCode: "already_member"},
		{name: "invitation exists", err: space.ErrInvitationExists, wantStatus: http.StatusConflict, wantCode: "invitation_exists"},
		{name: "expired", err: space.ErrInvitationExpired, wantStatus: http.StatusConflict, wantCode: "invitation_expired"},
		{name: "not pending", err: space.ErrInvitationNotPending, wantStatus: http.StatusConflict, wantCode: "invitation_not_pending"},
		{name: "forbidden", err: space.ErrForbidden, wantStatus: http.StatusForbidden, wantCode: "forbidden"},
		{name: "not found", err: space.ErrNotFound, wantStatus: http.StatusNotFound, wantCode: "not_found"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			svc := &stubSpaceService{invitationErr: tt.err}
			rec := doRequest(t, newSpaceTestRouter(svc), http.MethodPost, "/api/v1/spaces/"+testSpaceID+"/invitations",
				`{"username":"bob","role":"editor"}`, authHeaders())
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

func TestInvitationRateLimitPerOwner(t *testing.T) {
	svc := &stubSpaceService{invitationResult: space.Invitation{ID: uuid.New(), Status: "pending"}}
	router := newSpaceTestRouter(svc)

	for i := 0; i < invitationLimit; i++ {
		rec := doRequest(t, router, http.MethodPost, "/api/v1/spaces/"+testSpaceID+"/invitations",
			fmt.Sprintf(`{"username":"user_%02d","role":"viewer"}`, i), authHeaders())
		if rec.Code != http.StatusCreated {
			t.Fatalf("attempt %d status = %d, want 201: %s", i+1, rec.Code, rec.Body.String())
		}
	}

	rec := doRequest(t, router, http.MethodPost, "/api/v1/spaces/"+testSpaceID+"/invitations",
		`{"username":"one_more","role":"viewer"}`, authHeaders())
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("31st attempt status = %d, want 429: %s", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Error("429 response missing Retry-After")
	}
	if svc.inviteCalls != invitationLimit {
		t.Errorf("CreateInvitation calls = %d, want %d", svc.inviteCalls, invitationLimit)
	}
}

func TestMemberAndOwnershipEndpoints(t *testing.T) {
	targetID := "00000000-0000-0000-0000-0000000000a2"
	svc := &stubSpaceService{
		membersResult: []space.Member{{
			SpaceID: uuid.MustParse(testSpaceID), UserID: uuid.MustParse(targetID),
			Username: "bob", DisplayName: "Bob", Role: "editor", JoinedAt: time.Now().UTC(),
		}},
		updateMemberResult: space.Member{
			SpaceID: uuid.MustParse(testSpaceID), UserID: uuid.MustParse(targetID),
			Username: "bob", DisplayName: "Bob", Role: "viewer", JoinedAt: time.Now().UTC(),
		},
		transferResult: space.OwnershipTransfer{
			SpaceID: uuid.MustParse(testSpaceID), OwnerUserID: uuid.MustParse(targetID), PreviousOwnerRole: "editor",
		},
	}
	router := newSpaceTestRouter(svc)

	rec := doRequest(t, router, http.MethodGet, "/api/v1/spaces/"+testSpaceID+"/members", "", authHeaders())
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"username":"bob"`) {
		t.Fatalf("list members = %d %s", rec.Code, rec.Body.String())
	}

	rec = doRequest(t, router, http.MethodPatch, "/api/v1/spaces/"+testSpaceID+"/members/"+targetID,
		`{"role":"viewer"}`, authHeaders())
	if rec.Code != http.StatusOK || svc.lastMemberRole != "viewer" {
		t.Fatalf("update member role = %d %s (role %q)", rec.Code, rec.Body.String(), svc.lastMemberRole)
	}

	rec = doRequest(t, router, http.MethodDelete, "/api/v1/spaces/"+testSpaceID+"/members/"+targetID, "", authHeaders())
	if rec.Code != http.StatusNoContent || svc.lastRemoveUser != uuid.MustParse(targetID) {
		t.Fatalf("remove member = %d %s (target %v)", rec.Code, rec.Body.String(), svc.lastRemoveUser)
	}

	svc.lastRemoveUser = uuid.Nil
	rec = doRequest(t, router, http.MethodDelete, "/api/v1/spaces/"+testSpaceID+"/members/me", "", authHeaders())
	if rec.Code != http.StatusNoContent {
		t.Fatalf("leave space = %d %s", rec.Code, rec.Body.String())
	}
	if svc.lastRemoveUser != uuid.Nil {
		t.Errorf("leave route should not call RemoveMember, got target %v", svc.lastRemoveUser)
	}

	rec = doRequest(t, router, http.MethodPost, "/api/v1/spaces/"+testSpaceID+"/ownership/transfer",
		`{"user_id":"`+targetID+`"}`, authHeaders())
	if rec.Code != http.StatusOK || svc.lastTransferUser != uuid.MustParse(targetID) {
		t.Fatalf("transfer ownership = %d %s (target %v)", rec.Code, rec.Body.String(), svc.lastTransferUser)
	}

	rec = doRequest(t, router, http.MethodPost, "/api/v1/spaces/"+testSpaceID+"/ownership/transfer",
		`{"user_id":"not-a-uuid"}`, authHeaders())
	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("transfer invalid user id status = %d, want 422", rec.Code)
	}
}

func TestOwnershipAndLeaveErrorCodes(t *testing.T) {
	targetID := "00000000-0000-0000-0000-0000000000a2"
	tests := []struct {
		name       string
		setup      func(*stubSpaceService)
		method     string
		path       string
		body       string
		wantStatus int
		wantCode   string
	}{
		{
			name: "owner must transfer before leaving", setup: func(s *stubSpaceService) { s.leaveErr = space.ErrOwnerMustTransfer },
			method: http.MethodDelete, path: "/api/v1/spaces/" + testSpaceID + "/members/me",
			wantStatus: http.StatusConflict, wantCode: "owner_must_transfer",
		},
		{
			name: "target must be editor", setup: func(s *stubSpaceService) { s.transferErr = space.ErrTargetMustBeEditor },
			method: http.MethodPost, path: "/api/v1/spaces/" + testSpaceID + "/ownership/transfer",
			body: `{"user_id":"` + targetID + `"}`, wantStatus: http.StatusConflict, wantCode: "target_must_be_editor",
		},
		{
			name: "cannot modify owner", setup: func(s *stubSpaceService) { s.updateMemberErr = space.ErrCannotModifyOwner },
			method: http.MethodPatch, path: "/api/v1/spaces/" + testSpaceID + "/members/" + targetID,
			body: `{"role":"editor"}`, wantStatus: http.StatusConflict, wantCode: "cannot_modify_owner",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			svc := &stubSpaceService{}
			tt.setup(svc)
			rec := doRequest(t, newSpaceTestRouter(svc), tt.method, tt.path, tt.body, authHeaders())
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
