CREATE TABLE IF NOT EXISTS users (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 email text NOT NULL UNIQUE, phone text NOT NULL UNIQUE,
 password_hash text NOT NULL, role text NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','staff')),
 profile jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS vehicles (id text PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS bookings (
 id text PRIMARY KEY, user_id bigint NOT NULL REFERENCES users(id), car_id text NOT NULL REFERENCES vehicles(id),
 pickup_at timestamptz NOT NULL, return_at timestamptz NOT NULL CHECK(return_at > pickup_at),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','ongoing','completed','cancelled','expired')),
 expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
 payment_status text NOT NULL DEFAULT 'unpaid', delivery_status text NOT NULL DEFAULT 'waiting',
 cancel_requested boolean NOT NULL DEFAULT false, data jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bookings_schedule ON bookings(car_id,pickup_at,return_at);
CREATE INDEX IF NOT EXISTS bookings_owner ON bookings(user_id);
CREATE TABLE IF NOT EXISTS booking_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, booking_id text NOT NULL REFERENCES bookings(id),
 actor_id bigint REFERENCES users(id), action text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS payments (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, booking_id text NOT NULL REFERENCES bookings(id),
 kind text NOT NULL CHECK(kind IN ('deposit','refund')), amount bigint NOT NULL CHECK(amount>=0),
 actor_id bigint NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(booking_id,kind)
);
CREATE TABLE IF NOT EXISTS reviews (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, booking_id text NOT NULL UNIQUE REFERENCES bookings(id),
 user_id bigint NOT NULL REFERENCES users(id), car_id text NOT NULL REFERENCES vehicles(id),
 rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5), comment text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS contact_messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, data jsonb NOT NULL, handled boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS promotions(code text PRIMARY KEY, data jsonb NOT NULL);

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK(role IN ('admin','staff','customer'));
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS assigned_to bigint REFERENCES users(id);
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_kind_check;
ALTER TABLE payments ADD CONSTRAINT payments_kind_check CHECK(kind IN ('deposit','balance','refund','surcharge'));
ALTER TABLE users ALTER COLUMN phone DROP NOT NULL;
CREATE TABLE IF NOT EXISTS site_content(key text PRIMARY KEY, data jsonb NOT NULL);
ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS user_id bigint REFERENCES users(id);
CREATE INDEX IF NOT EXISTS contact_messages_owner ON contact_messages(user_id);
CREATE INDEX IF NOT EXISTS reviews_public_car ON reviews(car_id) WHERE hidden=false;
CREATE INDEX IF NOT EXISTS bookings_completed_car ON bookings(car_id) WHERE status='completed';
CREATE INDEX IF NOT EXISTS booking_events_history ON booking_events(booking_id,created_at,id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_version integer NOT NULL DEFAULT 1;
ALTER TABLE booking_events ADD COLUMN IF NOT EXISTS data jsonb NOT NULL DEFAULT '{}';

CREATE UNIQUE INDEX IF NOT EXISTS payments_one_surcharge ON payments(booking_id) WHERE kind='surcharge';

ALTER TABLE payments ALTER COLUMN amount TYPE bigint;
