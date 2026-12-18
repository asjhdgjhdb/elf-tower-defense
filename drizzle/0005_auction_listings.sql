CREATE TABLE auction_listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seller_id INTEGER NOT NULL,
  seller_name TEXT NOT NULL,
  item_uid TEXT NOT NULL,
  slot INTEGER NOT NULL,
  level INTEGER NOT NULL,
  start_price INTEGER NOT NULL,
  buyout_price INTEGER,
  current_bid INTEGER NOT NULL DEFAULT 0,
  bidder_id INTEGER,
  bidder_name TEXT,
  created_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL
);
