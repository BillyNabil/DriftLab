package lab

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"sync/atomic"
	"testing"
)

func fixture(t *testing.T) (*Engine, *[]Job) {
	t.Helper()
	jobs := []Job{}
	e := &Engine{Store: &Files{Dir: t.TempDir()}, Publish: func(j Job) error { jobs = append(jobs, j); return nil }}
	if err := e.Start(); err != nil {
		t.Fatal(err)
	}
	return e, &jobs
}
func drain(t *testing.T, e *Engine, jobs *[]Job, id string) *Run {
	t.Helper()
	for len(*jobs) > 0 {
		j := (*jobs)[0]
		*jobs = (*jobs)[1:]
		if err := e.Process(context.Background(), j); err != nil {
			t.Fatal(err)
		}
	}
	r, err := e.Store.Load(id)
	if err != nil {
		t.Fatal(err)
	}
	return r
}

func TestQueueFailureSkipsOnlyAffectedLane(t *testing.T) {
	e, jobs := fixture(t)
	publish := e.Publish
	e.Publish = func(j Job) error {
		if j.Lane == "B" && j.Index == 2 {
			return errors.New("queue unavailable")
		}
		return publish(j)
	}
	r, err := e.Create("demo")
	if err != nil {
		t.Fatal(err)
	}
	got := drain(t, e, jobs, r.ID)
	if got.State != "failed" || got.Stages["B"][2].State != "failed" || got.Stages["B"][3].State != "skipped" || got.Stages["A"][3].State != "done" {
		t.Fatalf("invalid failure state: %+v", got.Stages)
	}
}

func TestReplayedPairAndRecovery(t *testing.T) {
	e, jobs := fixture(t)
	r, err := e.Create("demo")
	if err != nil {
		t.Fatal(err)
	}
	if len(*jobs) != 1 {
		t.Fatal("PM must be shared")
	}
	if _, err = e.claim((*jobs)[0]); err != nil {
		t.Fatal(err)
	}
	if err = e.Start(); err != nil {
		t.Fatal(err)
	}
	// Both the original delivery and the recovered one reach Process.
	got := drain(t, e, jobs, r.ID)
	if got.State != "done" || got.ID == "contoh" || !reflect.DeepEqual(got.Stages, Example().Stages) {
		t.Fatal("replay inconsistent with seed")
	}
	for i, stage := range got.Stages["A"] {
		if i == 0 {
			continue
		}
		a, b := stage.Input, got.Stages["B"][i].Input
		if a.System != b.System || strings.Contains(a.User, Brief) || !strings.HasSuffix(b.User, Brief) {
			t.Fatal("invalid context pair", i)
		}
		if !strings.HasSuffix(a.User, strings.Join(got.Stages["A"][i-1].Lines, "\n")) {
			t.Fatal("wrong handoff")
		}
	}
	if got.Stages["A"][3].Findings[0].Sentence != 0 {
		t.Error("missing must not fabricate a quotation")
	}
}

func TestLivePairUsesIsolatedConversations(t *testing.T) {
	var agents, evaluations atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Messages []struct{ Content string }
			Model    string
		}
		if json.NewDecoder(r.Body).Decode(&req) != nil || len(req.Messages) != 2 || r.Header.Get("Authorization") != "Bearer test-local" || req.Model != "mock" {
			t.Error("bad request")
			http.Error(w, "bad", 400)
			return
		}
		system, user := req.Messages[0].Content, req.Messages[1].Content
		content := `{"lines":["Hasil agen.","Batas 5 menit."]}`
		if strings.Contains(system, "evaluator independen") {
			evaluations.Add(1)
			if !strings.Contains(user, Brief) {
				t.Error("evaluator needs original brief")
			}
			rule := ""
			if strings.Contains(user, "N-01") {
				rule = "N-01"
			}
			content = `{"original":{"status":"changed","sentence":1,"quote":"Hasil agen.","reason":"Hanya catatan evaluator."},"extras":[{"rule":"` + rule + `","sentence":2,"quote":"Batas 5 menit.","reason":"Aturan baru."}]}`
		} else {
			agents.Add(1)
			if strings.Contains(user, "catatan evaluator") {
				t.Error("evaluator data leaked to agent")
			}
		}
		json.NewEncoder(w).Encode(map[string]any{"choices": []map[string]any{{"message": map[string]string{"content": content}}}})
	}))
	defer server.Close()
	e, jobs := fixture(t)
	e.Provider = &Provider{Endpoint: server.URL, Key: "test-local", Model: "mock", Client: server.Client()}
	r, err := e.Create("live")
	if err != nil {
		t.Fatal(err)
	}
	got := drain(t, e, jobs, r.ID)
	if agents.Load() != 7 || evaluations.Load() != 7 || got.State != "done" {
		t.Fatalf("calls %d/%d state %s", agents.Load(), evaluations.Load(), got.State)
	}
	for _, lane := range Lanes {
		for i, s := range got.Stages[lane] {
			if s.Findings[0].Status != "changed" || s.Findings[1].Rule != "N-01" {
				t.Fatalf("unexpected evaluation: %#v", s)
			}
			if i > 0 && strings.Contains(s.Input.User, Brief) != (lane == "B") {
				t.Error("wrong brief policy")
			}
		}
	}
}

func TestBadEvidenceIsNotAClaim(t *testing.T) {
	for _, p := range []prediction{
		{Judgment: Judgment{"same", 2, "test"}, Quote: "Valid"},
		{Judgment: Judgment{"changed", 1, "test"}, Quote: "Fabricated"},
		{Judgment: Judgment{"missing", 1, "test"}, Quote: "Valid"},
		{Judgment: Judgment{"added", 1, "test"}, Quote: "Valid"},
	} {
		if f := p.checked(Original, []string{"Valid"}); f.Status != "review" || f.Sentence != 0 {
			t.Errorf("invalid evidence accepted: %+v", f)
		}
	}
}

func TestFailedAgentAndInvalidEvaluator(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		if strings.Contains(string(body), "Anda adalah Architect") && !strings.Contains(string(body), Brief) {
			http.Error(w, "secret error", 500)
			return
		}
		if strings.Contains(string(body), "evaluator independen") {
			http.Error(w, "secret error", 503)
			return
		}
		io.WriteString(w, `{"choices":[{"message":{"content":"{\"lines\":[\"Output.\"]}"}}]}`)
	}))
	defer server.Close()
	e, jobs := fixture(t)
	e.Provider = &Provider{Endpoint: server.URL, Key: "local", Model: "mock", Client: server.Client()}
	r, err := e.Create("live")
	if err != nil {
		t.Fatal(err)
	}
	got := drain(t, e, jobs, r.ID)
	a, b := got.Stages["A"], got.Stages["B"]
	if got.State != "failed" || a[1].State != "failed" || a[3].State != "skipped" || len(a[3].Findings) != 0 || strings.Contains(a[1].Error, "secret") {
		t.Error("failure handling", a)
	}
	if b[3].State != "done" || b[3].Findings[0].Status != "review" {
		t.Error("B should finish independently", b)
	}
}
func TestReviewPersistsAndRejectsStaleWrites(t *testing.T) {
	e, _ := fixture(t)
	c := Correction{Lane: "A", Stage: 0, Rule: Original, Revision: 1, Review: &Judgment{"changed", 1, "Koreksi PM"}}
	if _, err := e.Review("contoh", c); err != nil {
		t.Fatal(err)
	}
	if _, err := e.Review("contoh", c); !errors.Is(err, ErrStale) {
		t.Fatal("stale write allowed")
	}
	if err := e.Start(); err != nil {
		t.Fatal(err)
	}
	got, err := e.Store.Load("contoh")
	if err != nil {
		t.Fatal(err)
	}
	f := got.Stages["B"][0].Findings[0]
	if f.Review == nil || f.Review.Status != "changed" || f.Status != "same" {
		t.Fatal("lost review or original", f)
	}
	c.Revision = 2
	c.Review.Sentence = 9
	if _, err = e.Review("contoh", c); !errors.Is(err, ErrReview) {
		t.Fatal("invalid line accepted")
	}
	c.Review = nil
	if _, err = e.Review("contoh", c); err != nil {
		t.Fatal(err)
	}
}
