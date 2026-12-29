package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/nxvxl/orrery/apps/api/internal/auth"
	"github.com/nxvxl/orrery/apps/api/internal/space"
	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

// SpaceService is the space, membership, and invitation behavior required by
// space handlers.
type SpaceService interface {
	List(ctx context.Context, userID uuid.UUID) ([]space.Space, error)
	Create(ctx context.Context, userID uuid.UUID, input space.CreateInput) (space.Space, error)
	Get(ctx context.Context, userID, spaceID uuid.UUID) (space.Space, error)
	Update(ctx context.Context, userID, spaceID uuid.UUID, input space.UpdateInput) (space.Space, error)
	Delete(ctx context.Context, userID, spaceID uuid.UUID) error

	ListMembers(ctx context.Context, callerID, spaceID uuid.UUID) ([]space.Member, error)
	UpdateMemberRole(ctx context.Context, callerID, spaceID, targetUserID uuid.UUID, role string) (space.Member, error)
	RemoveMember(ctx context.Context, callerID, spaceID, targetUserID uuid.UUID) error
	LeaveSpace(ctx context.Context, callerID, spaceID uuid.UUID) error
	TransferOwnership(ctx context.Context, callerID, spaceID, targetUserID uuid.UUID) (space.OwnershipTransfer, error)

	CreateInvitation(ctx context.Context, callerID, spaceID uuid.UUID, input space.InvitationInput) (space.Invitation, error)
	ListSpaceInvitations(ctx context.Context, callerID, spaceID uuid.UUID) ([]space.Invitation, error)
	RevokeInvitation(ctx context.Context, callerID, spaceID, invitationID uuid.UUID) error
	ListInbox(ctx context.Context, inviteeID uuid.UUID) ([]space.Invitation, error)
	AcceptInvitation(ctx context.Context, inviteeID, invitationID uuid.UUID) (space.Member, error)
	DeclineInvitation(ctx context.Context, inviteeID, invitationID uuid.UUID) error
}

func (h *handlers) listSpaces(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "list_spaces", auth.ErrUnauthenticated)
		return
	}

	spaces, err := h.spaces.List(r.Context(), user.ID)
	if err != nil {
		h.writeSpaceError(w, "list_spaces", err)
		return
	}
	if spaces == nil {
		spaces = []space.Space{}
	}
	writeJSON(w, h.logger, http.StatusOK, space.ListResponse{Spaces: spaces})
}

func (h *handlers) createSpace(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "create_space", auth.ErrUnauthenticated)
		return
	}

	var req struct {
		Name         string `json:"name"`
		BaseCurrency string `json:"base_currency"`
		Timezone     string `json:"timezone"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}

	created, err := h.spaces.Create(r.Context(), user.ID, space.CreateInput{
		Name:         req.Name,
		BaseCurrency: req.BaseCurrency,
		Timezone:     req.Timezone,
	})
	if err != nil {
		h.writeSpaceError(w, "create_space", err)
		return
	}
	writeJSON(w, h.logger, http.StatusCreated, created)
}

func (h *handlers) getSpace(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "get_space", auth.ErrUnauthenticated)
		return
	}
	spaceID, ok := spaceIDFromRequest(r)
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "space not found")
		return
	}

	found, err := h.spaces.Get(r.Context(), user.ID, spaceID)
	if err != nil {
		h.writeSpaceError(w, "get_space", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, found)
}

func (h *handlers) updateSpace(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "update_space", auth.ErrUnauthenticated)
		return
	}
	spaceID, ok := spaceIDFromRequest(r)
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "space not found")
		return
	}

	var req struct {
		Name         *string `json:"name"`
		BaseCurrency *string `json:"base_currency"`
		Timezone     *string `json:"timezone"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}

	updated, err := h.spaces.Update(r.Context(), user.ID, spaceID, space.UpdateInput{
		Name:         req.Name,
		BaseCurrency: req.BaseCurrency,
		Timezone:     req.Timezone,
	})
	if err != nil {
		h.writeSpaceError(w, "update_space", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, updated)
}

func (h *handlers) deleteSpace(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "delete_space", auth.ErrUnauthenticated)
		return
	}
	spaceID, ok := spaceIDFromRequest(r)
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "space not found")
		return
	}

	if err := h.spaces.Delete(r.Context(), user.ID, spaceID); err != nil {
		h.writeSpaceError(w, "delete_space", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *handlers) writeSpaceError(w http.ResponseWriter, operation string, err error) {
	var validation *validate.ValidationError
	if errors.As(err, &validation) {
		details := make([]fieldError, 0, len(validation.Fields))
		message := "validation failed"
		for i, field := range validation.Fields {
			if i == 0 {
				message = field.Message
			}
			details = append(details, fieldError{Field: field.Field, Code: field.Code, Message: field.Message})
		}
		writeValidationError(w, h.logger, message, details)
		return
	}

	var inUse *space.CategoryInUseError
	if errors.As(err, &inUse) {
		writeJSON(w, h.logger, http.StatusConflict, errorEnvelope{Error: errorDetail{
			Code:    "category_in_use",
			Message: inUse.Error(),
			Details: []fieldError{{
				Field:   "reassign_to_category_id",
				Code:    "reassign_required",
				Message: fmt.Sprintf("%d transactions use this category; choose a replacement category", inUse.TransactionCount),
			}},
		}})
		return
	}

	switch {
	case errors.Is(err, space.ErrNotFound):
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
	case errors.Is(err, space.ErrUserNotFound):
		writeError(w, h.logger, http.StatusNotFound, "user_not_found", "no user with that username")
	case errors.Is(err, space.ErrForbidden):
		writeError(w, h.logger, http.StatusForbidden, "forbidden", "you do not have permission to perform this action")
	case errors.Is(err, space.ErrBaseCurrencyLocked):
		writeError(w, h.logger, http.StatusConflict, "base_currency_locked", "base currency cannot be changed after accounts or assets exist")
	case errors.Is(err, space.ErrAlreadyMember):
		writeError(w, h.logger, http.StatusConflict, "already_member", "user is already a member of this space")
	case errors.Is(err, space.ErrInvitationExists):
		writeError(w, h.logger, http.StatusConflict, "invitation_exists", "a pending invitation already exists for this user")
	case errors.Is(err, space.ErrInvitationExpired):
		writeError(w, h.logger, http.StatusConflict, "invitation_expired", "this invitation has expired")
	case errors.Is(err, space.ErrInvitationNotPending):
		writeError(w, h.logger, http.StatusConflict, "invitation_not_pending", "this invitation is no longer pending")
	case errors.Is(err, space.ErrCannotModifyOwner):
		writeError(w, h.logger, http.StatusConflict, "cannot_modify_owner", "the space owner cannot be modified through this action")
	case errors.Is(err, space.ErrOwnerMustTransfer):
		writeError(w, h.logger, http.StatusConflict, "owner_must_transfer", "transfer ownership or delete the space before leaving")
	case errors.Is(err, space.ErrTargetMustBeEditor):
		writeError(w, h.logger, http.StatusConflict, "target_must_be_editor", "ownership can only be transferred to an editor")
	case errors.Is(err, space.ErrOnboardingRequired):
		writeError(w, h.logger, http.StatusConflict, "onboarding_required", "complete onboarding before adding financial data")
	case errors.Is(err, space.ErrAccountHasActivity):
		writeError(w, h.logger, http.StatusConflict, "account_has_activity", "account has recorded activity; archive it instead")
	case errors.Is(err, space.ErrCategoryNameTaken):
		writeError(w, h.logger, http.StatusConflict, "category_name_taken", "a category with this name already exists for this kind")
	case errors.Is(err, space.ErrCategoryIsDefault):
		writeError(w, h.logger, http.StatusConflict, "category_is_default", "default categories cannot be deleted")
	case errors.Is(err, space.ErrIdempotencyConflict):
		writeError(w, h.logger, http.StatusConflict, "idempotency_conflict", "Idempotency-Key was already used with a different request payload")
	default:
		h.logger.Error("space operation failed", "operation", operation, "error", err)
		writeError(w, h.logger, http.StatusInternalServerError, "internal_error", "an unexpected error occurred")
	}
}

func spaceIDFromRequest(r *http.Request) (uuid.UUID, bool) {
	id, err := uuid.Parse(chi.URLParam(r, "spaceID"))
	if err != nil {
		return uuid.Nil, false
	}
	return id, true
}
