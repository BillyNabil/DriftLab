// Package infra contains the adapters used by the Compose deployment.
package infra

import (
	"context"
	"database/sql"
	"driftlab/internal/lab"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	_ "github.com/go-sql-driver/mysql"
	amqp "github.com/rabbitmq/amqp091-go"
	"github.com/redis/go-redis/v9"
)

type Stack struct {
	db     *sql.DB
	cache  *redis.Client
	broker *amqp.Connection
	sender *amqp.Channel
}

const queueName = "driftlab.stage.v1"

func Connect(dsn, redisAddr, brokerURL string) (*Stack, error) {
	s := &Stack{}
	ready := false
	defer func() {
		if !ready {
			s.Close()
		}
	}()
	var err error
	s.db, err = sql.Open("mysql", dsn)
	if err != nil {
		return nil, errors.New("periksa MYSQL_DSN")
	}
	s.db.SetConnMaxLifetime(3 * time.Minute)
	s.db.SetMaxOpenConns(8)
	_, err = s.db.Exec(`CREATE TABLE IF NOT EXISTS driftlab_runs (
  id VARCHAR(24) PRIMARY KEY,
  created BIGINT NOT NULL,
  snapshot JSON NOT NULL,
  INDEX latest(created)
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
	if err != nil {
		return nil, fmt.Errorf("mysql: %w", err)
	}
	s.cache = redis.NewClient(&redis.Options{Addr: redisAddr, MaxRetries: -1, DialTimeout: time.Second})
	if err = s.cache.Ping(context.Background()).Err(); err != nil {
		return nil, fmt.Errorf("redis: %w", err)
	}
	s.broker, err = amqp.Dial(brokerURL)
	if err != nil {
		return nil, errors.New("koneksi RabbitMQ gagal, periksa AMQP_URL")
	}
	s.sender, err = s.broker.Channel()
	if err != nil {
		return nil, err
	}
	if _, err = s.sender.QueueDeclare(queueName, true, false, false, false, nil); err != nil {
		return nil, err
	}
	if err = s.sender.Confirm(false); err != nil {
		return nil, err
	}
	ready = true
	return s, nil
}
func (s *Stack) Close() {
	if s.broker != nil {
		s.broker.Close()
	}
	if s.cache != nil {
		s.cache.Close()
	}
	if s.db != nil {
		s.db.Close()
	}
}
func (s *Stack) Load(id string) (*lab.Run, error) {
	var data []byte
	err := s.db.QueryRow("SELECT snapshot FROM driftlab_runs WHERE id=?", id).Scan(&data)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, lab.ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	var r lab.Run
	if err = json.Unmarshal(data, &r); err != nil {
		return nil, err
	}
	return &r, nil
}
func (s *Stack) List() ([]lab.Meta, error) {
	rows, err := s.db.Query(`SELECT id,created,snapshot->>'$.mode',snapshot->>'$.model',snapshot->>'$.state',snapshot->>'$.revision' FROM driftlab_runs ORDER BY created DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []lab.Meta{}
	for rows.Next() {
		var m lab.Meta
		if err = rows.Scan(&m.ID, &m.Created, &m.Mode, &m.Model, &m.State, &m.Revision); err != nil {
			return nil, err
		}
		list = append(list, m)
	}
	return list, rows.Err()
}
func progressKey(id string) string { return "driftlab:progress:" + id }
func (s *Stack) Save(r *lab.Run) error {
	data, err := json.Marshal(r)
	if err != nil {
		return err
	}
	// A single row makes each complete pair (including review edits) atomic.
	_, err = s.db.Exec("INSERT INTO driftlab_runs(id,created,snapshot) VALUES(?,?,?) ON DUPLICATE KEY UPDATE snapshot=?", r.ID, r.Created, string(data), string(data))
	if err != nil {
		return err
	}
	meta, _ := json.Marshal(r.Meta)
	// The cache is advisory. A Redis outage never discards a completed stage.
	ctx, cancel := context.WithTimeout(context.Background(), 300*time.Millisecond)
	defer cancel()
	s.cache.Set(ctx, progressKey(r.ID), meta, 8*time.Second)
	return nil
}
func (s *Stack) Progress(id string) (lab.Meta, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 300*time.Millisecond)
	defer cancel()
	data, err := s.cache.Get(ctx, progressKey(id)).Bytes()
	var m lab.Meta
	if err == nil && json.Unmarshal(data, &m) == nil && m.ID == id {
		return m, nil
	}
	r, err := s.Load(id)
	if err != nil {
		return m, err
	}
	return r.Meta, nil
}

func (s *Stack) Publish(j lab.Job) error {
	body, _ := json.Marshal(j)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	confirm, err := s.sender.PublishWithDeferredConfirmWithContext(ctx, "", queueName, false, false, amqp.Publishing{
		ContentType: "application/json", DeliveryMode: amqp.Persistent, Body: body,
	})
	if err != nil {
		return err
	}
	ok, err := confirm.WaitContext(ctx)
	if err != nil {
		return err
	}
	if !ok {
		return errors.New("RabbitMQ menolak pesan")
	}
	return nil
}

func (s *Stack) Workers(ctx context.Context, e *lab.Engine, errs chan<- error) error {
	for range 2 {
		channel, err := s.broker.Channel()
		if err != nil {
			return err
		}
		if err = channel.Qos(1, 0, false); err != nil {
			return err
		}
		deliveries, err := channel.Consume(queueName, "", false, false, false, false, nil)
		if err != nil {
			return err
		}
		go func() {
			for d := range deliveries {
				var j lab.Job
				if json.Unmarshal(d.Body, &j) != nil {
					d.Reject(false)
					continue
				}
				if err := e.Process(ctx, j); err != nil {
					d.Nack(false, true)
					errs <- err
					return
				}
				if err := d.Ack(false); err != nil {
					errs <- err
					return
				}
			}
			if ctx.Err() == nil {
				errs <- errors.New("worker RabbitMQ terputus")
			}
		}()
	}
	return nil
}
