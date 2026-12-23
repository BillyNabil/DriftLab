package lab

import (
	"context"
	"errors"
	"sync"
	"time"
)

var ErrNotFound = errors.New("Eksperimen tidak ditemukan.")
var ErrMode = errors.New("Mode AI belum dikonfigurasi. Pilih mode demo.")

// Implementations return independent snapshots. A single Go process coordinates
// writes. Independent lane workers release the lock before calling the model.
type Store interface {
	Load(id string) (*Run, error)
	List() ([]Meta, error)
	Save(*Run) error
	Progress(id string) (Meta, error)
}
type Job struct {
	ID    string `json:"id"`
	Lane  string `json:"lane"`
	Index int    `json:"index"`
}
type Engine struct {
	Store    Store
	Provider *Provider
	Delay    time.Duration
	Publish  func(Job) error
	mu       sync.Mutex
}

// Seed the example only once to preserve reviews, then recover interrupted
// stages. Duplicate deliveries are ignored by the claim in Process.
func (e *Engine) Start() error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if _, err := e.Store.Load("contoh"); errors.Is(err, ErrNotFound) {
		if err = e.Store.Save(Example()); err != nil {
			return err
		}
	} else if err != nil {
		return err
	}
	list, err := e.Store.List()
	if err != nil {
		return err
	}
	for _, m := range list {
		if m.State != "running" {
			continue
		}
		r, err := e.Store.Load(m.ID)
		if err != nil {
			return err
		}
		for _, lane := range Lanes {
			for i, s := range r.Stages[lane] {
				if s.State == "running" {
					r.Stages[lane][i].State = "pending"
				}
			}
		}
		if err = e.commit(r); err != nil {
			return err
		}
		if err = e.schedule(r); err != nil {
			return err
		}
	}
	return nil
}
func (e *Engine) commit(r *Run) error {
	r.updateState()
	r.Revision++
	return e.Store.Save(r)
}
func (e *Engine) Create(mode string) (*Run, error) {
	model := DemoModel
	if mode == "live" && e.Provider != nil {
		model = e.Provider.Model
	} else if mode != "demo" {
		return nil, ErrMode
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	r := NewRun(mode, model)
	if err := e.Store.Save(r); err != nil {
		return nil, err
	}
	if err := e.schedule(r); err != nil {
		return nil, err
	}
	return r, nil
}
func (e *Engine) Review(id string, c Correction) (*Run, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	r, err := e.Store.Load(id)
	if err != nil {
		return nil, err
	}
	if err = r.Correct(c); err != nil {
		return nil, err
	}
	if err = e.commit(r); err != nil {
		return nil, err
	}
	return r, nil
}

func (r *Run) finish(j Job, s Stage) {
	targets := []string{j.Lane}
	if j.Index == 0 {
		targets = Lanes[:]
	}
	for _, lane := range targets {
		r.Stages[lane][j.Index] = s
		if s.State == "failed" {
			for i := j.Index + 1; i < len(Roles); i++ {
				r.Stages[lane][i].State = "skipped"
			}
		}
	}
}

// At most one runnable stage per lane. Only the shared PM can unlock both.
func (e *Engine) schedule(r *Run) error {
	for _, lane := range Lanes {
		for i, s := range r.Stages[lane] {
			if s.State == "done" {
				continue
			}
			if s.State != "pending" || (i == 0 && lane == "B") {
				break
			}
			if err := e.enqueue(r, Job{r.ID, lane, i}); err != nil {
				return err
			}
			break
		}
	}
	return nil
}

func (e *Engine) enqueue(r *Run, j Job) error {
	if err := e.Publish(j); err != nil {
		stage := r.Stages[j.Lane][j.Index]
		stage.State = "failed"
		stage.Error = "Antrean tugas tidak tersedia. Periksa worker lalu jalankan ulang."
		r.finish(j, stage)
		return e.commit(r)
	}
	return nil
}

func (e *Engine) claim(j Job) (*Run, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if !ValidID(j.ID) || j.Index < 0 || j.Index >= len(Roles) || (j.Lane != "A" && j.Lane != "B") || (j.Index == 0 && j.Lane != "A") {
		return nil, nil
	}
	r, err := e.Store.Load(j.ID)
	if errors.Is(err, ErrNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	s := r.Stages[j.Lane][j.Index]
	if s.State != "pending" || (j.Index > 0 && r.Stages[j.Lane][j.Index-1].State != "done") {
		return nil, nil
	}
	s.State = "running"
	s.Input = r.InputFor(j.Lane, j.Index)
	r.finish(j, s)
	return r, e.commit(r)
}

func (e *Engine) Process(ctx context.Context, j Job) error {
	snapshot, err := e.claim(j)
	if err != nil || snapshot == nil {
		return err
	}
	out := e.produce(ctx, snapshot, j)
	if ctx.Err() != nil {
		return ctx.Err()
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	r, err := e.Store.Load(j.ID)
	if err != nil {
		return err
	}
	r.finish(j, out)
	if err = e.commit(r); err != nil {
		return err
	}
	if out.State == "done" && j.Index+1 < len(Roles) {
		if j.Index == 0 {
			return e.schedule(r)
		}
		return e.enqueue(r, Job{j.ID, j.Lane, j.Index + 1})
	}
	return nil
}

func (e *Engine) LocalWorkers(ctx context.Context, errs chan<- error) {
	queue := make(chan Job, 128)
	e.Publish = func(j Job) error {
		select {
		case queue <- j:
			return nil
		default:
			return errors.New("antrean penuh")
		}
	}
	for range 2 {
		go func() {
			for {
				select {
				case <-ctx.Done():
					return
				case j := <-queue:
					if err := e.Process(ctx, j); err != nil {
						errs <- err
						return
					}
				}
			}
		}()
	}
}
