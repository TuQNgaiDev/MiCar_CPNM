"""Move only a named isolated test fixture to its scheduled start; never a runtime bypass."""

import os, subprocess, sys


def prepare_task(task_id, historical=False):
    assert os.getenv("MICAR_TEST_URL", "http://127.0.0.1:8098") == "http://127.0.0.1:8098"
    port = os.getenv("MICAR_TEST_PG_PORT", "55439")
    assert port != "5432"
    assert os.getenv("MICAR_TEST_PG_HOST", "/tmp") in ("/tmp", "localhost", "127.0.0.1")
    assert os.getenv("MICAR_TEST_DATABASE", "micar") == "micar"
    task_id = int(task_id)
    legacy = (
        f"UPDATE bookings SET data=jsonb_set(data,'{{feePolicy,version}}','1') WHERE id=(SELECT booking_id FROM logistics_tasks WHERE id={task_id});"
        if historical
        else ""
    )
    sql = f"""BEGIN;
    {legacy}
    UPDATE bookings b SET pickup_at=clock_timestamp()-interval '5 minutes',data=b.data || jsonb_build_object('pickupDate',to_char((clock_timestamp()-interval '5 minutes') AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD'),'pickupTime',to_char((clock_timestamp()-interval '5 minutes') AT TIME ZONE 'Asia/Ho_Chi_Minh','HH24:MI')) FROM logistics_tasks t WHERE t.id={task_id} AND t.booking_id=b.id AND t.type='DELIVERY' AND t.status='ASSIGNED';
    UPDATE logistics_tasks SET scheduled_start=clock_timestamp()-interval '5 minutes',scheduled_end=clock_timestamp()+interval '55 minutes' WHERE id={task_id} AND status='ASSIGNED' AND scheduled_start>clock_timestamp();
    COMMIT;"""
    subprocess.run(
        [
            "psql",
            "-w",
            "-h",
            os.getenv("MICAR_TEST_PG_HOST", "/tmp"),
            "-p",
            port,
            os.getenv("MICAR_TEST_DATABASE", "micar"),
            "-v",
            "ON_ERROR_STOP=1",
            "-q",
            "-c",
            sql,
        ],
        check=True,
        capture_output=True,
    )


def prepare_historical_task(task_id):
    prepare_task(task_id, True)


if __name__ == "__main__":
    prepare_task(sys.argv[1], "--historical" in sys.argv)
