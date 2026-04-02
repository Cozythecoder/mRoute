#!/bin/bash
# Quick verification script for mRoute Docker setup

set -e

echo "🔍 Checking Docker..."

# Wait for Docker to be ready
until docker info >/dev/null 2>&1; do
    echo "⏳ Waiting for Docker Desktop to start..."
    sleep 3
done

echo "✅ Docker is running"

# Check if containers are running
if docker-compose ps | grep -q "mroute-api"; then
    echo "✅ mRoute API is running"

    # Test health endpoint
    echo "🧪 Testing API health..."
    if curl -s http://localhost:8787/health | grep -q "ok"; then
        echo "✅ API is healthy"
    else
        echo "⚠️  API health check failed"
    fi

    # Test providers endpoint
    echo "🧪 Testing providers endpoint..."
    curl -s http://localhost:8787/v1/providers | head -c 200
    echo ""

    echo ""
    echo "🎉 mRoute is ready!"
    echo ""
    echo "📍 Access points:"
    echo "   API:   http://localhost:8787"
    echo "   Web:   http://localhost:3000"
    echo ""
    echo "💡 Quick test:"
    echo "   curl http://localhost:8787/v1/providers"
else
    echo "❌ mRoute containers not running"
    echo "   Start with: docker-compose up -d"
    exit 1
fi
