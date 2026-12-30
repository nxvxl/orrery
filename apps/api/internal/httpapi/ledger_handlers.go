package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/google/uuid"

	"github.com/nxvxl/orrery/apps/api/internal/auth"
	"github.com/nxvxl/orrery/apps/api/internal/space"
	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

// LedgerService is the account, category, and transaction behavior required by
// ledger handlers.
type LedgerService interface {
	ListAccounts(ctx context.Context, callerID, spaceID uuid.UUID, includeArchived bool) (space.AccountListResponse, error)
	CreateAccount(ctx context.Context, callerID, spaceID uuid.UUID, input space.AccountInput) (space.Account, error)
	GetAccount(ctx context.Context, callerID, spaceID, accountID uuid.UUID) (space.Account, error)
	UpdateAccount(ctx context.Context, callerID, spaceID, accountID uuid.UUID, input space.UpdateAccountInput) (space.Account, error)
	SetAccountArchived(ctx context.Context, callerID, spaceID, accountID uuid.UUID, archived bool) (space.Account, error)
	DeleteAccount(ctx context.Context, callerID, spaceID, accountID uuid.UUID) error

	ListCategories(ctx context.Context, callerID, spaceID uuid.UUID, includeArchived bool) ([]space.Category, error)
	CreateCategory(ctx context.Context, callerID, spaceID uuid.UUID, input space.CategoryInput) (space.Category, error)
	UpdateCategory(ctx context.Context, callerID, spaceID, categoryID uuid.UUID, input space.UpdateCategoryInput) (space.Category, error)
	SetCategoryArchived(ctx context.Context, callerID, spaceID, categoryID uuid.UUID, archived bool) (space.Category, error)
	DeleteCategory(ctx context.Context, callerID, spaceID, categoryID uuid.UUID, reassignTo *uuid.UUID) error

	CreateTransaction(ctx context.Context, callerID, spaceID uuid.UUID, input space.TransactionInput, idempotencyKey string) (space.CreateTransactionResult, error)
	GetTransaction(ctx context.Context, callerID, spaceID, transactionID uuid.UUID) (space.Transaction, error)
	UpdateTransaction(ctx context.Context, callerID, spaceID, transactionID uuid.UUID, input space.TransactionInput) (space.Transaction, error)
	DeleteTransaction(ctx context.Context, callerID, spaceID, transactionID uuid.UUID) error
	ListTransactions(ctx context.Context, callerID, spaceID uuid.UUID, filter space.ListTransactionsFilter) (space.TransactionListResponse, error)
	SummarizeTransactions(ctx context.Context, callerID, spaceID uuid.UUID, filter space.ListTransactionsFilter) (space.TransactionSummary, error)

	ListAssets(ctx context.Context, callerID, spaceID uuid.UUID) (space.AssetListResponse, error)
	GetAsset(ctx context.Context, callerID, spaceID, assetID uuid.UUID) (space.Asset, error)
	CreateAsset(ctx context.Context, callerID, spaceID uuid.UUID, input space.AssetInput) (space.Asset, error)
	UpdateAsset(ctx context.Context, callerID, spaceID, assetID uuid.UUID, input space.AssetInput) (space.Asset, error)
	DeleteAsset(ctx context.Context, callerID, spaceID, assetID uuid.UUID) error
	Overview(ctx context.Context, callerID, spaceID uuid.UUID, requestedMonth string) (space.OverviewResponse, error)
}

// --- Accounts ---

func (h *handlers) listAccounts(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "list_accounts")
	if !ok {
		return
	}
	includeArchived, fieldErr := boolQuery(r, "include_archived", true)
	if fieldErr != nil {
		h.writeSpaceError(w, "list_accounts", validate.New(*fieldErr))
		return
	}
	response, err := h.ledger.ListAccounts(r.Context(), user.ID, spaceID, includeArchived)
	if err != nil {
		h.writeSpaceError(w, "list_accounts", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, response)
}

func (h *handlers) createAccount(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "create_account")
	if !ok {
		return
	}
	var req struct {
		Name                string       `json:"name"`
		Type                string       `json:"type"`
		OpeningBalanceMinor *json.Number `json:"opening_balance_minor"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}
	opening, fieldErr := parseOptionalInt64(req.OpeningBalanceMinor, "opening_balance_minor")
	if fieldErr != nil {
		h.writeSpaceError(w, "create_account", validate.New(*fieldErr))
		return
	}
	account, err := h.ledger.CreateAccount(r.Context(), user.ID, spaceID, space.AccountInput{
		Name: req.Name, Type: req.Type, OpeningBalanceMinor: opening,
	})
	if err != nil {
		h.writeSpaceError(w, "create_account", err)
		return
	}
	writeJSON(w, h.logger, http.StatusCreated, account)
}

func (h *handlers) getAccount(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "get_account")
	if !ok {
		return
	}
	accountID, ok := uuidParam(r, "accountID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	account, err := h.ledger.GetAccount(r.Context(), user.ID, spaceID, accountID)
	if err != nil {
		h.writeSpaceError(w, "get_account", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, account)
}

func (h *handlers) updateAccount(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "update_account")
	if !ok {
		return
	}
	accountID, ok := uuidParam(r, "accountID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	var req struct {
		Name                *string      `json:"name"`
		Type                *string      `json:"type"`
		OpeningBalanceMinor *json.Number `json:"opening_balance_minor"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}
	opening, fieldErr := parseOptionalInt64(req.OpeningBalanceMinor, "opening_balance_minor")
	if fieldErr != nil {
		h.writeSpaceError(w, "update_account", validate.New(*fieldErr))
		return
	}
	account, err := h.ledger.UpdateAccount(r.Context(), user.ID, spaceID, accountID, space.UpdateAccountInput{
		Name: req.Name, Type: req.Type, OpeningBalanceMinor: opening,
	})
	if err != nil {
		h.writeSpaceError(w, "update_account", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, account)
}

func (h *handlers) archiveAccount(w http.ResponseWriter, r *http.Request) {
	h.setAccountArchived(w, r, true)
}

func (h *handlers) unarchiveAccount(w http.ResponseWriter, r *http.Request) {
	h.setAccountArchived(w, r, false)
}

func (h *handlers) setAccountArchived(w http.ResponseWriter, r *http.Request, archived bool) {
	user, spaceID, ok := h.ledgerScope(w, r, "archive_account")
	if !ok {
		return
	}
	accountID, ok := uuidParam(r, "accountID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	account, err := h.ledger.SetAccountArchived(r.Context(), user.ID, spaceID, accountID, archived)
	if err != nil {
		h.writeSpaceError(w, "archive_account", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, account)
}

func (h *handlers) deleteAccount(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "delete_account")
	if !ok {
		return
	}
	accountID, ok := uuidParam(r, "accountID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	if err := h.ledger.DeleteAccount(r.Context(), user.ID, spaceID, accountID); err != nil {
		h.writeSpaceError(w, "delete_account", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// --- Categories ---

func (h *handlers) listCategories(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "list_categories")
	if !ok {
		return
	}
	includeArchived, fieldErr := boolQuery(r, "include_archived", false)
	if fieldErr != nil {
		h.writeSpaceError(w, "list_categories", validate.New(*fieldErr))
		return
	}
	categories, err := h.ledger.ListCategories(r.Context(), user.ID, spaceID, includeArchived)
	if err != nil {
		h.writeSpaceError(w, "list_categories", err)
		return
	}
	if categories == nil {
		categories = []space.Category{}
	}
	writeJSON(w, h.logger, http.StatusOK, space.CategoryListResponse{Categories: categories})
}

func (h *handlers) createCategory(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "create_category")
	if !ok {
		return
	}
	var req struct {
		Name string `json:"name"`
		Kind string `json:"kind"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}
	category, err := h.ledger.CreateCategory(r.Context(), user.ID, spaceID, space.CategoryInput{Name: req.Name, Kind: req.Kind})
	if err != nil {
		h.writeSpaceError(w, "create_category", err)
		return
	}
	writeJSON(w, h.logger, http.StatusCreated, category)
}

func (h *handlers) updateCategory(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "update_category")
	if !ok {
		return
	}
	categoryID, ok := uuidParam(r, "categoryID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	var req struct {
		Name *string `json:"name"`
		Kind *string `json:"kind"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}
	category, err := h.ledger.UpdateCategory(r.Context(), user.ID, spaceID, categoryID, space.UpdateCategoryInput{Name: req.Name, Kind: req.Kind})
	if err != nil {
		h.writeSpaceError(w, "update_category", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, category)
}

func (h *handlers) archiveCategory(w http.ResponseWriter, r *http.Request) {
	h.setCategoryArchived(w, r, true)
}

func (h *handlers) unarchiveCategory(w http.ResponseWriter, r *http.Request) {
	h.setCategoryArchived(w, r, false)
}

func (h *handlers) setCategoryArchived(w http.ResponseWriter, r *http.Request, archived bool) {
	user, spaceID, ok := h.ledgerScope(w, r, "archive_category")
	if !ok {
		return
	}
	categoryID, ok := uuidParam(r, "categoryID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	category, err := h.ledger.SetCategoryArchived(r.Context(), user.ID, spaceID, categoryID, archived)
	if err != nil {
		h.writeSpaceError(w, "archive_category", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, category)
}

func (h *handlers) deleteCategory(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "delete_category")
	if !ok {
		return
	}
	categoryID, ok := uuidParam(r, "categoryID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	var reassignTo *uuid.UUID
	if raw := strings.TrimSpace(r.URL.Query().Get("reassign_to_category_id")); raw != "" {
		id, err := uuid.Parse(raw)
		if err != nil {
			h.writeSpaceError(w, "delete_category", validate.New(validate.FieldError{
				Field: "reassign_to_category_id", Code: "invalid_format", Message: "reassign_to_category_id must be a valid UUID",
			}))
			return
		}
		reassignTo = &id
	}
	if err := h.ledger.DeleteCategory(r.Context(), user.ID, spaceID, categoryID, reassignTo); err != nil {
		h.writeSpaceError(w, "delete_category", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// --- Transactions ---

type transactionBody struct {
	Type            string      `json:"type"`
	AmountMinor     json.Number `json:"amount_minor"`
	Date            string      `json:"date"`
	Note            *string     `json:"note"`
	SourceAccountID *string     `json:"source_account_id"`
	TargetAccountID *string     `json:"target_account_id"`
	CategoryID      *string     `json:"category_id"`
}

func (b transactionBody) input() (space.TransactionInput, *validate.ValidationError) {
	var fields []validate.FieldError
	var amount int64
	rawAmount := strings.TrimSpace(string(b.AmountMinor))
	if rawAmount == "" {
		fields = append(fields, validate.FieldError{Field: "amount_minor", Code: "required", Message: "amount_minor is required"})
	} else {
		parsed, err := strconv.ParseInt(rawAmount, 10, 64)
		if err != nil {
			fields = append(fields, validate.FieldError{Field: "amount_minor", Code: "invalid_integer", Message: "amount_minor must be an integer within range"})
		} else {
			amount = parsed
		}
	}

	source, sourceErr := optionalBodyUUID(b.SourceAccountID, "source_account_id")
	target, targetErr := optionalBodyUUID(b.TargetAccountID, "target_account_id")
	category, categoryErr := optionalBodyUUID(b.CategoryID, "category_id")
	for _, fieldErr := range []*validate.FieldError{sourceErr, targetErr, categoryErr} {
		if fieldErr != nil {
			fields = append(fields, *fieldErr)
		}
	}
	if len(fields) > 0 {
		return space.TransactionInput{}, validate.New(fields...)
	}
	return space.TransactionInput{
		Type: b.Type, AmountMinor: amount, Date: b.Date, Note: b.Note,
		SourceAccountID: source, TargetAccountID: target, CategoryID: category,
	}, nil
}

func (h *handlers) createTransaction(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "create_transaction")
	if !ok {
		return
	}
	var body transactionBody
	if apiErr := decodeJSON(w, r, &body); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}
	input, validationErr := body.input()
	if validationErr != nil {
		h.writeSpaceError(w, "create_transaction", validationErr)
		return
	}

	result, err := h.ledger.CreateTransaction(r.Context(), user.ID, spaceID, input, r.Header.Get("Idempotency-Key"))
	if err != nil {
		h.writeSpaceError(w, "create_transaction", err)
		return
	}
	if result.Replayed {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(result.ReplayStatus)
		_, _ = w.Write(result.ReplayBody)
		return
	}
	writeJSON(w, h.logger, http.StatusCreated, result.Transaction)
}

func (h *handlers) getTransaction(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "get_transaction")
	if !ok {
		return
	}
	transactionID, ok := uuidParam(r, "transactionID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	transaction, err := h.ledger.GetTransaction(r.Context(), user.ID, spaceID, transactionID)
	if err != nil {
		h.writeSpaceError(w, "get_transaction", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, transaction)
}

func (h *handlers) updateTransaction(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "update_transaction")
	if !ok {
		return
	}
	transactionID, ok := uuidParam(r, "transactionID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	var body transactionBody
	if apiErr := decodeJSON(w, r, &body); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}
	input, validationErr := body.input()
	if validationErr != nil {
		h.writeSpaceError(w, "update_transaction", validationErr)
		return
	}
	transaction, err := h.ledger.UpdateTransaction(r.Context(), user.ID, spaceID, transactionID, input)
	if err != nil {
		h.writeSpaceError(w, "update_transaction", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, transaction)
}

func (h *handlers) deleteTransaction(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "delete_transaction")
	if !ok {
		return
	}
	transactionID, ok := uuidParam(r, "transactionID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	if err := h.ledger.DeleteTransaction(r.Context(), user.ID, spaceID, transactionID); err != nil {
		h.writeSpaceError(w, "delete_transaction", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *handlers) summarizeTransactions(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "summarize_transactions")
	if !ok {
		return
	}
	filter, ok := h.transactionFilter(w, r, "summarize_transactions", false)
	if !ok {
		return
	}
	summary, err := h.ledger.SummarizeTransactions(r.Context(), user.ID, spaceID, filter)
	if err != nil {
		h.writeSpaceError(w, "summarize_transactions", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, summary)
}

// transactionFilter reads the query filters. limit and cursor are only read
// when paged, so unpaged endpoints ignore them.
func (h *handlers) transactionFilter(w http.ResponseWriter, r *http.Request, operation string, paged bool) (space.ListTransactionsFilter, bool) {
	query := r.URL.Query()
	filter := space.ListTransactionsFilter{
		Type:  query.Get("type"),
		From:  query.Get("from"),
		To:    query.Get("to"),
		Query: query.Get("q"),
	}
	if paged {
		filter.Cursor = query.Get("cursor")
	}

	var fields []validate.FieldError
	if accountID, fieldErr := uuidQuery(query.Get("account_id"), "account_id"); fieldErr != nil {
		fields = append(fields, *fieldErr)
	} else {
		filter.AccountID = accountID
	}
	if categoryID, fieldErr := uuidQuery(query.Get("category_id"), "category_id"); fieldErr != nil {
		fields = append(fields, *fieldErr)
	} else {
		filter.Category = categoryID
	}
	if rawLimit := strings.TrimSpace(query.Get("limit")); paged && rawLimit != "" {
		limit, err := strconv.Atoi(rawLimit)
		if err != nil || limit < 1 {
			fields = append(fields, validate.FieldError{Field: "limit", Code: "invalid_limit", Message: "limit must be an integer between 1 and 100"})
		} else {
			filter.Limit = limit
		}
	}
	if len(fields) > 0 {
		h.writeSpaceError(w, operation, validate.New(fields...))
		return space.ListTransactionsFilter{}, false
	}

	return filter, true
}

func (h *handlers) listTransactions(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "list_transactions")
	if !ok {
		return
	}
	filter, ok := h.transactionFilter(w, r, "list_transactions", true)
	if !ok {
		return
	}

	response, err := h.ledger.ListTransactions(r.Context(), user.ID, spaceID, filter)
	if err != nil {
		h.writeSpaceError(w, "list_transactions", err)
		return
	}
	if response.Transactions == nil {
		response.Transactions = []space.Transaction{}
	}
	writeJSON(w, h.logger, http.StatusOK, response)
}

// --- Assets ---

type assetBody struct {
	Name               string      `json:"name"`
	Class              string      `json:"class"`
	PurchasePriceMinor json.Number `json:"purchase_price_minor"`
	PurchaseDate       string      `json:"purchase_date"`
	Quantity           *string     `json:"quantity"`
	Unit               *string     `json:"unit"`
	SourceAccountID    *string     `json:"source_account_id"`
	Note               *string     `json:"note"`
}

func (b assetBody) input() (space.AssetInput, *validate.ValidationError) {
	var fields []validate.FieldError
	var price int64
	rawPrice := strings.TrimSpace(string(b.PurchasePriceMinor))
	if rawPrice == "" {
		fields = append(fields, validate.FieldError{Field: "purchase_price_minor", Code: "required", Message: "purchase_price_minor is required"})
	} else {
		parsed, err := strconv.ParseInt(rawPrice, 10, 64)
		if err != nil {
			fields = append(fields, validate.FieldError{Field: "purchase_price_minor", Code: "invalid_integer", Message: "purchase_price_minor must be an integer within range"})
		} else {
			price = parsed
		}
	}
	source, sourceErr := optionalBodyUUID(b.SourceAccountID, "source_account_id")
	if sourceErr != nil {
		fields = append(fields, *sourceErr)
	}
	if len(fields) > 0 {
		return space.AssetInput{}, validate.New(fields...)
	}
	return space.AssetInput{
		Name: b.Name, Class: b.Class, PurchasePriceMinor: price, PurchaseDate: b.PurchaseDate,
		Quantity: b.Quantity, Unit: b.Unit, SourceAccountID: source, Note: b.Note,
	}, nil
}

func (h *handlers) listAssets(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "list_assets")
	if !ok {
		return
	}
	response, err := h.ledger.ListAssets(r.Context(), user.ID, spaceID)
	if err != nil {
		h.writeSpaceError(w, "list_assets", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, response)
}

func (h *handlers) createAsset(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "create_asset")
	if !ok {
		return
	}
	var body assetBody
	if apiErr := decodeJSON(w, r, &body); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}
	input, validationErr := body.input()
	if validationErr != nil {
		h.writeSpaceError(w, "create_asset", validationErr)
		return
	}
	asset, err := h.ledger.CreateAsset(r.Context(), user.ID, spaceID, input)
	if err != nil {
		h.writeSpaceError(w, "create_asset", err)
		return
	}
	writeJSON(w, h.logger, http.StatusCreated, asset)
}

func (h *handlers) getAsset(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "get_asset")
	if !ok {
		return
	}
	assetID, ok := uuidParam(r, "assetID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	asset, err := h.ledger.GetAsset(r.Context(), user.ID, spaceID, assetID)
	if err != nil {
		h.writeSpaceError(w, "get_asset", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, asset)
}

func (h *handlers) updateAsset(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "update_asset")
	if !ok {
		return
	}
	assetID, ok := uuidParam(r, "assetID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	var body assetBody
	if apiErr := decodeJSON(w, r, &body); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}
	input, validationErr := body.input()
	if validationErr != nil {
		h.writeSpaceError(w, "update_asset", validationErr)
		return
	}
	asset, err := h.ledger.UpdateAsset(r.Context(), user.ID, spaceID, assetID, input)
	if err != nil {
		h.writeSpaceError(w, "update_asset", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, asset)
}

func (h *handlers) deleteAsset(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "delete_asset")
	if !ok {
		return
	}
	assetID, ok := uuidParam(r, "assetID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return
	}
	if err := h.ledger.DeleteAsset(r.Context(), user.ID, spaceID, assetID); err != nil {
		h.writeSpaceError(w, "delete_asset", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// --- Overview ---

func (h *handlers) getOverview(w http.ResponseWriter, r *http.Request) {
	user, spaceID, ok := h.ledgerScope(w, r, "overview")
	if !ok {
		return
	}
	overview, err := h.ledger.Overview(r.Context(), user.ID, spaceID, r.URL.Query().Get("month"))
	if err != nil {
		h.writeSpaceError(w, "overview", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, overview)
}

func (h *handlers) ledgerScope(w http.ResponseWriter, r *http.Request, operation string) (auth.User, uuid.UUID, bool) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, operation, auth.ErrUnauthenticated)
		return auth.User{}, uuid.Nil, false
	}
	spaceID, ok := uuidParam(r, "spaceID")
	if !ok {
		writeError(w, h.logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
		return auth.User{}, uuid.Nil, false
	}
	return user, spaceID, true
}

func boolQuery(r *http.Request, name string, defaultValue bool) (bool, *validate.FieldError) {
	raw, ok := r.URL.Query()[name]
	if !ok || len(raw) == 0 || strings.TrimSpace(raw[0]) == "" {
		return defaultValue, nil
	}
	value, err := strconv.ParseBool(strings.TrimSpace(raw[0]))
	if err != nil {
		return false, &validate.FieldError{Field: name, Code: "invalid_boolean", Message: name + " must be true or false"}
	}
	return value, nil
}

func parseOptionalInt64(raw *json.Number, field string) (*int64, *validate.FieldError) {
	if raw == nil {
		return nil, nil
	}
	value, err := strconv.ParseInt(strings.TrimSpace(string(*raw)), 10, 64)
	if err != nil {
		return nil, &validate.FieldError{Field: field, Code: "out_of_range", Message: field + " must be an integer within range"}
	}
	return &value, nil
}

func optionalBodyUUID(raw *string, field string) (*uuid.UUID, *validate.FieldError) {
	if raw == nil || strings.TrimSpace(*raw) == "" {
		return nil, nil
	}
	id, err := uuid.Parse(strings.TrimSpace(*raw))
	if err != nil {
		return nil, &validate.FieldError{Field: field, Code: "invalid_format", Message: field + " must be a valid UUID"}
	}
	return &id, nil
}

func uuidQuery(raw, field string) (*uuid.UUID, *validate.FieldError) {
	value := strings.TrimSpace(raw)
	if value == "" {
		return nil, nil
	}
	id, err := uuid.Parse(value)
	if err != nil {
		return nil, &validate.FieldError{Field: field, Code: "invalid_format", Message: field + " must be a valid UUID"}
	}
	return &id, nil
}
