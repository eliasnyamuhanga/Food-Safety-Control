# Food Safety Control - common developer and operator commands.
SHELL := /bin/bash
PYTHON := .venv/bin/python

.PHONY: help start start-reset install build test lint check docker-up docker-down docker-logs clean

help:
	@echo "Food Safety Control"
	@echo ""
	@echo "  make start        One-command local app (SQLite + demo data, port 8015)"
	@echo "  make start-reset  Recreate the local demo database and start"
	@echo "  make install      Create .venv and install backend/frontend dependencies"
	@echo "  make build        Build the React app into frontend/dist"
	@echo "  make test         Run the backend test suite"
	@echo "  make lint         Run ruff"
	@echo "  make check        Run lint and tests"
	@echo "  make docker-up    Build and start PostgreSQL + app with Docker Compose"
	@echo "  make docker-down  Stop Docker Compose services"
	@echo "  make docker-logs  Follow application logs"
	@echo "  make clean        Remove local caches and build output"

start:
	./start.sh

start-reset:
	./start.sh --reset

install:
	python3 -m venv .venv
	$(PYTHON) -m pip install --upgrade pip
	$(PYTHON) -m pip install -r requirements.txt -r requirements-dev.txt
	cd frontend && npm ci --no-audit --no-fund

build:
	cd frontend && npm run build

test:
	$(PYTHON) -m pytest -q

lint:
	$(PYTHON) -m ruff check app tests

check: lint test

docker-up:
	docker compose up --build -d

docker-down:
	docker compose down

docker-logs:
	docker compose logs -f app

clean:
	rm -rf .pytest_cache .ruff_cache htmlcov .coverage
	find . -path ./frontend/node_modules -prune -o -name '__pycache__' -type d -exec rm -rf {} +
	rm -rf frontend/dist
