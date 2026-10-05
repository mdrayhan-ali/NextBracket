FROM alpine:3.21 AS sandbox

RUN apk add --no-cache python3 nodejs g++ openjdk17-jdk
CMD ["sleep", "infinity"]

FROM golang:1.24-alpine AS builder
WORKDIR /src
COPY main.go ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/code-runner main.go

FROM alpine:3.21 AS runtime
RUN apk add --no-cache ca-certificates
COPY --from=builder /out/code-runner /usr/local/bin/code-runner
EXPOSE 2000
ENTRYPOINT ["/usr/local/bin/code-runner"]
