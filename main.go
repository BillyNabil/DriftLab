package main

import (
	"context"
	"driftlab/internal/infra"
	"driftlab/internal/lab"
	_ "embed"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
)

//go:embed Demo.html
var page []byte

func api(e *lab.Engine) *gin.Engine {
	gin.SetMode(gin.ReleaseMode)
	router := gin.New()
	router.Use(gin.Recovery())
	router.GET("/", func(c *gin.Context) {
		c.Header("Cache-Control", "no-cache")
		c.Data(200, "text/html; charset=utf-8", page)
	})
	group := router.Group("/api", func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		if c.Request.Method != http.MethodGet {
			if c.ContentType() != "application/json" || c.GetHeader("Sec-Fetch-Site") == "cross-site" {
				c.AbortWithStatusJSON(415, gin.H{"error": "Kirim JSON dari aplikasi DriftLab."})
				return
			}
			c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 8192)
		}
		if id := c.Param("id"); id != "" && !lab.ValidID(id) {
			c.AbortWithStatusJSON(404, gin.H{"error": lab.ErrNotFound.Error()})
		}
	})
	group.GET("/config", func(c *gin.Context) {
		model := ""
		if e.Provider != nil {
			model = e.Provider.Model
		}
		c.JSON(200, gin.H{"live": e.Provider != nil, "model": model})
	})
	group.GET("/runs", func(c *gin.Context) {
		list, err := e.Store.List()
		respond(c, 200, list, err)
	})
	group.POST("/runs", func(c *gin.Context) {
		var in struct {
			Mode string `json:"mode"`
		}
		if c.ShouldBindJSON(&in) != nil || (in.Mode != "demo" && in.Mode != "live") {
			c.JSON(400, gin.H{"error": "Pilih demo atau live."})
			return
		}
		r, err := e.Create(in.Mode)
		respond(c, 202, r, err)
	})
	group.GET("/runs/:id", func(c *gin.Context) {
		r, err := e.Store.Load(c.Param("id"))
		respond(c, 200, r, err)
	})
	group.GET("/runs/:id/progress", func(c *gin.Context) {
		m, err := e.Store.Progress(c.Param("id"))
		respond(c, 200, m, err)
	})
	group.PATCH("/runs/:id/review", func(c *gin.Context) {
		var req lab.Correction
		if c.ShouldBindJSON(&req) != nil {
			c.JSON(400, gin.H{"error": "Koreksi tidak valid."})
			return
		}
		r, err := e.Review(c.Param("id"), req)
		respond(c, 200, r, err)
	})
	return router
}
func respond(c *gin.Context, code int, data any, err error) {
	if err == nil {
		c.JSON(code, data)
		return
	}
	switch {
	case errors.Is(err, lab.ErrNotFound):
		code = 404
	case errors.Is(err, lab.ErrReview):
		code = 422
	case errors.Is(err, lab.ErrStale), errors.Is(err, lab.ErrMode):
		code = 409
	default:
		log.Printf("penyimpanan: %v", err)
		c.JSON(500, gin.H{"error": "Data tidak dapat diakses. Periksa server DriftLab."})
		return
	}
	c.JSON(code, gin.H{"error": err.Error()})
}
func env(key, def string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return def
}

func serve() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	e := &lab.Engine{Delay: 800 * time.Millisecond}
	if key := env("DRIFTLAB_API_KEY", ""); key != "" {
		e.Provider = &lab.Provider{Key: key, Model: env("DRIFTLAB_MODEL", "gpt-4o-mini"),
			Endpoint: strings.TrimRight(env("DRIFTLAB_BASE_URL", "https://api.openai.com/v1"), "/") + "/chat/completions",
			Client:   &http.Client{Timeout: 50 * time.Second, CheckRedirect: func(req *http.Request, via []*http.Request) error { return http.ErrUseLastResponse }}}
	}
	errs := make(chan error, 4)
	switch env("DRIFTLAB_STORAGE", "local") {
	case "stack":
		stack, err := infra.Connect(os.Getenv("MYSQL_DSN"), os.Getenv("REDIS_ADDR"), os.Getenv("AMQP_URL"))
		if err != nil {
			return err
		}
		defer stack.Close()
		e.Store = stack
		e.Publish = stack.Publish
		if err = e.Start(); err != nil {
			return err
		}
		if err = stack.Workers(ctx, e, errs); err != nil {
			return err
		}
	case "local":
		e.Store = &lab.Files{Dir: env("DRIFTLAB_DATA", ".data")}
		e.LocalWorkers(ctx, errs)
		if err := e.Start(); err != nil {
			return err
		}
	default:
		return errors.New("DRIFTLAB_STORAGE harus local atau stack")
	}
	server := &http.Server{Addr: env("DRIFTLAB_ADDR", "127.0.0.1:8787"), Handler: api(e), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 30 * time.Second}
	log.Printf("DriftLab http://%s", server.Addr)
	go func() { errs <- server.ListenAndServe() }()
	select {
	case err := <-errs:
		return err
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		return server.Shutdown(shutdown)
	}
}
func main() {
	if err := serve(); err != nil {
		log.Fatal(err)
	}
}
