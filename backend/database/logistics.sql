-- Additive VR6 schema. Existing bookings stay on the historic workflow.
CREATE TABLE IF NOT EXISTS rental_orders (
    id text PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES users (id),
    request_key text,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (user_id, request_key)
);

ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS rental_order_id text REFERENCES rental_orders (id);

ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS logistics_enabled boolean NOT NULL DEFAULT false;

ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS dispatch_ready boolean NOT NULL DEFAULT false;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS logistics_active boolean NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS rental_order_vehicle ON bookings (rental_order_id, car_id)
WHERE
    rental_order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS logistics_contracts (
    order_id text PRIMARY KEY REFERENCES rental_orders (id),
    reference text NOT NULL UNIQUE CHECK (length(trim(reference)) > 0),
    status text NOT NULL CHECK (status IN ('DRAFT', 'PENDING', 'SIGNED', 'CANCELLED')),
    signer_id bigint REFERENCES users (id),
    signed_at timestamptz,
    CHECK ((status = 'SIGNED' AND signer_id IS NOT NULL AND signed_at IS NOT NULL) OR (status <> 'SIGNED' AND signer_id IS NULL AND signed_at IS NULL))
);

CREATE TABLE IF NOT EXISTS logistics_tasks (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id text NOT NULL REFERENCES bookings (id),
    type text NOT NULL CHECK (type IN ('DELIVERY', 'PICKUP')),
    attempt_no integer NOT NULL CHECK (attempt_no > 0),
    mode text NOT NULL CHECK (mode IN ('AT_STORE', 'AT_ADDRESS')),
    address text NOT NULL CHECK (length(trim(address)) > 0),
    depot_address text,
    contact_name text NOT NULL CHECK (length(trim(contact_name)) > 0),
    contact_phone text NOT NULL CHECK (length(trim(contact_phone)) > 0),
    scheduled_start timestamptz NOT NULL,
    scheduled_end timestamptz NOT NULL CHECK (scheduled_end > scheduled_start),
    employee_id bigint REFERENCES users (id),
    status text NOT NULL DEFAULT 'PLANNED' CHECK (status IN ('PLANNED', 'ASSIGNED', 'IN_PROGRESS', 'RECEIVED', 'COMPLETED', 'FAILED', 'CANCELLED')),
    started_at timestamptz,
    handover_at timestamptz,
    completed_at timestamptz,
    depot_condition text CHECK (depot_condition IN ('READY', 'NEEDS_INSPECTION', 'NEEDS_MAINTENANCE')),
    reason text,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (booking_id, type, attempt_no),
    CHECK (type <> 'PICKUP' OR length(trim(COALESCE(depot_address, ''))) > 0),
    CHECK (status NOT IN ('ASSIGNED', 'IN_PROGRESS', 'RECEIVED', 'COMPLETED') OR employee_id IS NOT NULL),
    CHECK (status NOT IN ('FAILED', 'CANCELLED') OR length(trim(COALESCE(reason, ''))) > 0),
    CHECK (type = 'PICKUP' OR status <> 'RECEIVED'),
    CHECK (status <> 'COMPLETED' OR type <> 'PICKUP' OR depot_condition IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS logistics_open_or_success ON logistics_tasks (booking_id, type)
WHERE
    status NOT IN ('FAILED', 'CANCELLED');

CREATE INDEX IF NOT EXISTS logistics_employee_schedule ON logistics_tasks (employee_id, scheduled_start, scheduled_end);

CREATE TABLE IF NOT EXISTS logistics_inspections (
    task_id bigint PRIMARY KEY REFERENCES logistics_tasks (id),
    odometer_km numeric(10, 1) NOT NULL CHECK (odometer_km >= 0),
    fuel_percent integer NOT NULL CHECK (fuel_percent BETWEEN 0 AND 100),
    condition_note text NOT NULL CHECK (length(trim(condition_note)) > 0),
    accessories_note text NOT NULL CHECK (length(trim(accessories_note)) > 0),
    damage_note text NOT NULL DEFAULT 'Không ghi nhận hư hỏng',
    inspected_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS logistics_photos (
    id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{32}$'),
    task_id bigint NOT NULL REFERENCES logistics_inspections (task_id),
    mime text NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
    caption text NOT NULL DEFAULT '',
    actor_id bigint NOT NULL REFERENCES users (id),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS logistics_confirmations (
    task_id bigint NOT NULL REFERENCES logistics_tasks (id),
    role text NOT NULL CHECK (role IN ('CUSTOMER', 'EMPLOYEE')),
    user_id bigint NOT NULL REFERENCES users (id),
    actor_name text NOT NULL,
    confirmed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (task_id, role)
);

CREATE TABLE IF NOT EXISTS logistics_history (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    task_id bigint NOT NULL REFERENCES logistics_tasks (id),
    old_status text,
    new_status text NOT NULL,
    actor_id bigint REFERENCES users (id),
    reason text,
    changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS logistics_return_requests (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id text NOT NULL REFERENCES bookings (id),
    scheduled_start timestamptz NOT NULL,
    scheduled_end timestamptz NOT NULL CHECK (scheduled_end > scheduled_start),
    mode text NOT NULL CHECK (mode IN ('AT_STORE', 'AT_ADDRESS')),
    address text NOT NULL CHECK (length(trim(address)) > 0),
    note text NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    resolution text,
    task_id bigint UNIQUE REFERENCES logistics_tasks (id),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    resolved_at timestamptz,
    CHECK (status <> 'APPROVED' OR task_id IS NOT NULL),
    CHECK (status <> 'REJECTED' OR length(trim(COALESCE(resolution, ''))) > 0)
);

ALTER TABLE logistics_return_requests
    ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT clock_timestamp();

-- Customer withdrawal keeps the request as history instead of deleting it.
ALTER TABLE logistics_return_requests
    DROP CONSTRAINT IF EXISTS logistics_return_requests_status_check;

ALTER TABLE logistics_return_requests
    ADD CONSTRAINT logistics_return_requests_status_check CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'));

CREATE UNIQUE INDEX IF NOT EXISTS logistics_pending_return ON logistics_return_requests (booking_id)
WHERE
    status = 'PENDING';

CREATE OR REPLACE FUNCTION vr6_guard_task ()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    b bookings;
    c logistics_contracts;
    inspection logistics_inspections;
    delivery logistics_tasks;
    emp users;
BEGIN
    PERFORM
        pg_advisory_xact_lock(7246001);
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'VR6: Không xóa công việc; hãy hủy kèm lý do.';
    END IF;
    SELECT
        * INTO b
    FROM
        bookings
    WHERE
        id = NEW.booking_id
    FOR UPDATE;
    IF NOT b.logistics_enabled THEN
        RAISE EXCEPTION 'VR6: Đơn chưa dùng quy trình giao nhận mới.';
    END IF;
    IF TG_OP = 'INSERT' THEN
        IF NEW.status NOT IN ('PLANNED', 'ASSIGNED') OR NEW.started_at IS NOT NULL OR NEW.handover_at IS NOT NULL OR NEW.completed_at IS NOT NULL THEN
            RAISE EXCEPTION 'VR6: Công việc mới phải bắt đầu từ lập lịch/phân công.';
        END IF;
    ELSE
        IF OLD.status IN ('COMPLETED', 'FAILED', 'CANCELLED') THEN
            RAISE EXCEPTION 'VR6: Công việc đã kết thúc, không sửa trực tiếp.';
        END IF;
        IF ROW (NEW.booking_id,
            NEW.type,
            NEW.attempt_no,
            NEW.created_at) IS DISTINCT FROM ROW (OLD.booking_id,
        OLD.type,
        OLD.attempt_no,
        OLD.created_at) THEN
            RAISE EXCEPTION 'VR6: Không đổi định danh công việc.';
        END IF;
        IF OLD.status IN ('IN_PROGRESS', 'RECEIVED') AND ROW (NEW.employee_id,
            NEW.scheduled_start,
            NEW.scheduled_end,
            NEW.address,
            NEW.depot_address,
            NEW.mode,
            NEW.contact_name,
            NEW.contact_phone) IS DISTINCT FROM ROW (OLD.employee_id,
        OLD.scheduled_start,
        OLD.scheduled_end,
        OLD.address,
        OLD.depot_address,
        OLD.mode,
        OLD.contact_name,
        OLD.contact_phone) THEN
            RAISE EXCEPTION 'VR6: Không đổi lịch hoặc nhân viên sau khi bắt đầu.';
        END IF;
        IF OLD.status = NEW.status AND OLD.status IN ('IN_PROGRESS', 'RECEIVED') AND NOT (OLD.status = 'IN_PROGRESS' AND NEW.receipt_condition IS DISTINCT FROM OLD.receipt_condition AND (to_jsonb (NEW) - 'receipt_condition' - 'updated_at') = (to_jsonb (OLD) - 'receipt_condition' - 'updated_at') AND NOT EXISTS (
    SELECT
        1
    FROM
        logistics_confirmations
    WHERE
        task_id = OLD.id)) THEN
            RAISE EXCEPTION 'VR6: Công việc đang thực hiện chỉ được chuyển bước hợp lệ.';
        END IF;
        IF NEW.status <> OLD.status AND NOT ((OLD.status = 'PLANNED' AND NEW.status IN ('ASSIGNED', 'CANCELLED')) OR (OLD.status = 'ASSIGNED' AND NEW.status IN ('PLANNED', 'IN_PROGRESS', 'CANCELLED')) OR (OLD.status = 'IN_PROGRESS' AND NEW.status IN ('FAILED', 'CANCELLED')) OR (OLD.status = 'IN_PROGRESS' AND NEW.status = 'COMPLETED' AND NEW.type = 'DELIVERY') OR (OLD.status = 'IN_PROGRESS' AND NEW.status = 'RECEIVED' AND NEW.type = 'PICKUP') OR (OLD.status = 'RECEIVED' AND NEW.status = 'COMPLETED' AND NEW.type = 'PICKUP')) THEN
            RAISE EXCEPTION 'VR6: Chuyển trạng thái không hợp lệ.';
        END IF;
        IF OLD.started_at IS NOT NULL AND NEW.started_at IS DISTINCT FROM OLD.started_at THEN
            RAISE EXCEPTION 'VR6: Không sửa thời điểm bắt đầu.';
        END IF;
        IF OLD.handover_at IS NOT NULL AND NEW.handover_at IS DISTINCT FROM OLD.handover_at THEN
            RAISE EXCEPTION 'VR6: Không sửa thời điểm bàn giao.';
        END IF;
    END IF;
    IF NEW.status IN ('PLANNED', 'ASSIGNED') AND (NEW.started_at IS NOT NULL OR NEW.handover_at IS NOT NULL OR NEW.completed_at IS NOT NULL) THEN
        RAISE EXCEPTION 'VR6: Công việc chưa bắt đầu không có thời điểm thực hiện.';
    END IF;
    IF NEW.status = 'PLANNED' AND NEW.employee_id IS NOT NULL THEN
        RAISE EXCEPTION 'VR6: Đã có nhân viên phải ở trạng thái phân công.';
    END IF;
    IF NEW.status = 'IN_PROGRESS' AND (NEW.handover_at IS NOT NULL OR NEW.completed_at IS NOT NULL) THEN
        RAISE EXCEPTION 'VR6: Chưa bàn giao không có thời điểm hoàn tất.';
    END IF;
    IF NEW.status IN ('FAILED', 'CANCELLED') AND (NEW.handover_at IS NOT NULL OR NEW.completed_at IS NOT NULL) THEN
        RAISE EXCEPTION 'VR6: Không hủy/thất bại sau bàn giao.';
    END IF;
    IF NEW.status = 'RECEIVED' AND NEW.completed_at IS NOT NULL THEN
        RAISE EXCEPTION 'VR6: Chưa về kho không có thời điểm hoàn tất.';
    END IF;
    IF NEW.employee_id = b.user_id THEN
        RAISE EXCEPTION 'VR6: Nhân viên giao nhận phải khác khách thuê.';
    END IF;
    IF NEW.status IN ('PLANNED', 'ASSIGNED', 'IN_PROGRESS') AND b.status IN ('cancelled', 'expired', 'completed') THEN
        RAISE EXCEPTION 'VR6: Đơn không còn hiệu lực.';
    END IF;
    IF NEW.type = 'DELIVERY' AND b.status NOT IN ('confirmed', 'ongoing') AND NEW.status NOT IN ('CANCELLED', 'FAILED') THEN
        RAISE EXCEPTION 'VR6: Chỉ lập giao xe cho đơn đã xác nhận.';
    END IF;
    IF NEW.type = 'PICKUP' THEN
        SELECT
            * INTO delivery
        FROM
            logistics_tasks
        WHERE
            booking_id = b.id
            AND type = 'DELIVERY'
            AND status = 'COMPLETED';
        IF NOT FOUND THEN
            RAISE EXCEPTION 'VR6: Chỉ thu hồi xe đã giao thành công.';
        END IF;
    END IF;
    IF NEW.employee_id IS NOT NULL AND NEW.status NOT IN ('COMPLETED', 'FAILED', 'CANCELLED') THEN
        SELECT
            * INTO emp
        FROM
            users
        WHERE
            id = NEW.employee_id;
        IF emp.role NOT IN ('staff', 'admin') OR NOT emp.logistics_active THEN
            RAISE EXCEPTION 'VR6: Nhân viên không hoạt động.';
        END IF;
        IF EXISTS (
            SELECT
                1
            FROM
                logistics_tasks t
            WHERE
                t.employee_id = NEW.employee_id
                AND t.id <> NEW.id
                AND t.status IN ('ASSIGNED', 'IN_PROGRESS', 'RECEIVED')
                AND t.scheduled_start < NEW.scheduled_end
                AND t.scheduled_end > NEW.scheduled_start) THEN
            RAISE EXCEPTION 'VR6: Lịch nhân viên bị chồng nhau.';
        END IF;
    END IF;
    IF NEW.status = 'IN_PROGRESS' THEN
        IF NEW.started_at IS NULL OR NEW.started_at > clock_timestamp() THEN
            RAISE EXCEPTION 'VR6: Thiếu thời điểm bắt đầu hợp lệ.';
        END IF;
        IF NEW.type = 'DELIVERY' THEN
            SELECT
                * INTO c
            FROM
                logistics_contracts
            WHERE
                order_id = b.rental_order_id;
            IF EXISTS (
                SELECT
                    1
                FROM
                    bookings x
                WHERE
                    x.car_id = b.car_id
                    AND x.id <> b.id
                    AND ((NOT x.logistics_enabled
                            AND x.status = 'ongoing')
                        OR EXISTS (
                            SELECT
                                1
                            FROM
                                logistics_tasks d
                            WHERE
                                d.booking_id = x.id
                                AND d.type = 'DELIVERY'
                                AND d.status IN ('IN_PROGRESS', 'COMPLETED')
                                AND NOT EXISTS (
                                    SELECT
                                        1
                                    FROM
                                        logistics_tasks p
                                    WHERE
                                        p.booking_id = x.id
                                        AND p.type = 'PICKUP'
                                        AND p.status = 'COMPLETED')))) THEN
                RAISE EXCEPTION 'VR6: Xe đang xuất giao/đang thuê/chưa về kho ở công việc khác.';
            END IF;
            IF (
                SELECT
                    availability_state
                FROM
                    vehicles
                WHERE
                    id = b.car_id) <> 'READY' THEN
                RAISE EXCEPTION 'VR6: Xe cần kiểm tra hoặc bảo dưỡng trước xuất giao.';
            END IF;
            IF b.status <> 'confirmed' OR NOT b.dispatch_ready OR b.payment_status <> 'paid' THEN
                RAISE EXCEPTION 'VR6: Đơn, xe hoặc khoản giữ chỗ chưa sẵn sàng.';
            END IF;
            IF NOT FOUND OR c.status <> 'SIGNED' OR c.signer_id <> b.user_id THEN
                RAISE EXCEPTION 'VR6: Cần hợp đồng đúng đơn đã ký bởi khách.';
            END IF;
        END IF;
    END IF;
    IF (NEW.status = 'COMPLETED' AND NEW.type = 'DELIVERY') OR NEW.status = 'RECEIVED' THEN
        SELECT
            * INTO inspection
        FROM
            logistics_inspections
        WHERE
            task_id = NEW.id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'VR6: Cần biên bản tình trạng xe.';
        END IF;
        IF NOT EXISTS (
            SELECT
                1
            FROM
                logistics_photos
            WHERE
                task_id = NEW.id) THEN
            RAISE EXCEPTION 'VR6: Biên bản cần ít nhất một ảnh.';
        END IF;
        IF (
            SELECT
                count(*)
            FROM
                logistics_confirmations
            WHERE
                task_id = NEW.id) <> 2 THEN
            RAISE EXCEPTION 'VR6: Khách và nhân viên phải cùng xác nhận.';
        END IF;
        IF NEW.type = 'PICKUP' AND inspection.odometer_km < (
            SELECT
                odometer_km
            FROM
                logistics_inspections
            WHERE
                task_id = delivery.id) THEN
            RAISE EXCEPTION 'VR6: Số km trả không được nhỏ hơn số km giao.';
        END IF;
        IF NEW.handover_at IS NULL OR NEW.handover_at < NEW.started_at OR NEW.handover_at > clock_timestamp() OR inspection.inspected_at > NEW.handover_at OR EXISTS (
            SELECT
                1
            FROM
                logistics_confirmations
            WHERE
                task_id = NEW.id AND confirmed_at > NEW.handover_at) THEN
            RAISE EXCEPTION 'VR6: Thời điểm bàn giao không hợp lệ.';
        END IF;
    END IF;
    IF NEW.status = 'COMPLETED' AND (NEW.completed_at IS NULL OR NEW.completed_at < NEW.handover_at OR NEW.completed_at > clock_timestamp()) THEN
        RAISE EXCEPTION 'VR6: Thời điểm hoàn tất không hợp lệ.';
    END IF;
    IF NEW.status IN ('FAILED', 'CANCELLED') AND EXISTS (
        SELECT
            1
        FROM
            logistics_confirmations
        WHERE
            task_id = NEW.id AND role = 'CUSTOMER') THEN
        RAISE EXCEPTION 'VR6: Khách đã xác nhận; cần giải quyết bàn giao, không hủy/thất bại.';
    END IF;
    NEW.updated_at = clock_timestamp();
    RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS vr6_task_guard ON logistics_tasks;

CREATE TRIGGER vr6_task_guard
    BEFORE INSERT OR UPDATE OR DELETE ON logistics_tasks
    FOR EACH ROW
    EXECUTE FUNCTION vr6_guard_task ();

CREATE OR REPLACE FUNCTION vr6_log_task ()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
        INSERT INTO logistics_history (task_id, old_status, new_status, actor_id, reason)
            VALUES (NEW.id, CASE WHEN TG_OP = 'INSERT' THEN
                    NULL
                ELSE
                    OLD.status
                END, NEW.status, NULLIF (current_setting('micar.actor', true), '')::bigint, NEW.reason);
    END IF;
    RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS vr6_task_log ON logistics_tasks;

CREATE TRIGGER vr6_task_log
    AFTER INSERT OR UPDATE ON logistics_tasks
    FOR EACH ROW
    EXECUTE FUNCTION vr6_log_task ();

CREATE OR REPLACE FUNCTION vr6_guard_evidence ()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    tid bigint;
    t logistics_tasks;
    b bookings;
    delivered_km numeric;
BEGIN
    PERFORM
        pg_advisory_xact_lock(7246001);
    tid = CASE WHEN TG_OP = 'DELETE' THEN
        OLD.task_id
    ELSE
        NEW.task_id
    END;
    SELECT
        * INTO t
    FROM
        logistics_tasks
    WHERE
        id = tid
    FOR UPDATE;
    IF t.status <> 'IN_PROGRESS' THEN
        RAISE EXCEPTION 'VR6: Chứng cứ chỉ ghi khi công việc đang thực hiện.';
    END IF;
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'VR6: Không xóa chứng cứ.';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.task_id <> OLD.task_id THEN
        RAISE EXCEPTION 'VR6: Không chuyển chứng cứ sang công việc khác.';
    END IF;
    IF TG_TABLE_NAME = 'logistics_confirmations' THEN
        IF TG_OP <> 'INSERT' THEN
            RAISE EXCEPTION 'VR6: Xác nhận không thể sửa.';
        END IF;
        SELECT
            * INTO b
        FROM
            bookings
        WHERE
            id = t.booking_id;
        IF (NEW.role = 'CUSTOMER' AND NEW.user_id <> b.user_id) OR (NEW.role = 'EMPLOYEE' AND NEW.user_id <> t.employee_id) THEN
            RAISE EXCEPTION 'VR6: Sai danh tính người xác nhận.';
        END IF;
        IF NOT EXISTS (
            SELECT
                1
            FROM
                logistics_inspections
            WHERE
                task_id = tid)
            OR NOT EXISTS (
                SELECT
                    1
                FROM
                    logistics_photos
                WHERE
                    task_id = tid) THEN
            RAISE EXCEPTION 'VR6: Cần biên bản và ảnh trước xác nhận.';
        END IF;
        IF t.type = 'PICKUP' THEN
            SELECT
                i.odometer_km INTO delivered_km
            FROM
                logistics_inspections i
                JOIN logistics_tasks d ON d.id = i.task_id
            WHERE
                d.booking_id = t.booking_id
                AND d.type = 'DELIVERY'
                AND d.status = 'COMPLETED';
            IF (
                SELECT
                    odometer_km
                FROM
                    logistics_inspections
                WHERE
                    task_id = tid) < delivered_km THEN
                RAISE EXCEPTION 'VR6: Số km trả không được nhỏ hơn số km giao.';
            END IF;
        END IF;
        IF NEW.confirmed_at > clock_timestamp() OR NEW.confirmed_at < (
            SELECT
                inspected_at
            FROM
                logistics_inspections
            WHERE
                task_id = tid) THEN
            RAISE EXCEPTION 'VR6: Thời điểm xác nhận không hợp lệ.';
        END IF;
    ELSE
        IF TG_TABLE_NAME = 'logistics_inspections' THEN
            IF NEW.inspected_at < t.started_at OR NEW.inspected_at > clock_timestamp() THEN
                RAISE EXCEPTION 'VR6: Thời điểm kiểm tra không hợp lệ.';
            END IF;
        END IF;
        IF EXISTS (
            SELECT
                1
            FROM
                logistics_confirmations
            WHERE
                task_id = tid) THEN
            RAISE EXCEPTION 'VR6: Biên bản và ảnh đã khóa sau xác nhận đầu tiên.';
        END IF;
        IF TG_TABLE_NAME = 'logistics_photos' AND TG_OP = 'INSERT' AND (
            SELECT
                count(*)
            FROM
                logistics_photos
            WHERE
                task_id = tid) >= 10 THEN
            RAISE EXCEPTION 'VR6: Tối đa 10 ảnh mỗi biên bản.';
        END IF;
    END IF;
    RETURN NEW;
END
$$;

DO $$
DECLARE
    n text;
BEGIN
    FOREACH n IN ARRAY ARRAY['logistics_inspections', 'logistics_photos', 'logistics_confirmations'] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS vr6_evidence_guard ON %I', n);
        EXECUTE format('CREATE TRIGGER vr6_evidence_guard BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION vr6_guard_evidence()', n);
    END LOOP;
END
$$;

CREATE OR REPLACE FUNCTION vr6_history_readonly ()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    RAISE EXCEPTION 'VR6: Lịch sử chỉ đọc.';
END
$$;

DROP TRIGGER IF EXISTS vr6_history_guard ON logistics_history;

CREATE TRIGGER vr6_history_guard
    BEFORE UPDATE OR DELETE ON logistics_history
    FOR EACH ROW
    EXECUTE FUNCTION vr6_history_readonly ();

CREATE OR REPLACE VIEW logistics_progress AS
SELECT
    o.id AS order_id,
    o.user_id,
    count(b.id)::integer AS total_vehicles,
    count(b.id) FILTER (WHERE EXISTS (
        SELECT
            1 FROM logistics_tasks t WHERE t.booking_id = b.id
            AND t.type = 'DELIVERY'
            AND t.status = 'COMPLETED'))::integer AS delivered_vehicles,
    count(b.id) FILTER (WHERE EXISTS (
    SELECT
        1 FROM logistics_tasks t WHERE t.booking_id = b.id
        AND t.type = 'PICKUP'
        AND t.status = 'RECEIVED'))::integer AS received_not_at_depot,
    count(b.id) FILTER (WHERE EXISTS (
    SELECT
        1 FROM logistics_tasks t WHERE t.booking_id = b.id
        AND t.type = 'PICKUP'
        AND t.status = 'COMPLETED'))::integer AS returned_vehicles,
    count(b.id) FILTER (WHERE b.return_at < now()
    AND b.data ->> 'returnReceiptAt' IS NULL
    AND EXISTS (
    SELECT
        1 FROM logistics_tasks t WHERE t.booking_id = b.id
        AND t.type = 'DELIVERY'
        AND t.status = 'COMPLETED')
    AND NOT EXISTS (
    SELECT
        1 FROM logistics_tasks t WHERE t.booking_id = b.id
        AND t.type = 'PICKUP'
        AND t.status IN ('RECEIVED', 'COMPLETED')))::integer AS overdue_vehicles
FROM
    rental_orders o
    JOIN bookings b ON b.rental_order_id = o.id
GROUP BY
    o.id;

ALTER TABLE rental_orders
    ADD COLUMN IF NOT EXISTS request_hash text;

CREATE OR REPLACE FUNCTION vr6_guard_contract ()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM
        pg_advisory_xact_lock(7246001);
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'VR6: Không xóa tham chiếu hợp đồng.';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.order_id <> OLD.order_id THEN
        RAISE EXCEPTION 'VR6: Không chuyển hợp đồng sang đơn khác.';
    END IF;
    IF NEW.status = 'SIGNED' AND NEW.signer_id <> (
        SELECT
            user_id
        FROM
            rental_orders
        WHERE
            id = NEW.order_id) THEN
        RAISE EXCEPTION 'VR6: Người ký không thuộc đúng đơn.';
    END IF;
    IF NEW.status = 'SIGNED' AND NEW.signed_at > clock_timestamp() THEN
        RAISE EXCEPTION 'VR6: Thời điểm ký không hợp lệ.';
    END IF;
    IF EXISTS (
        SELECT
            1
        FROM
            logistics_tasks t
            JOIN bookings b ON b.id = t.booking_id
        WHERE
            b.rental_order_id = NEW.order_id
            AND t.type = 'DELIVERY'
            AND t.started_at IS NOT NULL) THEN
        RAISE EXCEPTION 'VR6: Hợp đồng tham chiếu đã được dùng xuất giao, không sửa trực tiếp.';
    END IF;
    RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS vr6_contract_guard ON logistics_contracts;

CREATE TRIGGER vr6_contract_guard
    BEFORE INSERT OR UPDATE OR DELETE ON logistics_contracts
    FOR EACH ROW
    EXECUTE FUNCTION vr6_guard_contract ();

CREATE OR REPLACE FUNCTION vr6_guard_booking ()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.logistics_enabled AND (NOT NEW.logistics_enabled OR NEW.rental_order_id IS DISTINCT FROM OLD.rental_order_id OR NEW.car_id <> OLD.car_id OR NEW.user_id <> OLD.user_id) THEN
        RAISE EXCEPTION 'VR6: Không thay xe, chủ đơn hay tắt quy trình giao nhận.';
    END IF;
    IF NEW.logistics_enabled THEN
        IF NEW.rental_order_id IS NULL OR NEW.user_id <> (
            SELECT
                user_id
            FROM
                rental_orders
            WHERE
                id = NEW.rental_order_id) THEN
            RAISE EXCEPTION 'VR6: Xe trong đơn phải cùng chủ đơn.';
        END IF;
        IF TG_OP = 'UPDATE' AND NEW.status <> OLD.status THEN
            IF NEW.status = 'ongoing' AND NOT EXISTS (
                SELECT
                    1
                FROM
                    logistics_tasks
                WHERE
                    booking_id = NEW.id AND type = 'DELIVERY' AND status = 'COMPLETED') THEN
                RAISE EXCEPTION 'VR6: Hoàn tất công việc giao trước khi chuyển sang đang thuê.';
            END IF;
            IF NEW.status = 'completed' AND NOT EXISTS (
                SELECT
                    1
                FROM
                    logistics_tasks
                WHERE
                    booking_id = NEW.id AND type = 'PICKUP' AND status = 'COMPLETED') THEN
                RAISE EXCEPTION 'VR6: Xe phải về kho trước khi tất toán.';
            END IF;
            IF NEW.status IN ('cancelled', 'expired') AND EXISTS (
                SELECT
                    1
                FROM
                    logistics_tasks
                WHERE
                    booking_id = NEW.id AND status IN ('IN_PROGRESS', 'RECEIVED', 'COMPLETED')) THEN
                RAISE EXCEPTION 'VR6: Không hủy đơn có công việc đã bắt đầu/giao nhận thành công.';
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS vr6_booking_guard ON bookings;

CREATE TRIGGER vr6_booking_guard
    BEFORE INSERT OR UPDATE ON bookings
    FOR EACH ROW
    EXECUTE FUNCTION vr6_guard_booking ();

CREATE OR REPLACE FUNCTION vr6_cancel_plans ()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.logistics_enabled AND NEW.status IN ('cancelled', 'expired') AND NEW.status IS DISTINCT FROM OLD.status THEN
        UPDATE
            logistics_tasks
        SET
            status = 'CANCELLED',
            reason = 'Đơn thuê đã hủy/hết hạn'
        WHERE
            booking_id = NEW.id
            AND status IN ('PLANNED', 'ASSIGNED');
    END IF;
    RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS vr6_booking_cancel ON bookings;

CREATE TRIGGER vr6_booking_cancel
    AFTER UPDATE ON bookings
    FOR EACH ROW
    EXECUTE FUNCTION vr6_cancel_plans ();

-- Physical vehicle readiness is independent of rental settlement.
ALTER TABLE vehicles
    ADD COLUMN IF NOT EXISTS availability_state text NOT NULL DEFAULT 'READY' CHECK (availability_state IN ('READY', 'NEEDS_INSPECTION', 'NEEDS_MAINTENANCE'));

-- Apply clock defaults to installations created by earlier VR6 revisions too.
ALTER TABLE logistics_inspections
    ALTER COLUMN inspected_at SET DEFAULT clock_timestamp();

ALTER TABLE logistics_confirmations
    ALTER COLUMN confirmed_at SET DEFAULT clock_timestamp();

ALTER TABLE logistics_history
    ALTER COLUMN changed_at SET DEFAULT clock_timestamp();

ALTER TABLE logistics_photos
    ALTER COLUMN created_at SET DEFAULT clock_timestamp();

ALTER TABLE logistics_tasks
    ADD COLUMN IF NOT EXISTS receipt_condition text CHECK (receipt_condition IN ('READY', 'NEEDS_INSPECTION', 'NEEDS_MAINTENANCE'));
