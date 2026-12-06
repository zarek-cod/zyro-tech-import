CREATE TABLE order_hold_deadlines (
  order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL,
  expired_at INTEGER
);
CREATE INDEX order_hold_due ON order_hold_deadlines(expires) WHERE expired_at IS NULL;

CREATE TABLE order_client_keys (
  order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  client_key TEXT NOT NULL
);
CREATE INDEX order_client_key_lookup ON order_client_keys(client_key);

CREATE TRIGGER check_benefit_client_key BEFORE INSERT ON order_benefits BEGIN
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM commercial_offers f WHERE f.id=NEW.offer_id AND json_extract(f.config,'$.perPhone') IS NOT NULL AND (
      NOT EXISTS (SELECT 1 FROM order_client_keys WHERE order_id=NEW.order_id) OR
      json_extract(f.config,'$.perPhone') <= (SELECT count(*) FROM order_benefits b JOIN order_client_keys k ON k.order_id=b.order_id
        WHERE b.offer_id=f.id AND b.released_at IS NULL AND k.client_key=(SELECT client_key FROM order_client_keys WHERE order_id=NEW.order_id))
    )
  ) THEN RAISE(ABORT,'BENEFIT_CHANGED') END;
END;

CREATE TRIGGER track_expired_order AFTER UPDATE OF status ON requests
WHEN NEW.kind='order' AND NEW.status='cancelled' AND OLD.status='received'
  AND EXISTS (SELECT 1 FROM order_hold_deadlines h WHERE h.order_id=NEW.id AND h.expires<=NEW.updated AND h.expired_at IS NULL)
BEGIN
  UPDATE order_hold_deadlines SET expired_at=NEW.updated WHERE order_id=NEW.id;
  INSERT INTO audit(actor,event,target,created) VALUES (NULL,'order.hold_expired',NEW.id,NEW.updated);
END;

CREATE TRIGGER check_order_catalog_revision BEFORE INSERT ON order_items
WHEN json_extract(NEW.snapshot,'$.productRevision') IS NOT NULL BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM products p JOIN variants v ON v.product_id=p.id
    WHERE v.id=NEW.variant_id AND p.revision=json_extract(NEW.snapshot,'$.productRevision'))
    THEN RAISE(ABORT,'STOCK_OR_PRICE_CHANGED') END;
END;
