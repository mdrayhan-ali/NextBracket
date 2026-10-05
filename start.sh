#!/bin/bash

echo "=========================================="
echo "🚀 Starting NextBracket Platform..."
echo "=========================================="
echo ""

# 1. Start Docker Containers
echo "⚙️  Starting Docker containers (Caddy, Postgres, Backend, AI Service)..."
docker-compose -f docker-compose.dev.yml up -d --build

echo ""
echo "✅ Services are successfully running on:"
echo "   🌐 Frontend Web:  http://localhost:8765"
echo "   🔗 Backend API:   http://localhost:8765/v1"
echo "   📧 Mailpit OTP:   http://localhost:8025"
echo "   🗄️  PostgreSQL:   (Internal Network)"
echo "   🔴 Redis:         (Internal Network)"
echo "=========================================="
echo ""

echo "🔗 Opening Frontend URL in your browser..."
sleep 2
open "http://localhost:8765/home.html" 2>/dev/null || true

echo "📂 The server is running in the background."
echo "You can view logs with: docker logs nextbracket-local-demo-backend-1 -f"
