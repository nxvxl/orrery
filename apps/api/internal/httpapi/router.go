package httpapi

import (
	"log/slog"
	"net/http"
	"net/netip"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

// Dependencies are the collaborators required to build the HTTP API.
type Dependencies struct {
	Logger         *slog.Logger
	Version        string
	AllowedOrigins []string
	Readiness      ReadinessChecker
	Auth           AuthService
	Spaces         SpaceService
	Ledger         LedgerService
	CookieSecure   bool
	TrustedProxies []netip.Prefix
	// WebUI serves the bundled single-page app for non-API paths. Nil serves
	// API routes only (development and API-only deployments).
	WebUI http.Handler
}

// NewRouter wires middleware and routes for the API.
func NewRouter(deps Dependencies) http.Handler {
	logger := deps.Logger
	if logger == nil {
		logger = slog.Default()
	}

	version := deps.Version
	if version == "" {
		version = "dev"
	}

	router := chi.NewRouter()
	router.Use(middleware.RequestID)
	router.Use(requestLogger(logger))
	router.Use(recoverer(logger))
	router.Use(cors(deps.AllowedOrigins, logger))
	router.Use(noStore)

	handlers := &handlers{
		logger:         logger,
		version:        version,
		readiness:      deps.Readiness,
		auth:           deps.Auth,
		spaces:         deps.Spaces,
		ledger:         deps.Ledger,
		limiter:        newAttemptLimiter(),
		cookieSecure:   deps.CookieSecure,
		allowedOrigins: deps.AllowedOrigins,
		trustedProxies: deps.TrustedProxies,
	}

	router.Route("/api/v1", func(r chi.Router) {
		r.Get("/health", handlers.health)
		r.Get("/ready", handlers.ready)

		r.Route("/auth", func(r chi.Router) {
			r.Post("/register", handlers.register)
			r.Post("/login", handlers.login)
			r.Post("/refresh", handlers.refresh)
			r.Post("/logout", handlers.logout)
		})

		r.Group(func(r chi.Router) {
			r.Use(handlers.requireAuth)
			r.Get("/me", handlers.me)
			r.Patch("/me", handlers.updateMe)
			r.Post("/me/password", handlers.changePassword)

			r.Get("/spaces", handlers.listSpaces)
			r.Post("/spaces", handlers.createSpace)
			r.Get("/spaces/{spaceID}", handlers.getSpace)
			r.Patch("/spaces/{spaceID}", handlers.updateSpace)
			r.Delete("/spaces/{spaceID}", handlers.deleteSpace)

			r.Get("/spaces/{spaceID}/members", handlers.listMembers)
			r.Delete("/spaces/{spaceID}/members/me", handlers.leaveSpace)
			r.Patch("/spaces/{spaceID}/members/{userID}", handlers.updateMemberRole)
			r.Delete("/spaces/{spaceID}/members/{userID}", handlers.removeMember)

			r.Get("/spaces/{spaceID}/invitations", handlers.listSpaceInvitations)
			r.Post("/spaces/{spaceID}/invitations", handlers.createInvitation)
			r.Delete("/spaces/{spaceID}/invitations/{invitationID}", handlers.revokeInvitation)
			r.Post("/spaces/{spaceID}/ownership/transfer", handlers.transferOwnership)

			r.Get("/invitations", handlers.listInbox)
			r.Post("/invitations/{invitationID}/accept", handlers.acceptInvitation)
			r.Post("/invitations/{invitationID}/decline", handlers.declineInvitation)

			r.Get("/spaces/{spaceID}/accounts", handlers.listAccounts)
			r.Post("/spaces/{spaceID}/accounts", handlers.createAccount)
			r.Get("/spaces/{spaceID}/accounts/{accountID}", handlers.getAccount)
			r.Patch("/spaces/{spaceID}/accounts/{accountID}", handlers.updateAccount)
			r.Post("/spaces/{spaceID}/accounts/{accountID}/archive", handlers.archiveAccount)
			r.Post("/spaces/{spaceID}/accounts/{accountID}/unarchive", handlers.unarchiveAccount)
			r.Delete("/spaces/{spaceID}/accounts/{accountID}", handlers.deleteAccount)

			r.Get("/spaces/{spaceID}/categories", handlers.listCategories)
			r.Post("/spaces/{spaceID}/categories", handlers.createCategory)
			r.Patch("/spaces/{spaceID}/categories/{categoryID}", handlers.updateCategory)
			r.Post("/spaces/{spaceID}/categories/{categoryID}/archive", handlers.archiveCategory)
			r.Post("/spaces/{spaceID}/categories/{categoryID}/unarchive", handlers.unarchiveCategory)
			r.Delete("/spaces/{spaceID}/categories/{categoryID}", handlers.deleteCategory)

			r.Get("/spaces/{spaceID}/transactions", handlers.listTransactions)
			r.Get("/spaces/{spaceID}/transaction-summary", handlers.summarizeTransactions)
			r.Post("/spaces/{spaceID}/transactions", handlers.createTransaction)
			r.Get("/spaces/{spaceID}/transactions/{transactionID}", handlers.getTransaction)
			r.Put("/spaces/{spaceID}/transactions/{transactionID}", handlers.updateTransaction)
			r.Delete("/spaces/{spaceID}/transactions/{transactionID}", handlers.deleteTransaction)

			r.Get("/spaces/{spaceID}/assets", handlers.listAssets)
			r.Post("/spaces/{spaceID}/assets", handlers.createAsset)
			r.Get("/spaces/{spaceID}/assets/{assetID}", handlers.getAsset)
			r.Put("/spaces/{spaceID}/assets/{assetID}", handlers.updateAsset)
			r.Delete("/spaces/{spaceID}/assets/{assetID}", handlers.deleteAsset)

			r.Get("/spaces/{spaceID}/overview", handlers.getOverview)
		})
	})

	router.NotFound(func(w http.ResponseWriter, r *http.Request) {
		if deps.WebUI != nil && !isAPIPath(r.URL.Path) {
			deps.WebUI.ServeHTTP(w, r)
			return
		}
		writeError(w, logger, http.StatusNotFound, "not_found", "the requested resource does not exist")
	})
	router.MethodNotAllowed(func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, logger, http.StatusMethodNotAllowed, "method_not_allowed", "method not allowed for this resource")
	})

	return router
}

func isAPIPath(path string) bool {
	return path == "/api" || strings.HasPrefix(path, "/api/")
}
