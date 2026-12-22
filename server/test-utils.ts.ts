import Database from 'better-sqlite3'

const schema = `
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price_kobo INTEGER NOT NULL,
  reorder_level INTEGER NOT NULL DEFAULT 0,
  stock_on_hand INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  barcode TEXT,
  unit TEXT,
  cost_kobo INTEGER DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  archived INTEGER NOT NULL DEFAULT 0,
  description TEXT,
  manufacturer TEXT,
  supplier TEXT,
  pack_size TEXT,
  image_url TEXT,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty INTEGER,
  qty_received INTEGER,
  quantity INTEGER,
  quantity_received INTEGER,
  remaining INTEGER,
  qty_remaining INTEGER,
  quantity_remaining INTEGER,
  sold INTEGER DEFAULT 0,
  qty_sold INTEGER DEFAULT 0,
  quantity_sold INTEGER DEFAULT 0,
  sold_qty INTEGER DEFAULT 0,
  reserved INTEGER DEFAULT 0,
  qty_reserved INTEGER DEFAULT 0,
  expiry_on TEXT,
  expiry_date TEXT,
  received_at TEXT DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  cost_kobo INTEGER DEFAULT 0,
  batch_no TEXT,
  note TEXT
);

CREATE TRIGGER IF NOT EXISTS batches_fill_aliases_after_insert
AFTER INSERT ON batches
BEGIN
  UPDATE batches
  SET qty = COALESCE(NEW.qty, NEW.qty_received, NEW.quantity, NEW.quantity_received, NEW.remaining, NEW.qty_remaining, NEW.quantity_remaining, 0),
      qty_received = COALESCE(NEW.qty_received, NEW.qty, NEW.quantity, NEW.quantity_received, NEW.remaining, NEW.qty_remaining, NEW.quantity_remaining, 0),
      quantity = COALESCE(NEW.quantity, NEW.qty, NEW.qty_received, NEW.quantity_received, NEW.remaining, NEW.qty_remaining, NEW.quantity_remaining, 0),
      quantity_received = COALESCE(NEW.quantity_received, NEW.qty, NEW.qty_received, NEW.quantity, NEW.remaining, NEW.qty_remaining, NEW.quantity_remaining, 0),
      remaining = COALESCE(NEW.remaining, NEW.qty_remaining, NEW.quantity_remaining, NEW.qty, NEW.qty_received, NEW.quantity, NEW.quantity_received, 0),
      qty_remaining = COALESCE(NEW.qty_remaining, NEW.remaining, NEW.quantity_remaining, NEW.qty, NEW.qty_received, NEW.quantity, NEW.quantity_received, 0),
      quantity_remaining = COALESCE(NEW.quantity_remaining, NEW.qty_remaining, NEW.remaining, NEW.qty, NEW.qty_received, NEW.quantity, NEW.quantity_received, 0)
  WHERE id = NEW.id;
END;

CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER,
  batch_id INTEGER,
  kind TEXT,
  type TEXT,
  movement_type TEXT,
  reason TEXT,
  qty INTEGER,
  quantity INTEGER,
  delta INTEGER,
  change INTEGER,
  qty_change INTEGER,
  note TEXT,
  reference TEXT,
  user_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  moved_at TEXT DEFAULT CURRENT_TIMESTAMP,
  occurred_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS stock_adjustments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER,
  batch_id INTEGER,
  kind TEXT,
  type TEXT,
  reason TEXT,
  qty INTEGER,
  quantity INTEGER,
  delta INTEGER,
  change INTEGER,
  qty_change INTEGER,
  note TEXT,
  reference TEXT,
  user_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  adjusted_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS adjustments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER,
  batch_id INTEGER,
  kind TEXT,
  type TEXT,
  reason TEXT,
  qty INTEGER,
  quantity INTEGER,
  delta INTEGER,
  change INTEGER,
  qty_change INTEGER,
  note TEXT,
  reference TEXT,
  user_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  adjusted_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER,
  batch_id INTEGER,
  kind TEXT,
  type TEXT,
  movement_type TEXT,
  reason TEXT,
  qty INTEGER,
  quantity INTEGER,
  delta INTEGER,
  change INTEGER,
  qty_change INTEGER,
  note TEXT,
  reference TEXT,
  user_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  moved_at TEXT DEFAULT CURRENT_TIMESTAMP,
  occurred_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`

export function emptyShop() {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  db.exec(schema)
  return db
}
