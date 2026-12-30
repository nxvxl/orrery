package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestTransactionFilterPaging(t *testing.T) {
	h := &handlers{}
	request := func() *http.Request {
		return httptest.NewRequest(http.MethodGet, "/?q=rent&limit=abc&cursor=next", nil)
	}

	filter, ok := h.transactionFilter(httptest.NewRecorder(), request(), "test", false)
	if !ok || filter.Query != "rent" || filter.Cursor != "" || filter.Limit != 0 {
		t.Errorf("unpaged: ok = %v, filter = %+v; want paging ignored", ok, filter)
	}

	recorder := httptest.NewRecorder()
	if _, ok := h.transactionFilter(recorder, request(), "test", true); ok || recorder.Code != http.StatusUnprocessableEntity {
		t.Errorf("paged: ok = %v, status = %d; want a 422 for the bad limit", ok, recorder.Code)
	}
}
