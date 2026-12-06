CREATE INDEX products_browse ON products(published, category, updated DESC, id);
CREATE INDEX requests_browse ON requests(created DESC, id);
CREATE INDEX requests_kind_status ON requests(kind, status);
CREATE TABLE studio_versions (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  created INTEGER NOT NULL,
  actor TEXT REFERENCES users(id)
);
