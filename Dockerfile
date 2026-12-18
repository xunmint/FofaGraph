# Stage 1: Build Frontend
FROM node:20-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# Stage 2: Python Runtime serving FastAPI + Static Frontend
FROM python:3.11-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    FOFAGRAPH_HOST=0.0.0.0 \
    FOFAGRAPH_PORT=8765 \
    FOFAGRAPH_DATA_DIR=/app/data

COPY requirements.txt pyproject.toml ./
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./backend/
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

ENV PYTHONPATH=/app/backend
RUN mkdir -p /app/data

EXPOSE 8765
CMD ["python", "-m", "fofagraph", "--host", "0.0.0.0", "--port", "8765"]
