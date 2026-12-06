CREATE TABLE seasonal_campaigns (
  id TEXT PRIMARY KEY, theme TEXT NOT NULL CHECK(theme IN ('generic','christmas')),
  status TEXT NOT NULL CHECK(status IN ('draft','published','paused','archived')),
  starts INTEGER NOT NULL, ends INTEGER NOT NULL CHECK(ends>starts), revision INTEGER NOT NULL CHECK(revision>0),
  content TEXT NOT NULL CHECK(json_valid(content)), updated INTEGER NOT NULL
);
CREATE INDEX seasonal_campaign_window ON seasonal_campaigns(theme,status,starts,ends);

CREATE TABLE commercial_offers (
  id TEXT PRIMARY KEY, code TEXT UNIQUE COLLATE NOCASE, kind TEXT NOT NULL CHECK(kind IN ('coupon','discount','flash','bundle')),
  campaign_id TEXT REFERENCES seasonal_campaigns(id), status TEXT NOT NULL CHECK(status IN ('draft','published','paused','archived')),
  starts INTEGER, ends INTEGER CHECK(ends IS NULL OR starts IS NULL OR ends>starts), revision INTEGER NOT NULL CHECK(revision>0),
  config TEXT NOT NULL CHECK(json_valid(config)), updated INTEGER NOT NULL,
  CHECK((kind='coupon' AND code IS NOT NULL) OR (kind<>'coupon' AND code IS NULL))
);
CREATE INDEX commercial_offer_window ON commercial_offers(status,starts,ends,campaign_id);
CREATE TABLE commercial_history (
  kind TEXT NOT NULL CHECK(kind IN ('campaign','offer')), entity_id TEXT NOT NULL, revision INTEGER NOT NULL,
  snapshot TEXT NOT NULL CHECK(json_valid(snapshot)), actor TEXT REFERENCES users(id), created INTEGER NOT NULL,
  PRIMARY KEY(kind,entity_id,revision)
);

CREATE TABLE order_benefits (
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, offer_id TEXT NOT NULL REFERENCES commercial_offers(id),
  revision INTEGER NOT NULL, campaign_revision INTEGER, amount INTEGER NOT NULL CHECK(amount>0),
  units INTEGER NOT NULL CHECK(units>0), redeemed_at INTEGER NOT NULL, released_at INTEGER,
  snapshot TEXT NOT NULL CHECK(json_valid(snapshot)), PRIMARY KEY(order_id,offer_id)
);
CREATE INDEX benefit_usage ON order_benefits(offer_id,redeemed_at) WHERE released_at IS NULL;
CREATE INDEX request_order_phone ON requests(phone) WHERE kind='order';

CREATE TABLE demo_commercial_clock (
  id INTEGER PRIMARY KEY CHECK(id=1), instant INTEGER NOT NULL CHECK(instant>0)
);
CREATE VIEW commercial_clock AS SELECT coalesce((SELECT instant FROM demo_commercial_clock WHERE id=1),
  CAST(unixepoch('subsec')*1000 AS INTEGER)) AS instant;

CREATE TRIGGER commercial_code_new BEFORE INSERT ON commercial_offers WHEN NEW.code IS NOT NULL BEGIN
  SELECT CASE WHEN EXISTS (SELECT 1 FROM promotions WHERE code=NEW.code) THEN RAISE(ABORT,'CODE_TAKEN') END;
END;
CREATE TRIGGER commercial_code_edit BEFORE UPDATE OF code ON commercial_offers WHEN NEW.code IS NOT NULL BEGIN
  SELECT CASE WHEN EXISTS (SELECT 1 FROM promotions WHERE code=NEW.code) THEN RAISE(ABORT,'CODE_TAKEN') END;
END;
CREATE TRIGGER legacy_code_conflict BEFORE INSERT ON promotions BEGIN
  SELECT CASE WHEN EXISTS (SELECT 1 FROM commercial_offers WHERE code=NEW.code) THEN RAISE(ABORT,'CODE_TAKEN') END;
END;

CREATE TRIGGER check_benefit_at_order BEFORE INSERT ON order_benefits BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM commercial_offers f CROSS JOIN commercial_clock t
    LEFT JOIN seasonal_campaigns c ON c.id=f.campaign_id
    WHERE f.id=NEW.offer_id AND f.revision=NEW.revision AND f.status='published'
      AND (f.starts IS NULL OR f.starts<=t.instant) AND (f.ends IS NULL OR f.ends>t.instant)
      AND (f.campaign_id IS NULL OR (c.revision=NEW.campaign_revision AND c.status='published' AND c.starts<=t.instant AND c.ends>t.instant))
      AND (json_array_length(f.config,'$.days')=0 OR CAST(strftime('%w',t.instant/1000.0,'unixepoch','-5 hours') AS INTEGER)
        IN (SELECT value FROM json_each(f.config,'$.days')))
      AND (json_extract(f.config,'$.dailyFrom') IS NULL OR
        (CAST(strftime('%H',t.instant/1000.0,'unixepoch','-5 hours') AS INTEGER)*60+CAST(strftime('%M',t.instant/1000.0,'unixepoch','-5 hours') AS INTEGER))
        BETWEEN json_extract(f.config,'$.dailyFrom') AND json_extract(f.config,'$.dailyUntil')-1)
      AND (json_extract(f.config,'$.limit') IS NULL OR json_extract(f.config,'$.limit')>(SELECT count(*) FROM order_benefits b WHERE b.offer_id=f.id AND b.released_at IS NULL))
      AND (json_extract(f.config,'$.perPhone') IS NULL OR json_extract(f.config,'$.perPhone')>(SELECT count(*) FROM order_benefits b
        JOIN requests r ON r.id=b.order_id WHERE b.offer_id=f.id AND b.released_at IS NULL AND r.phone=(SELECT phone FROM requests WHERE id=NEW.order_id)))
      AND (json_extract(f.config,'$.unitLimit') IS NULL OR json_extract(f.config,'$.unitLimit')>=NEW.units+
        coalesce((SELECT sum(units) FROM order_benefits b WHERE b.offer_id=f.id AND b.released_at IS NULL),0))
      AND (json_extract(f.config,'$.budget') IS NULL OR json_extract(f.config,'$.budget')>=NEW.amount+
        coalesce((SELECT sum(amount) FROM order_benefits b WHERE b.offer_id=f.id AND b.released_at IS NULL),0))
      AND (json_extract(f.config,'$.periodLimit') IS NULL OR json_extract(f.config,'$.periodLimit')>(SELECT count(*) FROM order_benefits b
        WHERE b.offer_id=f.id AND b.released_at IS NULL AND (b.redeemed_at-18000000)/86400000=(t.instant-18000000)/86400000))
  ) THEN RAISE(ABORT,'BENEFIT_CHANGED') END;
END;

CREATE TRIGGER release_cancelled_benefits AFTER UPDATE OF status ON requests
WHEN NEW.kind='order' AND NEW.status='cancelled' AND OLD.status<>'cancelled' BEGIN
  UPDATE order_benefits SET released_at=NEW.updated WHERE order_id=NEW.id AND released_at IS NULL;
END;
