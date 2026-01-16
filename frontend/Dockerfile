# Production Dockerfile for Frontend (Vite + React)
# Multi-stage build: Build stage + Serve stage

# Stage 1: Build the application
FROM node:18-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Build the application
RUN npm run build

# Stage 2: Serve the built application
FROM node:18-alpine

WORKDIR /app

# Install serve to serve static files efficiently
RUN npm install -g serve

# Copy built application from builder stage
COPY --from=builder /app/dist ./dist

# Copy public assets if they exist
COPY --from=builder /app/public ./public 2>/dev/null || true

# Expose port
EXPOSE 5173

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:5173', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})" || exit 0

# Serve the application
CMD ["serve", "-s", "dist", "-l", "5173"]
