package space

import (
	"errors"
	"time"

	"github.com/google/uuid"
)

var (
	ErrNotFound             = errors.New("space not found")
	ErrForbidden            = errors.New("forbidden")
	ErrBaseCurrencyLocked   = errors.New("base currency locked")
	ErrUserNotFound         = errors.New("user not found")
	ErrAlreadyMember        = errors.New("already a member")
	ErrInvitationExists     = errors.New("invitation already exists")
	ErrInvitationExpired    = errors.New("invitation expired")
	ErrInvitationNotPending = errors.New("invitation not pending")
	ErrCannotModifyOwner    = errors.New("cannot modify owner")
	ErrOwnerMustTransfer    = errors.New("owner must transfer ownership")
	ErrTargetMustBeEditor   = errors.New("target must be an editor")
)

// Space is a personal or shared set of books as seen by one member.
type Space struct {
	ID                 uuid.UUID `json:"id"`
	Name               string    `json:"name"`
	BaseCurrency       *string   `json:"base_currency"`
	Timezone           *string   `json:"timezone"`
	OnboardingComplete bool      `json:"onboarding_complete"`
	Role               string    `json:"role"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

// CreateInput is the payload for creating an additional space.
type CreateInput struct {
	Name         string
	BaseCurrency string
	Timezone     string
}

// UpdateInput carries optional field updates for a space. Nil means the field
// was omitted from the request.
type UpdateInput struct {
	Name         *string
	BaseCurrency *string
	Timezone     *string
}

// ListResponse is the JSON envelope for listing spaces.
type ListResponse struct {
	Spaces []Space `json:"spaces"`
}

// Member is a space membership joined with the member's public profile.
type Member struct {
	SpaceID     uuid.UUID `json:"space_id"`
	UserID      uuid.UUID `json:"user_id"`
	Username    string    `json:"username"`
	DisplayName string    `json:"display_name"`
	Role        string    `json:"role"`
	JoinedAt    time.Time `json:"joined_at"`
}

// MemberListResponse is the JSON envelope for listing space members.
type MemberListResponse struct {
	Members []Member `json:"members"`
}

// Invitation is a space invitation with the space, invitee, and inviter
// summaries needed by both the owner's pending list and the invitee inbox.
type Invitation struct {
	ID                 uuid.UUID  `json:"id"`
	SpaceID            uuid.UUID  `json:"space_id"`
	SpaceName          string     `json:"space_name"`
	InviteeUserID      uuid.UUID  `json:"invitee_user_id"`
	InviteeUsername    string     `json:"invitee_username"`
	InviteeDisplayName string     `json:"invitee_display_name"`
	InviterUserID      uuid.UUID  `json:"inviter_user_id"`
	InviterUsername    string     `json:"inviter_username"`
	InviterDisplayName string     `json:"inviter_display_name"`
	Role               string     `json:"role"`
	Status             string     `json:"status"`
	ExpiresAt          time.Time  `json:"expires_at"`
	RespondedAt        *time.Time `json:"responded_at"`
	CreatedAt          time.Time  `json:"created_at"`
}

// InvitationListResponse is the JSON envelope for listing invitations.
type InvitationListResponse struct {
	Invitations []Invitation `json:"invitations"`
}

// InvitationInput is the payload for inviting a user to a space.
type InvitationInput struct {
	Username string
	Role     string
}

// OwnershipTransfer is returned after a successful ownership transfer.
type OwnershipTransfer struct {
	SpaceID           uuid.UUID `json:"space_id"`
	OwnerUserID       uuid.UUID `json:"owner_user_id"`
	PreviousOwnerRole string    `json:"previous_owner_role"`
}
