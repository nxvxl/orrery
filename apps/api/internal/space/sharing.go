package space

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

const (
	roleOwner  = "owner"
	roleEditor = "editor"
	roleViewer = "viewer"
)

const invitationSelect = `
SELECT si.id, si.space_id, s.name,
       si.invitee_user_id, iu.username, iu.display_name,
       si.inviter_user_id, vu.username, vu.display_name,
       si.role, si.status, si.expires_at, si.responded_at, si.created_at
FROM space_invitations si
JOIN spaces s ON s.id = si.space_id
JOIN users iu ON iu.id = si.invitee_user_id
JOIN users vu ON vu.id = si.inviter_user_id`

// ListMembers returns members of a space ordered owner, editors, viewers, then
// username. Any member can read the list; non-members get ErrNotFound.
func (s *Service) ListMembers(ctx context.Context, callerID, spaceID uuid.UUID) ([]Member, error) {
	if _, err := s.callerRole(ctx, spaceID, callerID); err != nil {
		return nil, err
	}

	rows, err := s.pool.Query(ctx,
		`SELECT sm.space_id, sm.user_id, u.username, u.display_name, sm.role, sm.joined_at
		 FROM space_members sm
		 JOIN users u ON u.id = sm.user_id
		 WHERE sm.space_id = $1
		 ORDER BY CASE sm.role WHEN 'owner' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END,
		          lower(u.username), sm.user_id`,
		spaceID,
	)
	if err != nil {
		return nil, fmt.Errorf("list members: %w", err)
	}
	defer rows.Close()

	members := make([]Member, 0)
	for rows.Next() {
		member, err := scanMember(rows)
		if err != nil {
			return nil, fmt.Errorf("scan member: %w", err)
		}
		members = append(members, member)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate members: %w", err)
	}
	return members, nil
}

// UpdateMemberRole changes an editor/viewer between the two non-owner roles.
func (s *Service) UpdateMemberRole(ctx context.Context, callerID, spaceID, targetUserID uuid.UUID, rawRole string) (Member, error) {
	role, fieldErr := normalizeMemberRole(rawRole)
	if fieldErr != nil {
		return Member{}, validate.New(*fieldErr)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Member{}, fmt.Errorf("begin update member role transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := s.lockSpaceAsOwner(ctx, tx, spaceID, callerID); err != nil {
		return Member{}, err
	}

	member, targetRole, err := loadMemberForUpdate(ctx, tx, spaceID, targetUserID)
	if err != nil {
		return Member{}, err
	}
	if targetRole == roleOwner {
		return Member{}, ErrCannotModifyOwner
	}

	if _, err := tx.Exec(ctx,
		`UPDATE space_members SET role = $3 WHERE space_id = $1 AND user_id = $2`,
		spaceID, targetUserID, role,
	); err != nil {
		return Member{}, fmt.Errorf("update member role: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return Member{}, fmt.Errorf("commit update member role: %w", err)
	}
	member.Role = role
	return member, nil
}

// RemoveMember removes an editor or viewer from a space.
func (s *Service) RemoveMember(ctx context.Context, callerID, spaceID, targetUserID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin remove member transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := s.lockSpaceAsOwner(ctx, tx, spaceID, callerID); err != nil {
		return err
	}

	targetRole, err := lockMemberRole(ctx, tx, spaceID, targetUserID)
	if err != nil {
		return err
	}
	if targetRole == roleOwner {
		return ErrCannotModifyOwner
	}

	if _, err := tx.Exec(ctx, `DELETE FROM space_members WHERE space_id = $1 AND user_id = $2`, spaceID, targetUserID); err != nil {
		return fmt.Errorf("remove member: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit remove member: %w", err)
	}
	return nil
}

// LeaveSpace removes the caller's own non-owner membership.
func (s *Service) LeaveSpace(ctx context.Context, callerID, spaceID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin leave space transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := lockSpaceRow(ctx, tx, spaceID); err != nil {
		return err
	}
	var role string
	err = tx.QueryRow(ctx,
		`SELECT role FROM space_members WHERE space_id = $1 AND user_id = $2 FOR UPDATE`,
		spaceID, callerID,
	).Scan(&role)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("load own membership: %w", err)
	}
	if role == roleOwner {
		return ErrOwnerMustTransfer
	}

	if _, err := tx.Exec(ctx, `DELETE FROM space_members WHERE space_id = $1 AND user_id = $2`, spaceID, callerID); err != nil {
		return fmt.Errorf("leave space: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit leave space: %w", err)
	}
	return nil
}

// TransferOwnership atomically demotes the current owner to editor and
// promotes an existing editor to owner.
func (s *Service) TransferOwnership(ctx context.Context, callerID, spaceID, targetUserID uuid.UUID) (OwnershipTransfer, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return OwnershipTransfer{}, fmt.Errorf("begin ownership transfer transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := lockSpaceRow(ctx, tx, spaceID); err != nil {
		return OwnershipTransfer{}, err
	}
	callerRole, err := lockMemberRole(ctx, tx, spaceID, callerID)
	if errors.Is(err, ErrNotFound) {
		return OwnershipTransfer{}, ErrNotFound
	}
	if err != nil {
		return OwnershipTransfer{}, err
	}
	if callerRole != roleOwner {
		return OwnershipTransfer{}, ErrForbidden
	}

	targetRole, err := lockMemberRole(ctx, tx, spaceID, targetUserID)
	if err != nil {
		return OwnershipTransfer{}, err
	}
	if targetRole != roleEditor {
		return OwnershipTransfer{}, ErrTargetMustBeEditor
	}

	// Demote first: the partial unique index allows at most one owner row.
	if _, err := tx.Exec(ctx,
		`UPDATE space_members SET role = 'editor' WHERE space_id = $1 AND user_id = $2`,
		spaceID, callerID,
	); err != nil {
		return OwnershipTransfer{}, fmt.Errorf("demote current owner: %w", err)
	}
	if _, err := tx.Exec(ctx,
		`UPDATE space_members SET role = 'owner' WHERE space_id = $1 AND user_id = $2`,
		spaceID, targetUserID,
	); err != nil {
		return OwnershipTransfer{}, fmt.Errorf("promote new owner: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return OwnershipTransfer{}, fmt.Errorf("commit ownership transfer: %w", err)
	}

	return OwnershipTransfer{
		SpaceID:           spaceID,
		OwnerUserID:       targetUserID,
		PreviousOwnerRole: roleEditor,
	}, nil
}

// CreateInvitation invites an existing user by normalized username. Only the
// owner may invite; the invitation expires in seven days.
func (s *Service) CreateInvitation(ctx context.Context, callerID, spaceID uuid.UUID, input InvitationInput) (Invitation, error) {
	username := strings.ToLower(strings.TrimSpace(input.Username))
	role, roleErr := normalizeInviteRole(input.Role)

	var fields []validate.FieldError
	if username == "" {
		fields = append(fields, validate.FieldError{Field: "username", Code: "required", Message: "username is required"})
	}
	if roleErr != nil {
		fields = append(fields, *roleErr)
	}
	if len(fields) > 0 {
		return Invitation{}, validate.New(fields...)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Invitation{}, fmt.Errorf("begin create invitation transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	spaceName, err := s.lockSpaceAsOwner(ctx, tx, spaceID, callerID)
	if err != nil {
		return Invitation{}, err
	}
	if err := expireOverdueInvitations(ctx, tx, &spaceID); err != nil {
		return Invitation{}, err
	}

	var (
		inviteeID          uuid.UUID
		inviteeUsername    string
		inviteeDisplayName string
	)
	err = tx.QueryRow(ctx,
		`SELECT id, username, display_name FROM users WHERE username = $1`,
		username,
	).Scan(&inviteeID, &inviteeUsername, &inviteeDisplayName)
	if errors.Is(err, pgx.ErrNoRows) {
		return Invitation{}, ErrUserNotFound
	}
	if err != nil {
		return Invitation{}, fmt.Errorf("find invitee: %w", err)
	}
	if inviteeID == callerID {
		return Invitation{}, validate.New(validate.FieldError{
			Field:   "username",
			Code:    "cannot_invite_self",
			Message: "you cannot invite yourself",
		})
	}

	var alreadyMember bool
	if err := tx.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM space_members WHERE space_id = $1 AND user_id = $2)`,
		spaceID, inviteeID,
	).Scan(&alreadyMember); err != nil {
		return Invitation{}, fmt.Errorf("check existing membership: %w", err)
	}
	if alreadyMember {
		return Invitation{}, ErrAlreadyMember
	}

	var inviterUsername, inviterDisplayName string
	if err := tx.QueryRow(ctx,
		`SELECT username, display_name FROM users WHERE id = $1`,
		callerID,
	).Scan(&inviterUsername, &inviterDisplayName); err != nil {
		return Invitation{}, fmt.Errorf("load inviter profile: %w", err)
	}

	invitation := Invitation{
		SpaceID:            spaceID,
		SpaceName:          spaceName,
		InviteeUserID:      inviteeID,
		InviteeUsername:    inviteeUsername,
		InviteeDisplayName: inviteeDisplayName,
		InviterUserID:      callerID,
		InviterUsername:    inviterUsername,
		InviterDisplayName: inviterDisplayName,
		Role:               role,
	}
	if err := tx.QueryRow(ctx,
		`INSERT INTO space_invitations (space_id, invitee_user_id, inviter_user_id, role)
		 VALUES ($1, $2, $3, $4)
		 RETURNING id, status, expires_at, created_at`,
		spaceID, inviteeID, callerID, role,
	).Scan(&invitation.ID, &invitation.Status, &invitation.ExpiresAt, &invitation.CreatedAt); err != nil {
		if isUniqueViolation(err, "space_invitations_one_pending_idx") {
			return Invitation{}, ErrInvitationExists
		}
		return Invitation{}, fmt.Errorf("insert invitation: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return Invitation{}, fmt.Errorf("commit create invitation: %w", err)
	}

	invitation.ExpiresAt = invitation.ExpiresAt.UTC()
	invitation.CreatedAt = invitation.CreatedAt.UTC()
	return invitation, nil
}

// ListSpaceInvitations returns pending, unexpired invitations for a space.
// Only the owner may view pending invitations.
func (s *Service) ListSpaceInvitations(ctx context.Context, callerID, spaceID uuid.UUID) ([]Invitation, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin list space invitations transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := s.lockSpaceAsOwner(ctx, tx, spaceID, callerID); err != nil {
		return nil, err
	}
	if err := expireOverdueInvitations(ctx, tx, &spaceID); err != nil {
		return nil, err
	}

	rows, err := tx.Query(ctx,
		invitationSelect+`
		 WHERE si.space_id = $1 AND si.status = 'pending'
		 ORDER BY si.created_at DESC, si.id`,
		spaceID,
	)
	if err != nil {
		return nil, fmt.Errorf("list space invitations: %w", err)
	}
	invitations, err := collectInvitations(rows)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit list space invitations: %w", err)
	}
	return invitations, nil
}

// RevokeInvitation revokes a pending invitation owned by the caller's space.
func (s *Service) RevokeInvitation(ctx context.Context, callerID, spaceID, invitationID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin revoke invitation transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := s.lockSpaceAsOwner(ctx, tx, spaceID, callerID); err != nil {
		return err
	}
	if err := expireOverdueInvitations(ctx, tx, &spaceID); err != nil {
		return err
	}

	var status string
	err = tx.QueryRow(ctx,
		`SELECT status FROM space_invitations
		 WHERE id = $1 AND space_id = $2
		 FOR UPDATE`,
		invitationID, spaceID,
	).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("load invitation for revoke: %w", err)
	}
	if status != "pending" {
		return ErrInvitationNotPending
	}

	if _, err := tx.Exec(ctx,
		`UPDATE space_invitations
		 SET status = 'revoked', responded_at = now()
		 WHERE id = $1`,
		invitationID,
	); err != nil {
		return fmt.Errorf("revoke invitation: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit revoke invitation: %w", err)
	}
	return nil
}

// ListInbox returns pending, unexpired invitations addressed to the user.
func (s *Service) ListInbox(ctx context.Context, inviteeID uuid.UUID) ([]Invitation, error) {
	rows, err := s.pool.Query(ctx,
		invitationSelect+`
		 WHERE si.invitee_user_id = $1
		   AND si.status = 'pending'
		   AND si.expires_at > now()
		 ORDER BY si.created_at DESC, si.id`,
		inviteeID,
	)
	if err != nil {
		return nil, fmt.Errorf("list invitation inbox: %w", err)
	}
	return collectInvitations(rows)
}

// AcceptInvitation creates the membership with the offered role and marks the
// invitation accepted atomically.
func (s *Service) AcceptInvitation(ctx context.Context, inviteeID, invitationID uuid.UUID) (Member, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Member{}, fmt.Errorf("begin accept invitation transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	spaceID, err := invitationSpaceID(ctx, tx, invitationID)
	if err != nil {
		return Member{}, err
	}
	if _, err := lockSpaceRow(ctx, tx, spaceID); err != nil {
		return Member{}, err
	}
	if err := expireOverdueInvitations(ctx, tx, &spaceID); err != nil {
		return Member{}, err
	}

	var (
		inviteeUUID uuid.UUID
		role        string
		status      string
	)
	err = tx.QueryRow(ctx,
		`SELECT invitee_user_id, role, status
		 FROM space_invitations
		 WHERE id = $1 AND space_id = $2
		 FOR UPDATE`,
		invitationID, spaceID,
	).Scan(&inviteeUUID, &role, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		return Member{}, ErrNotFound
	}
	if err != nil {
		return Member{}, fmt.Errorf("load invitation for accept: %w", err)
	}
	if inviteeUUID != inviteeID {
		return Member{}, ErrNotFound
	}
	if status == "expired" {
		if err := tx.Commit(ctx); err != nil {
			return Member{}, fmt.Errorf("commit expired invitation: %w", err)
		}
		return Member{}, ErrInvitationExpired
	}
	if status != "pending" {
		return Member{}, ErrInvitationNotPending
	}

	var joinedAt time.Time
	err = tx.QueryRow(ctx,
		`INSERT INTO space_members (space_id, user_id, role)
		 VALUES ($1, $2, $3)
		 RETURNING joined_at`,
		spaceID, inviteeID, role,
	).Scan(&joinedAt)
	if err != nil {
		if isUniqueViolation(err, "space_members_pkey") {
			return Member{}, ErrAlreadyMember
		}
		return Member{}, fmt.Errorf("insert accepted membership: %w", err)
	}

	if _, err := tx.Exec(ctx,
		`UPDATE space_invitations
		 SET status = 'accepted', responded_at = now()
		 WHERE id = $1`,
		invitationID,
	); err != nil {
		return Member{}, fmt.Errorf("mark invitation accepted: %w", err)
	}

	member := Member{
		SpaceID:  spaceID,
		UserID:   inviteeID,
		Role:     role,
		JoinedAt: joinedAt.UTC(),
	}
	if err := tx.QueryRow(ctx,
		`SELECT username, display_name FROM users WHERE id = $1`,
		inviteeID,
	).Scan(&member.Username, &member.DisplayName); err != nil {
		return Member{}, fmt.Errorf("load accepted member profile: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return Member{}, fmt.Errorf("commit accept invitation: %w", err)
	}
	return member, nil
}

// DeclineInvitation marks a pending invitation declined; only the invitee may
// act on it.
func (s *Service) DeclineInvitation(ctx context.Context, inviteeID, invitationID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin decline invitation transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	spaceID, err := invitationSpaceID(ctx, tx, invitationID)
	if err != nil {
		return err
	}
	if _, err := lockSpaceRow(ctx, tx, spaceID); err != nil {
		return err
	}
	if err := expireOverdueInvitations(ctx, tx, &spaceID); err != nil {
		return err
	}

	var (
		inviteeUUID uuid.UUID
		status      string
	)
	err = tx.QueryRow(ctx,
		`SELECT invitee_user_id, status
		 FROM space_invitations
		 WHERE id = $1 AND space_id = $2
		 FOR UPDATE`,
		invitationID, spaceID,
	).Scan(&inviteeUUID, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("load invitation for decline: %w", err)
	}
	if inviteeUUID != inviteeID {
		return ErrNotFound
	}
	if status == "expired" {
		if err := tx.Commit(ctx); err != nil {
			return fmt.Errorf("commit expired invitation: %w", err)
		}
		return ErrInvitationExpired
	}
	if status != "pending" {
		return ErrInvitationNotPending
	}

	if _, err := tx.Exec(ctx,
		`UPDATE space_invitations
		 SET status = 'declined', responded_at = now()
		 WHERE id = $1`,
		invitationID,
	); err != nil {
		return fmt.Errorf("decline invitation: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit decline invitation: %w", err)
	}
	return nil
}

func (s *Service) callerRole(ctx context.Context, spaceID, userID uuid.UUID) (string, error) {
	var role string
	err := s.pool.QueryRow(ctx,
		`SELECT role FROM space_members WHERE space_id = $1 AND user_id = $2`,
		spaceID, userID,
	).Scan(&role)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", fmt.Errorf("load caller role: %w", err)
	}
	return role, nil
}

// lockSpaceAsOwner locks the space row, then verifies the caller is its owner.
// It returns the space name for response building.
func (s *Service) lockSpaceAsOwner(ctx context.Context, tx pgx.Tx, spaceID, callerID uuid.UUID) (string, error) {
	spaceName, err := lockSpaceRow(ctx, tx, spaceID)
	if err != nil {
		return "", err
	}
	role, err := lockMemberRole(ctx, tx, spaceID, callerID)
	if errors.Is(err, ErrNotFound) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", err
	}
	if role != roleOwner {
		return "", ErrForbidden
	}
	return spaceName, nil
}

func lockSpaceRow(ctx context.Context, tx pgx.Tx, spaceID uuid.UUID) (string, error) {
	var name string
	err := tx.QueryRow(ctx, `SELECT name FROM spaces WHERE id = $1 FOR UPDATE`, spaceID).Scan(&name)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", fmt.Errorf("lock space: %w", err)
	}
	return name, nil
}

func lockMemberRole(ctx context.Context, tx pgx.Tx, spaceID, userID uuid.UUID) (string, error) {
	var role string
	err := tx.QueryRow(ctx,
		`SELECT role FROM space_members WHERE space_id = $1 AND user_id = $2 FOR UPDATE`,
		spaceID, userID,
	).Scan(&role)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", fmt.Errorf("lock member: %w", err)
	}
	return role, nil
}

func loadMemberForUpdate(ctx context.Context, tx pgx.Tx, spaceID, userID uuid.UUID) (Member, string, error) {
	var (
		member Member
		role   string
	)
	err := tx.QueryRow(ctx,
		`SELECT sm.space_id, sm.user_id, u.username, u.display_name, sm.role, sm.joined_at
		 FROM space_members sm
		 JOIN users u ON u.id = sm.user_id
		 WHERE sm.space_id = $1 AND sm.user_id = $2
		 FOR UPDATE OF sm`,
		spaceID, userID,
	).Scan(&member.SpaceID, &member.UserID, &member.Username, &member.DisplayName, &role, &member.JoinedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Member{}, "", ErrNotFound
	}
	if err != nil {
		return Member{}, "", fmt.Errorf("load member: %w", err)
	}
	member.Role = role
	member.JoinedAt = member.JoinedAt.UTC()
	return member, role, nil
}

func invitationSpaceID(ctx context.Context, tx pgx.Tx, invitationID uuid.UUID) (uuid.UUID, error) {
	var spaceID uuid.UUID
	err := tx.QueryRow(ctx, `SELECT space_id FROM space_invitations WHERE id = $1`, invitationID).Scan(&spaceID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, ErrNotFound
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("find invitation space: %w", err)
	}
	return spaceID, nil
}

func expireOverdueInvitations(ctx context.Context, tx pgx.Tx, spaceID *uuid.UUID) error {
	var err error
	if spaceID != nil {
		_, err = tx.Exec(ctx,
			`UPDATE space_invitations
			 SET status = 'expired', responded_at = now()
			 WHERE space_id = $1 AND status = 'pending' AND expires_at <= now()`,
			*spaceID,
		)
	} else {
		_, err = tx.Exec(ctx,
			`UPDATE space_invitations
			 SET status = 'expired', responded_at = now()
			 WHERE status = 'pending' AND expires_at <= now()`,
		)
	}
	if err != nil {
		return fmt.Errorf("expire overdue invitations: %w", err)
	}
	return nil
}

func collectInvitations(rows pgx.Rows) ([]Invitation, error) {
	defer rows.Close()
	invitations := make([]Invitation, 0)
	for rows.Next() {
		inv, err := scanInvitation(rows)
		if err != nil {
			return nil, fmt.Errorf("scan invitation: %w", err)
		}
		invitations = append(invitations, inv)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate invitations: %w", err)
	}
	return invitations, nil
}

func scanMember(row rowScanner) (Member, error) {
	var member Member
	if err := row.Scan(&member.SpaceID, &member.UserID, &member.Username, &member.DisplayName, &member.Role, &member.JoinedAt); err != nil {
		return Member{}, err
	}
	member.JoinedAt = member.JoinedAt.UTC()
	return member, nil
}

func scanInvitation(row rowScanner) (Invitation, error) {
	var (
		inv       Invitation
		responded pgtype.Timestamptz
	)
	if err := row.Scan(
		&inv.ID, &inv.SpaceID, &inv.SpaceName,
		&inv.InviteeUserID, &inv.InviteeUsername, &inv.InviteeDisplayName,
		&inv.InviterUserID, &inv.InviterUsername, &inv.InviterDisplayName,
		&inv.Role, &inv.Status, &inv.ExpiresAt, &responded, &inv.CreatedAt,
	); err != nil {
		return Invitation{}, err
	}
	if responded.Valid {
		t := responded.Time.UTC()
		inv.RespondedAt = &t
	}
	inv.ExpiresAt = inv.ExpiresAt.UTC()
	inv.CreatedAt = inv.CreatedAt.UTC()
	return inv, nil
}

func normalizeInviteRole(raw string) (string, *validate.FieldError) {
	role := strings.ToLower(strings.TrimSpace(raw))
	if role == "" {
		return "", &validate.FieldError{Field: "role", Code: "required", Message: "role is required"}
	}
	if role != roleEditor && role != roleViewer {
		return "", &validate.FieldError{Field: "role", Code: "invalid_role", Message: "role must be editor or viewer"}
	}
	return role, nil
}

func normalizeMemberRole(raw string) (string, *validate.FieldError) {
	role := strings.ToLower(strings.TrimSpace(raw))
	if role == "" {
		return "", &validate.FieldError{Field: "role", Code: "required", Message: "role is required"}
	}
	if role != roleEditor && role != roleViewer {
		return "", &validate.FieldError{Field: "role", Code: "invalid_role", Message: "role must be editor or viewer"}
	}
	return role, nil
}

func isUniqueViolation(err error, constraint string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == constraint
}
