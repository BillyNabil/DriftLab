// Package lab defines an experiment pair and the rules for reproducing its context.
package lab

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

const Brief = "Pesanan yang sudah dibayar tidak boleh dibatalkan otomatis."
const Original = "R-01"

var Roles = [4]string{"Product Manager", "Architect", "Developer", "QA"}
var Lanes = [2]string{"A", "B"}

// Sentence numbers are 1-based. Zero means there is no attributable sentence.
type Judgment struct {
	Status   string `json:"status"`
	Sentence int    `json:"sentence"`
	Reason   string `json:"reason"`
}
type Finding struct {
	Rule string `json:"rule"`
	Judgment
	Review *Judgment `json:"review,omitempty"`
}
type Input struct {
	System string `json:"system"`
	User   string `json:"user"`
}
type Stage struct {
	State    string    `json:"state"`
	Input    Input     `json:"input"`
	Lines    []string  `json:"lines"`
	Findings []Finding `json:"findings"`
	Error    string    `json:"error,omitempty"`
}
type Meta struct {
	ID       string `json:"id"`
	Created  int64  `json:"created"`
	Mode     string `json:"mode"`
	Model    string `json:"model"`
	State    string `json:"state"`
	Revision int    `json:"revision"`
}
type Run struct {
	Meta
	Brief  string             `json:"brief"`
	Stages map[string][]Stage `json:"stages"`
}

func NewRun(mode, model string) *Run {
	id := make([]byte, 10)
	rand.Read(id)
	r := &Run{Meta: Meta{ID: hex.EncodeToString(id), Created: time.Now().UnixMilli(), Mode: mode, Model: model, State: "running", Revision: 1}, Brief: Brief, Stages: make(map[string][]Stage)}
	for _, lane := range Lanes {
		for range Roles {
			r.Stages[lane] = append(r.Stages[lane], Stage{State: "pending", Lines: []string{}, Findings: []Finding{}})
		}
	}
	return r
}

var tasks = [4]string{
	"Uraikan kriteria penerimaan produk dari brief.",
	"Rancang aturan perilaku sistem dari kriteria penerimaan.",
	"Tulis instruksi implementasi untuk aturan yang dirancang.",
	"Tulis skenario uji dan hasil yang diharapkan.",
}

// InputFor is the only context builder for both the example and live agents.
// Evaluation output and review notes never enter the agent's messages.
func (r *Run) InputFor(lane string, index int) Input {
	m := Input{System: fmt.Sprintf("Anda adalah %s. %s Gunakan bahasa Indonesia. Kembalikan objek JSON dengan properti lines, array berisi 1 sampai 6 kalimat singkat. Tulis satu aturan atau skenario per kalimat tanpa penomoran.", Roles[index], tasks[index])}
	if index > 0 {
		m.User = "Hasil " + Roles[index-1] + "\n" + strings.Join(r.Stages[lane][index-1].Lines, "\n")
	}
	if index == 0 || lane == "B" {
		m.User = strings.TrimSpace(m.User + "\n\nBrief asli\n" + r.Brief)
	}
	return m
}

func (r *Run) updateState() {
	r.State = "done"
	for _, lane := range Lanes {
		for _, s := range r.Stages[lane] {
			if s.State == "pending" || s.State == "running" {
				r.State = "running"
				return
			}
			if s.State == "failed" {
				r.State = "failed"
			}
		}
	}
}

type Correction struct {
	Lane     string    `json:"lane"`
	Stage    int       `json:"stage"`
	Rule     string    `json:"rule"`
	Review   *Judgment `json:"review"`
	Revision int       `json:"revision"`
}

var ErrStale = errors.New("Data sudah berubah. Muat ulang sebelum menyimpan.")
var ErrReview = errors.New("Periksa tahap, status, alasan, dan nomor kalimat koreksi.")

func (r *Run) Correct(c Correction) error {
	if r.Revision != c.Revision {
		return ErrStale
	}
	if r.State == "running" || !slices.Contains(Lanes[:], c.Lane) || c.Stage < 0 || c.Stage >= len(Roles) {
		return ErrReview
	}
	s := &r.Stages[c.Lane][c.Stage]
	if s.State != "done" {
		return ErrReview
	}
	i := slices.IndexFunc(s.Findings, func(f Finding) bool { return f.Rule == c.Rule })
	if i < 0 {
		return ErrReview
	}
	if v := c.Review; v != nil {
		choices := []string{"added", "ignored", "review"}
		if c.Rule == Original {
			choices = []string{"same", "changed", "missing", "review"}
		}
		v.Reason = strings.TrimSpace(v.Reason)
		if !slices.Contains(choices, v.Status) || v.Reason == "" || utf8.RuneCountInString(v.Reason) > 500 || v.Sentence < 0 || v.Sentence > len(s.Lines) {
			return ErrReview
		}
		if (v.Status == "missing" && v.Sentence != 0) || (v.Sentence == 0 && !slices.Contains([]string{"missing", "review", "ignored"}, v.Status)) {
			return ErrReview
		}
	}
	s.Findings[i].Review = c.Review
	if c.Stage == 0 {
		for _, lane := range Lanes {
			r.Stages[lane][0].Findings[i].Review = c.Review
		}
	}
	return nil
}
