-- Changes made on this device while drive syncing is configured, kept until the user syncs.
-- The serialized items are the same commits used by the drive protocol; positions preserve local order.
CREATE TABLE sync_outbox (
    position INTEGER PRIMARY KEY AUTOINCREMENT,
    item TEXT NOT NULL
) STRICT;
