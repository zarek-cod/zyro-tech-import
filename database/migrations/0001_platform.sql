CREATE TABLE users (
  id TEXT PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE, email TEXT COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('owner','operator')),
  must_change INTEGER NOT NULL DEFAULT 1, auth_version INTEGER NOT NULL DEFAULT 0,
  totp TEXT, totp_pending TEXT, totp_until INTEGER, totp_step INTEGER NOT NULL DEFAULT -1
);
CREATE TABLE sessions (
  token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version INTEGER NOT NULL, expires INTEGER NOT NULL, created INTEGER NOT NULL, agent TEXT NOT NULL
);
CREATE INDEX session_user ON sessions(user_id, expires);
CREATE TABLE audit (
  id INTEGER PRIMARY KEY, actor TEXT REFERENCES users(id), event TEXT NOT NULL, target TEXT, created INTEGER NOT NULL
);
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, window INTEGER NOT NULL, count INTEGER NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE);
INSERT INTO categories VALUES ('celulares','Celulares'), ('accesorios','Accesorios');
CREATE TABLE brands (id TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE);
CREATE TABLE models (id TEXT PRIMARY KEY, brand_id TEXT NOT NULL REFERENCES brands(id), name TEXT NOT NULL COLLATE NOCASE, UNIQUE(brand_id,name));
CREATE TABLE products (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT REFERENCES categories(id), brand TEXT REFERENCES brands(id),
  model TEXT REFERENCES models(id), description TEXT NOT NULL, warranty TEXT NOT NULL, specifications TEXT NOT NULL,
  compatibility TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE variants (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id), sku TEXT NOT NULL COLLATE NOCASE UNIQUE,
  capacity TEXT NOT NULL, color TEXT NOT NULL, condition TEXT NOT NULL CHECK(condition IN ('new','used','refurbished')),
  price INTEGER NOT NULL CHECK(price >= 0), sale INTEGER CHECK(sale >= 0 AND sale < price), sale_until TEXT,
  stock INTEGER NOT NULL CHECK(stock >= 0), battery INTEGER CHECK(battery BETWEEN 0 AND 100), active INTEGER NOT NULL DEFAULT 1
);
CREATE TRIGGER product_revision BEFORE UPDATE ON products WHEN NEW.revision != OLD.revision + 1 BEGIN
  SELECT RAISE(ABORT,'PRODUCT_CHANGED');
END;
CREATE INDEX variants_product ON variants(product_id, active);
CREATE TABLE requests (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL,
  device_brand TEXT NOT NULL, device_model TEXT NOT NULL, issue TEXT NOT NULL, description TEXT NOT NULL,
  consent INTEGER NOT NULL, opted_in INTEGER NOT NULL, preference_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'received', created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE INDEX requests_status ON requests(status, updated);
CREATE TABLE submission_keys (
  key TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  created INTEGER NOT NULL
);
CREATE TABLE duplicate_submissions (
  fingerprint TEXT NOT NULL, window INTEGER NOT NULL, PRIMARY KEY(fingerprint,window)
);
CREATE TABLE media (
  id TEXT PRIMARY KEY, request_id TEXT REFERENCES requests(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES products(id), owner TEXT REFERENCES users(id), type TEXT NOT NULL, created INTEGER NOT NULL,
  CHECK(request_id IS NULL OR (product_id IS NULL AND owner IS NULL))
);
CREATE INDEX media_product ON media(product_id);
CREATE INDEX media_request ON media(request_id);
CREATE TABLE promotions (
  code TEXT PRIMARY KEY, percent INTEGER NOT NULL CHECK(percent BETWEEN 1 AND 90),
  starts INTEGER NOT NULL, ends INTEGER NOT NULL CHECK(ends > starts), active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE orders (
  id TEXT PRIMARY KEY REFERENCES requests(id) ON DELETE CASCADE, total INTEGER NOT NULL CHECK(total >= 0),
  discount INTEGER NOT NULL CHECK(discount >= 0), coupon TEXT REFERENCES promotions(code),
  percent INTEGER NOT NULL, created INTEGER NOT NULL
);
CREATE TRIGGER valid_coupon BEFORE INSERT ON orders WHEN NEW.coupon IS NOT NULL BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM promotions WHERE code=NEW.coupon AND active=1 AND percent=NEW.percent
    AND starts<=NEW.created AND ends>NEW.created) THEN RAISE(ABORT,'COUPON_CHANGED') END;
END;
CREATE TABLE order_items (
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, variant_id TEXT NOT NULL REFERENCES variants(id),
  quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 20), price INTEGER NOT NULL CHECK(price >= 0), snapshot TEXT NOT NULL,
  PRIMARY KEY(order_id,variant_id)
);
CREATE TRIGGER reserve_stock BEFORE INSERT ON order_items BEGIN
  UPDATE variants SET stock = stock - NEW.quantity
  WHERE id = NEW.variant_id AND active = 1 AND stock >= NEW.quantity
    AND EXISTS (SELECT 1 FROM products WHERE id = product_id AND published = 1)
    AND NEW.price = CASE WHEN sale_until > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') THEN coalesce(sale,price) ELSE price END;
  SELECT CASE WHEN changes() != 1 THEN RAISE(ABORT,'STOCK_OR_PRICE_CHANGED') END;
END;
CREATE TRIGGER restore_cancelled_stock AFTER UPDATE OF status ON requests
WHEN NEW.kind = 'order' AND NEW.status = 'cancelled' AND OLD.status != 'cancelled' BEGIN
  UPDATE variants SET stock = stock + (SELECT quantity FROM order_items WHERE order_id = NEW.id AND variant_id = variants.id)
  WHERE id IN (SELECT variant_id FROM order_items WHERE order_id = NEW.id);
END;
CREATE TABLE outbox (
  key TEXT PRIMARY KEY, event TEXT NOT NULL, audience TEXT NOT NULL CHECK(audience IN ('admin','customer')),
  request_id TEXT REFERENCES requests(id) ON DELETE CASCADE, reference TEXT NOT NULL, created INTEGER NOT NULL,
  next_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, last_attempt INTEGER, recipient TEXT,
  status TEXT NOT NULL DEFAULT 'queued', provider_id TEXT UNIQUE, status_at INTEGER NOT NULL DEFAULT 0, error TEXT
);
CREATE INDEX outbox_ready ON outbox(status,next_at);
CREATE INDEX outbox_recipient ON outbox(recipient,last_attempt);
CREATE TABLE delivery_receipts (
  id TEXT NOT NULL, status TEXT NOT NULL, time INTEGER NOT NULL, PRIMARY KEY(id,status,time)
);
