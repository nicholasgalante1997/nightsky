FROM rust:1.88-slim AS builder
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY src ./src
COPY migrations ./migrations
RUN cargo build --release && strip target/release/monologue-casts

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y ca-certificates curl sqlite3 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /app/target/release/monologue-casts .
COPY migrations ./migrations
ENV MONOLOGUE_CASTS_HOST=0.0.0.0
EXPOSE 4242
CMD ["./monologue-casts"]
