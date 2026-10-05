package main

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"
)

const (
	maxSourceBytes = 10_000
	maxOutputBytes = 32_768
	maxRunTime     = 10 * time.Second
)

type executeRequest struct {
	Language string `json:"language"`
	Source   string `json:"source"`
	Timeout  int    `json:"timeoutMs"`
}

type executeResponse struct {
	Stdout   string `json:"stdout"`
	Stderr   string `json:"stderr"`
	ExitCode int    `json:"exitCode"`
	TimedOut bool   `json:"timedOut"`
}

type createResponse struct {
	ID string `json:"Id"`
}

type waitResponse struct {
	StatusCode int `json:"StatusCode"`
}

var (
	dockerClient = newDockerClient()
	slots        = make(chan struct{}, 2)
	token        = os.Getenv("CODE_RUNNER_TOKEN")
	sandboxImage = envOr("SANDBOX_IMAGE", "nextbracket/sandbox:local")
)

func main() {
	if len(token) < 32 {
		log.Fatal("CODE_RUNNER_TOKEN must contain at least 32 characters")
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		if _, err := dockerRequest(context.Background(), http.MethodGet, "/_ping", nil, ""); err != nil {
			http.Error(w, "container daemon unavailable", http.StatusServiceUnavailable)
			return
		}
		imagePath := "/images/" + strings.ReplaceAll(sandboxImage, "/", "%2F") + "/json"
		if _, err := dockerRequest(context.Background(), http.MethodGet, imagePath, nil, ""); err != nil {
			http.Error(w, "sandbox image unavailable", http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("ok"))
	})
	mux.HandleFunc("POST /v1/execute", executeHandler)
	server := &http.Server{
		Addr:              ":2000",
		Handler:           mux,
		ReadHeaderTimeout: 3 * time.Second,
		ReadTimeout:       5 * time.Second,
		WriteTimeout:      20 * time.Second,
		IdleTimeout:       30 * time.Second,
	}
	log.Printf("isolated code runner listening on :2000; sandbox image %s", sandboxImage)
	log.Fatal(server.ListenAndServe())
}

func executeHandler(w http.ResponseWriter, r *http.Request) {
	if !authorized(r) {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	if r.Header.Get("Content-Type") != "application/json" {
		http.Error(w, "application/json required", http.StatusUnsupportedMediaType)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxSourceBytes+2048)
	var request executeRequest
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&request); err != nil {
		http.Error(w, "invalid request", http.StatusBadRequest)
		return
	}
	if request.Source == "" || len([]byte(request.Source)) > maxSourceBytes {
		http.Error(w, "source must contain 1 to 10000 bytes", http.StatusBadRequest)
		return
	}

	filename, command, ok := commandFor(request.Language)
	if !ok {
		http.Error(w, "unsupported language", http.StatusBadRequest)
		return
	}
	select {
	case slots <- struct{}{}:
		defer func() { <-slots }()
	case <-r.Context().Done():
		return
	default:
		http.Error(w, "runner is busy", http.StatusServiceUnavailable)
		return
	}

	timeout := maxRunTime
	if request.Timeout > 0 && time.Duration(request.Timeout)*time.Millisecond < timeout {
		timeout = time.Duration(request.Timeout) * time.Millisecond
	}
	result, err := runSandbox(r.Context(), filename, command, []byte(request.Source), timeout)
	if err != nil {
		log.Printf("sandbox execution failed: %v", err)
		http.Error(w, "sandbox execution failed", http.StatusBadGateway)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(result)
}

func authorized(r *http.Request) bool {
	provided := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	if len(provided) != len(token) || provided == "" {
		return false
	}
	var difference byte
	for i := range token {
		difference |= token[i] ^ provided[i]
	}
	return difference == 0
}

func commandFor(language string) (string, []string, bool) {
	switch strings.ToLower(language) {
	case "python":
		return "main.py", []string{"python3", "-B", "/workspace/main.py"}, true
	case "javascript":
		return "main.js", []string{"node", "--disable-proto=throw", "/workspace/main.js"}, true
	case "java":
		return "Main.java", []string{"sh", "-c", "cd /workspace && javac Main.java && java -Xmx64m -XX:ActiveProcessorCount=1 Main"}, true
	case "cpp":
		return "main.cpp", []string{"sh", "-c", "g++ -std=c++20 -O0 -pipe /workspace/main.cpp -o /tmp/main && /tmp/main"}, true
	default:
		return "", nil, false
	}
}

func runSandbox(parent context.Context, filename string, command []string, source []byte, timeout time.Duration) (executeResponse, error) {
	ctx, cancel := context.WithTimeout(parent, timeout+3*time.Second)
	defer cancel()

	requestBody := map[string]any{
		"Image":      sandboxImage,
		"Cmd":        sandboxCommand(filename, command, string(source)),
		"User":       "65534:65534",
		"WorkingDir": "/workspace",
		"Tty":        false,
		"Env":        []string{"HOME=/tmp", "PYTHONDONTWRITEBYTECODE=1", "NO_COLOR=1"},
		"HostConfig": map[string]any{
			"NetworkMode":    "none",
			"ReadonlyRootfs": true,
			"CapDrop":        []string{"ALL"},
			"SecurityOpt":    []string{"no-new-privileges:true"},
			"Memory":         128 * 1024 * 1024,
			"NanoCpus":       1_000_000_000,
			"PidsLimit":      64,
			"Ulimits": []map[string]any{
				{"Name": "core", "Soft": 0, "Hard": 0},
				{"Name": "nofile", "Soft": 256, "Hard": 256},
			},
			"Tmpfs": map[string]string{
				"/workspace": "rw,nosuid,nodev,noexec,size=32m,uid=65534,gid=65534",
				"/tmp":       "rw,nosuid,nodev,exec,size=32m,uid=65534,gid=65534",
			},
		},
	}
	body, err := json.Marshal(requestBody)
	if err != nil {
		return executeResponse{}, err
	}
	created, err := dockerRequest(ctx, http.MethodPost, "/containers/create", body, "application/json")
	if err != nil {
		return executeResponse{}, err
	}
	var container createResponse
	if err = json.Unmarshal(created, &container); err != nil || container.ID == "" {
		return executeResponse{}, errors.New("container daemon returned an invalid container ID")
	}
	defer removeContainer(container.ID)

	if _, err = dockerRequest(ctx, http.MethodPost, "/containers/"+container.ID+"/start", nil, ""); err != nil {
		return executeResponse{}, fmt.Errorf("start sandbox: %w", err)
	}

	statusCode, timedOut := waitForContainer(ctx, container.ID)
	if timedOut {
		_, _ = dockerRequest(context.Background(), http.MethodPost, "/containers/"+container.ID+"/kill", nil, "")
		_, _ = dockerRequest(context.Background(), http.MethodPost, "/containers/"+container.ID+"/wait?condition=not-running", nil, "")
	}
	output, err := dockerRequest(context.Background(), http.MethodGet,
		"/containers/"+container.ID+"/logs?stdout=true&stderr=true", nil, "")
	if err != nil {
		return executeResponse{}, fmt.Errorf("read sandbox output: %w", err)
	}
	stdout, stderr := splitDockerLogs(output)
	return executeResponse{
		Stdout:   stdout,
		Stderr:   stderr,
		ExitCode: statusCode,
		TimedOut: timedOut,
	}, nil
}

func splitDockerLogs(payload []byte) (string, string) {
	var stdout, stderr bytes.Buffer
	remaining := maxOutputBytes
	for offset := 0; offset+8 <= len(payload) && remaining > 0; {
		stream := payload[offset]
		frameSize := int(binary.BigEndian.Uint32(payload[offset+4 : offset+8]))
		offset += 8
		available := len(payload) - offset
		if frameSize < available {
			available = frameSize
		}
		if available > remaining {
			available = remaining
		}
		switch stream {
		case 1:
			_, _ = stdout.Write(payload[offset : offset+available])
			remaining -= available
		case 2:
			_, _ = stderr.Write(payload[offset : offset+available])
			remaining -= available
		}
		offset += available
		if available < frameSize {
			break
		}
	}
	return stdout.String(), stderr.String()
}

func waitForContainer(ctx context.Context, id string) (int, bool) {
	result := make(chan struct {
		status int
		err    error
	}, 1)
	go func() {
		body, err := dockerRequest(ctx, http.MethodPost,
			"/containers/"+id+"/wait?condition=not-running", nil, "")
		if err != nil {
			result <- struct {
				status int
				err    error
			}{err: err}
			return
		}
		var response waitResponse
		err = json.Unmarshal(body, &response)
		result <- struct {
			status int
			err    error
		}{status: response.StatusCode, err: err}
	}()
	select {
	case waited := <-result:
		if waited.err != nil {
			return 125, false
		}
		return waited.status, false
	case <-ctx.Done():
		return 124, true
	}
}

func sandboxCommand(filename string, command []string, source string) []string {
	args := []string{
		"sh",
		"-c",
		`printf '%s' "$1" > "/workspace/$2"; shift 2; exec "$@"`,
		"runner",
		source,
		filename,
	}
	return append(args, command...)
}

func removeContainer(id string) {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	_, _ = dockerRequest(ctx, http.MethodDelete, "/containers/"+id+"?force=true&v=true", nil, "")
}

func dockerRequest(ctx context.Context, method, path string, body []byte, contentType string) ([]byte, error) {
	request, err := http.NewRequestWithContext(ctx, method, "http://docker"+path, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	if contentType != "" {
		request.Header.Set("Content-Type", contentType)
	}
	response, err := dockerClient.Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	payload, err := io.ReadAll(io.LimitReader(response.Body, maxOutputBytes+4096))
	if err != nil {
		return nil, err
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return nil, fmt.Errorf("container daemon returned HTTP %d: %s", response.StatusCode, strings.TrimSpace(string(payload)))
	}
	return payload, nil
}

func newDockerClient() *http.Client {
	socket := envOr("DOCKER_SOCKET", "/var/run/docker.sock")
	return &http.Client{
		Transport: &http.Transport{
			DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
				return (&net.Dialer{}).DialContext(ctx, "unix", socket)
			},
		},
		Timeout: 15 * time.Second,
	}
}

func envOr(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func init() {
	if configured := os.Getenv("MAX_CONCURRENT_RUNS"); configured != "" {
		if count, err := strconv.Atoi(configured); err == nil && count > 0 && count <= 8 {
			slots = make(chan struct{}, count)
		}
	}
}
