/** Shown on request, so that a first visit can see the tool work. */
export const EXAMPLE = {
  sources: { a: { name: 'server.old.yaml' }, b: { name: 'server.yaml' } },
  a: `# API server
server:
  host: localhost
  port: 8080
  timeout: 30s
  workers: 4

logging:
  level: debug
  format: text

database:
  url: postgres://localhost:5432/app
  pool_size: 10
  ssl: false

cache:
  driver: memory
  ttl: 60s

features:
  signup: true
  beta_search: false
  export: true

limits:
  requests_per_minute: 60
  upload_mb: 25
`,
  b: `# API server
server:
  host: 0.0.0.0
  port: 8080
  timeout: 45s
  workers: 4

logging:
  level: info
  format: json
  redact: [password, token]

database:
  url: postgres://db.internal:5432/app
  pool_size: 10
  ssl: true

cache:
  driver: memory
  ttl: 60s

features:
  signup: true
  export: true

limits:
  requests_per_minute: 60
  upload_mb: 25
`,
};
