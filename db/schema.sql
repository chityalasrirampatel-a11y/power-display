-- Shared storage for every smart meter (Postgres).
-- The bill lookup reads these tables; the ESP32 upload endpoint writes to readings.

CREATE TABLE IF NOT EXISTS meters (
  id                 text PRIMARY KEY CHECK (id ~ '^[A-Z0-9-]{4,24}$'),
  owner_name         text NOT NULL,
  area               text NOT NULL DEFAULT '',
  sanctioned_load_kw double precision NOT NULL DEFAULT 1 CHECK (sanctioned_load_kw > 0),
  -- Must match the billing day set in the meter's firmware.
  cycle_start_day    smallint NOT NULL DEFAULT 1 CHECK (cycle_start_day BETWEEN 1 AND 28),
  -- Hash of the secret the device sends with each reading. Never store the secret itself.
  device_secret_hash text,
  -- Hash of the key the owner types to see live power and daily use.
  view_key_hash      text,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS readings (
  meter_id       text NOT NULL REFERENCES meters (id),
  reading_at     timestamptz NOT NULL,
  cumulative_kwh double precision NOT NULL CHECK (cumulative_kwh >= 0),
  watts          double precision,
  volts          double precision,
  amps           double precision,
  power_factor   double precision,
  -- A reading that is sent twice is stored once.
  PRIMARY KEY (meter_id, reading_at)
);

-- Only payments that the payment provider has confirmed belong here.
CREATE TABLE IF NOT EXISTS payments (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  meter_id     text NOT NULL REFERENCES meters (id),
  amount_inr   numeric(10, 2) NOT NULL CHECK (amount_inr > 0),
  provider_ref text NOT NULL UNIQUE,
  paid_at      timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS payments_meter_paid_at ON payments (meter_id, paid_at);
