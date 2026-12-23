package lab

import (
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
)

var idPattern = regexp.MustCompile("^(contoh|[0-9a-f]{20})$")

func ValidID(id string) bool { return idPattern.MatchString(id) }

type Files struct {
	Dir string
	mu  sync.RWMutex
}

func (f *Files) Load(id string) (*Run, error) {
	if !ValidID(id) {
		return nil, ErrNotFound
	}
	f.mu.RLock()
	defer f.mu.RUnlock()
	data, err := os.ReadFile(filepath.Join(f.Dir, id+".json"))
	if errors.Is(err, fs.ErrNotExist) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	var r Run
	if err = json.Unmarshal(data, &r); err != nil {
		return nil, err
	}
	return &r, nil
}
func (f *Files) List() ([]Meta, error) {
	entries, err := os.ReadDir(f.Dir)
	if err != nil {
		return nil, err
	}
	list := []Meta{}
	for _, file := range entries {
		id, ok := strings.CutSuffix(file.Name(), ".json")
		if !ok || !ValidID(id) {
			continue
		}
		m, err := f.Progress(id)
		if err != nil {
			return nil, err
		}
		list = append(list, m)
	}
	sort.Slice(list, func(i, j int) bool { return list[i].Created > list[j].Created })
	return list, nil
}
func (f *Files) Progress(id string) (Meta, error) {
	r, err := f.Load(id)
	if err != nil {
		return Meta{}, err
	}
	return r.Meta, nil
}
func (f *Files) Save(r *Run) error {
	if !ValidID(r.ID) {
		return ErrNotFound
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if err := os.MkdirAll(f.Dir, 0700); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(f.Dir, ".driftlab-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	err = json.NewEncoder(tmp).Encode(r)
	closeErr := tmp.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(tmp.Name(), filepath.Join(f.Dir, r.ID+".json"))
}
