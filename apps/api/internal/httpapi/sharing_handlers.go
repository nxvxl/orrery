package httpapi

import (
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/nxvxl/orrery/apps/api/internal/auth"
	"github.com/nxvxl/orrery/apps/api/internal/space"
	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

const (
	invitationLimit  = 30
	invitationWindow = time.Hour
)

func (h *handlers) listMembers(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "list_members", auth.ErrUnauthenticated)
		return
	}
	spaceID, ok := uuidParam(r, "spaceID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}

	members, err := h.spaces.ListMembers(r.Context(), user.ID, spaceID)
	if err != nil {
		h.writeSpaceError(w, "list_members", err)
		return
	}
	if members == nil {
		members = []space.Member{}
	}
	writeJSON(w, h.logger, http.StatusOK, space.MemberListResponse{Members: members})
}

func (h *handlers) updateMemberRole(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "update_member_role", auth.ErrUnauthenticated)
		return
	}
	spaceID, ok := uuidParam(r, "spaceID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	targetID, ok := uuidParam(r, "userID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}

	var req struct {
		Role string `json:"role"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}

	member, err := h.spaces.UpdateMemberRole(r.Context(), user.ID, spaceID, targetID, req.Role)
	if err != nil {
		h.writeSpaceError(w, "update_member_role", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, member)
}

func (h *handlers) removeMember(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "remove_member", auth.ErrUnauthenticated)
		return
	}
	spaceID, ok := uuidParam(r, "spaceID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	targetID, ok := uuidParam(r, "userID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}

	if err := h.spaces.RemoveMember(r.Context(), user.ID, spaceID, targetID); err != nil {
		h.writeSpaceError(w, "remove_member", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *handlers) leaveSpace(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "leave_space", auth.ErrUnauthenticated)
		return
	}
	spaceID, ok := uuidParam(r, "spaceID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}

	if err := h.spaces.LeaveSpace(r.Context(), user.ID, spaceID); err != nil {
		h.writeSpaceError(w, "leave_space", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *handlers) listSpaceInvitations(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "list_space_invitations", auth.ErrUnauthenticated)
		return
	}
	spaceID, ok := uuidParam(r, "spaceID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}

	invitations, err := h.spaces.ListSpaceInvitations(r.Context(), user.ID, spaceID)
	if err != nil {
		h.writeSpaceError(w, "list_space_invitations", err)
		return
	}
	if invitations == nil {
		invitations = []space.Invitation{}
	}
	writeJSON(w, h.logger, http.StatusOK, space.InvitationListResponse{Invitations: invitations})
}

func (h *handlers) createInvitation(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "create_invitation", auth.ErrUnauthenticated)
		return
	}
	spaceID, ok := uuidParam(r, "spaceID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}

	key := "invite:" + user.ID.String()
	if allowed, retryAfter := h.limiter.Allow(key, invitationLimit, invitationWindow); !allowed {
		writeRateLimited(w, h.logger, retryAfter)
		return
	}

	var req struct {
		Username string `json:"username"`
		Role     string `json:"role"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}

	invitation, err := h.spaces.CreateInvitation(r.Context(), user.ID, spaceID, space.InvitationInput{
		Username: req.Username,
		Role:     req.Role,
	})
	if err != nil {
		h.writeSpaceError(w, "create_invitation", err)
		return
	}
	writeJSON(w, h.logger, http.StatusCreated, invitation)
}

func (h *handlers) revokeInvitation(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "revoke_invitation", auth.ErrUnauthenticated)
		return
	}
	spaceID, ok := uuidParam(r, "spaceID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	invitationID, ok := uuidParam(r, "invitationID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}

	if err := h.spaces.RevokeInvitation(r.Context(), user.ID, spaceID, invitationID); err != nil {
		h.writeSpaceError(w, "revoke_invitation", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *handlers) transferOwnership(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "transfer_ownership", auth.ErrUnauthenticated)
		return
	}
	spaceID, ok := uuidParam(r, "spaceID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}

	var req struct {
		UserID string `json:"user_id"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}

	targetID, validationErr := parseBodyUUID(req.UserID, "user_id")
	if validationErr != nil {
		h.writeSpaceError(w, "transfer_ownership", validationErr)
		return
	}

	transfer, err := h.spaces.TransferOwnership(r.Context(), user.ID, spaceID, targetID)
	if err != nil {
		h.writeSpaceError(w, "transfer_ownership", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, transfer)
}

func (h *handlers) listInbox(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "list_inbox", auth.ErrUnauthenticated)
		return
	}

	invitations, err := h.spaces.ListInbox(r.Context(), user.ID)
	if err != nil {
		h.writeSpaceError(w, "list_inbox", err)
		return
	}
	if invitations == nil {
		invitations = []space.Invitation{}
	}
	writeJSON(w, h.logger, http.StatusOK, space.InvitationListResponse{Invitations: invitations})
}

func (h *handlers) acceptInvitation(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "accept_invitation", auth.ErrUnauthenticated)
		return
	}
	invitationID, ok := uuidParam(r, "invitationID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}

	member, err := h.spaces.AcceptInvitation(r.Context(), user.ID, invitationID)
	if err != nil {
		h.writeSpaceError(w, "accept_invitation", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, member)
}

func (h *handlers) declineInvitation(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "decline_invitation", auth.ErrUnauthenticated)
		return
	}
	invitationID, ok := uuidParam(r, "invitationID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}

	if err := h.spaces.DeclineInvitation(r.Context(), user.ID, invitationID); err != nil {
		h.writeSpaceError(w, "decline_invitation", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func uuidParam(r *http.Request, name string) (uuid.UUID, bool) {
	id, err := uuid.Parse(chi.URLParam(r, name))
	if err != nil {
		return uuid.Nil, false
	}
	return id, true
}

func parseBodyUUID(raw, field string) (uuid.UUID, *validate.ValidationError) {
	value := strings.TrimSpace(raw)
	if value == "" {
		return uuid.Nil, validate.New(validate.FieldError{Field: field, Code: "required", Message: field + " is required"})
	}
	id, err := uuid.Parse(value)
	if err != nil {
		return uuid.Nil, validate.New(validate.FieldError{Field: field, Code: "invalid_format", Message: field + " must be a valid UUID"})
	}
	return id, nil
}
