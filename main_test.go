package main

import (
	"context"
	"driftlab/internal/lab"
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestLocalHTTPWithoutKey(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	e := &lab.Engine{Store: &lab.Files{Dir: t.TempDir()}}
	errs := make(chan error, 2)
	e.LocalWorkers(ctx, errs)
	if err := e.Start(); err != nil {
		t.Fatal(err)
	}
	router := api(e)
	request := func(method, path, body string, want int) []byte {
		t.Helper()
		w := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		router.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("got %d, want %d, %s", w.Code, want, w.Body.String())
		}
		return w.Body.Bytes()
	}
	request("GET", "/", "", 200)
	request("GET", "/api/runs/not-valid", "", 404)
	request("POST", "/api/runs", `{"mode":"live"}`, 409)
	request("POST", "/api/runs", `{"mode":"other"}`, 400)
	request("PATCH", "/api/runs/contoh/review", `{"lane":"A","stage":1,"rule":"R-01","revision":1,"review":{"status":"same","sentence":1,"reason":"Periksa perubahan"}}`, 200)
	var m lab.Meta
	if err := json.Unmarshal(request("POST", "/api/runs", `{"mode":"demo"}`, 202), &m); err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(8 * time.Second)
	for m.State == "running" && time.Now().Before(deadline) {
		select {
		case err := <-errs:
			t.Fatal(err)
		case <-time.After(20 * time.Millisecond):
		}
		if err := json.Unmarshal(request("GET", "/api/runs/"+m.ID+"/progress", "", 200), &m); err != nil {
			t.Fatal(err)
		}
	}
	if m.State != "done" {
		t.Fatal("demo did not finish")
	}
	result := request("GET", "/api/runs/"+m.ID, "", 200)
	if strings.Contains(string(result), "Periksa perubahan") {
		t.Fatal("review leaked across pairs")
	}
	var list []lab.Meta
	if err := json.Unmarshal(request("GET", "/api/runs", "", 200), &list); err != nil || len(list) != 2 {
		t.Fatal("history inconsistent")
	}
}
