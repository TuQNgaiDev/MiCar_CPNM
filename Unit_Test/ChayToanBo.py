"""Chạy tuần tự trên bản sao mã và cluster PostgreSQL tạm; không đọc .env của dự án."""

import argparse
import datetime
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import subprocess
import tempfile
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
API = [
    "ApiNghiepVuGiaoNhanVR6",
    "ApiLuongGiaoNhan",
    "ApiPhanLoaiXe",
    "ApiNgoaiLeGiaoNhan",
    "ApiDatXeVaPhuPhi",
    "ApiDieuKienGiaoNhan",
    "ApiChucNangCoBan",
    "ApiChinhSachThueV2",
    "ApiHopDongVaTaiAnh",
    "ApiTichHopHeThong",
    "ApiHoiQuyNghiepVu",
    "ApiXuLyDongThoi",
    "ApiAnhTinhTrangXe",
    "ApiNoiDungVaQuanLyXe",
    "ApiThanhToanVaBienBan",
]
UI = [
    "GiaoDienThaoTacTaiKhoan",
    "GiaoDienChucNangCoBan",
    "GiaoDienLuongGiaoNhan",
    "GiaoDienNgoaiLeGiaoNhan",
    "GiaoDienDieuKienGiaoNhan",
    "GiaoDienChinhSachThueV2",
    "GiaoDienDatXeVaPhuPhi",
    "GiaoDienPhanLoaiXe",
    "GiaoDienTienDoDonCu",
    "GiaoDienTuongThichDuLieuCu",
    "GiaoDienKhungTrang",
]


def free_port(port):
    with socket.socket() as probe:
        probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        probe.bind(("127.0.0.1", port))


def run(args, **kwargs):
    return subprocess.run(args, check=True, text=True, **kwargs)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", nargs="+", help="Tên file không có đuôi; mặc định chạy tất cả")
    parser.add_argument("--pg-port", type=int, default=55441)
    parser.add_argument("--api-only", action="store_true")
    options = parser.parse_args()
    if options.pg_port in (5432, 55439):
        parser.error("Dùng cổng riêng; không dùng 5432 hoặc cổng test thủ công 55439.")
    for executable in ["php", "python3", "initdb", "pg_ctl", "createdb", "dropdb", "psql"]:
        if not shutil.which(executable):
            parser.error("Thiếu chương trình: " + executable)
    names = options.only or (API + ([] if options.api_only else UI))
    for name in names:
        if name not in API + UI:
            parser.error("Không có bài hiện hành: " + name)
    if any(name in UI for name in names) and not shutil.which("node"):
        parser.error("Thiếu Node.js để chạy kiểm tra giao diện.")
    try:
        free_port(8098)
        free_port(options.pg_port)
    except OSError:
        parser.error(
            "Cổng 8098 hoặc cổng PostgreSQL đã được dùng; dừng riêng server test trước khi chạy."
        )
    output = ROOT / "Unit_Test" / "output"
    output.mkdir(exist_ok=True)
    results = []
    unit = subprocess.run(
        ["php", str(ROOT / "Unit_Test/DonViQuyTacNghiepVu.php")], text=True, capture_output=True
    )
    (output / "DonViQuyTacNghiepVu.log").write_text(unit.stdout + unit.stderr)
    results.append(
        dict(
            name="DonViQuyTacNghiepVu",
            status="PASS" if unit.returncode == 0 else "FAIL",
            checks=sum(line.startswith("PASS ") for line in unit.stdout.splitlines()),
        )
    )
    if unit.returncode:
        raise RuntimeError("Unit test không đạt; xem output/DonViQuyTacNghiepVu.log")
    # Mọi biến cấu hình ứng dụng/test được cấp lại; không kế thừa kết nối thật.
    base_env = {k: v for k, v in os.environ.items() if not k.startswith("MICAR_")}
    for key in ["MICAR_TEST_CHROME", "MICAR_TEST_TAILWIND"]:
        if key in os.environ:
            base_env[key] = os.environ[key]
    user = os.environ.get("USER") or subprocess.check_output(["whoami"], text=True).strip()
    base_env.update(
        MICAR_DSN=f"pgsql:host=/tmp;port={options.pg_port};dbname=micar",
        MICAR_DB_USER=user,
        MICAR_DB_PASSWORD="",
        MICAR_TEST_URL="http://127.0.0.1:8098",
        MICAR_TEST_PG_HOST="/tmp",
        MICAR_TEST_PG_PORT=str(options.pg_port),
        MICAR_TEST_DATABASE="micar",
        MICAR_ADMIN_EMAIL="admin@example.com",
        MICAR_ADMIN_PASSWORD="MicarLocal2026!",
        MICAR_TEST_ADMIN_EMAIL="admin@example.com",
        MICAR_TEST_ADMIN_PASSWORD="MicarLocal2026!",
        PGHOST="/tmp",
        PGPORT=str(options.pg_port),
        PGUSER=user,
        PGPASSWORD="",
        PGDATABASE="micar",
        PHP_CLI_SERVER_WORKERS="4",
    )
    with tempfile.TemporaryDirectory(prefix="micar-suite-", dir="/tmp") as temp:
        temp = Path(temp)
        cluster = temp / "postgres"
        started = False
        try:
            run(
                ["initdb", "-D", str(cluster), "-A", "trust", "--encoding=UTF8"],
                stdout=subprocess.DEVNULL,
            )
            run(
                [
                    "pg_ctl",
                    "-D",
                    str(cluster),
                    "-l",
                    str(temp / "postgres.log"),
                    "-o",
                    f"-h 127.0.0.1 -p {options.pg_port} -k /tmp",
                    "start",
                ],
                stdout=subprocess.DEVNULL,
            )
            started = True
            for index, name in enumerate(names):
                case = temp / f"case-{index}"
                case.mkdir()
                for folder in ["frontend", "backend", "Unit_Test"]:
                    shutil.copytree(
                        ROOT / folder,
                        case / folder,
                        ignore=shutil.ignore_patterns(
                            "storage", "uploads", "output", "__pycache__"
                        ),
                    )
                env = dict(base_env)
                run(
                    ["createdb", "-h", "/tmp", "-p", str(options.pg_port), "-U", user, "micar"],
                    env=env,
                )
                server = None
                log_file = (output / (name + ".log")).open("w")
                try:
                    run(
                        ["php", "backend/database/setup.php"],
                        cwd=case,
                        env=env,
                        stdout=log_file,
                        stderr=log_file,
                    )
                    fixture = json.loads((case / "Unit_Test/DuLieuKiemThu.json").read_text())
                    encoded = json.dumps(fixture).replace("'", "''")
                    run(
                        [
                            "psql",
                            "-w",
                            "-d",
                            "micar",
                            "-v",
                            "ON_ERROR_STOP=1",
                            "-c",
                            "INSERT INTO vehicles(id,data) VALUES('vios-2023','"
                            + encoded
                            + "'::jsonb)",
                        ],
                        env=env,
                        stdout=log_file,
                        stderr=log_file,
                    )
                    with (output / (name + "-server.log")).open("w") as server_log:
                        server = subprocess.Popen(
                            [
                                "php",
                                "-d",
                                "upload_max_filesize=6M",
                                "-d",
                                "post_max_size=8M",
                                "-S",
                                "127.0.0.1:8098",
                                "-t",
                                "frontend",
                            ],
                            cwd=case,
                            env=env,
                            stdout=server_log,
                            stderr=server_log,
                            start_new_session=True,
                        )
                        ready = False
                        for _ in range(100):
                            try:
                                with urllib.request.urlopen(
                                    "http://127.0.0.1:8098/api/index.php?action=bootstrap",
                                    timeout=1,
                                ) as response:
                                    if json.load(response).get("ok"):
                                        ready = True
                                        break
                            except (OSError, ValueError):
                                time.sleep(0.1)
                        if not ready:
                            raise RuntimeError("PHP không sẵn sàng")
                        if name == "GiaoDienPhanLoaiXe":
                            run(
                                ["python3", "Unit_Test/ApiPhanLoaiXe.py"],
                                cwd=case,
                                env=env,
                                stdout=log_file,
                                stderr=log_file,
                            )
                        command = [
                            "python3" if name in API else "node",
                            "Unit_Test/" + name + (".py" if name in API else ".cjs"),
                        ]
                        result = subprocess.run(
                            command, cwd=case, env=env, text=True, capture_output=True, timeout=240
                        )
                        log_file.write(result.stdout + result.stderr)
                        log_file.flush()
                        entry = dict(
                            name=name,
                            status="PASS" if result.returncode == 0 else "FAIL",
                            groups=sum(
                                line.startswith("PASS ") for line in result.stdout.splitlines()
                            ),
                        )
                        results.append(entry)
                        print(entry["status"], name, flush=True)
                        if result.returncode:
                            print((result.stdout + result.stderr)[-2200:], flush=True)
                except (subprocess.SubprocessError, RuntimeError) as error:
                    results.append(dict(name=name, status="FAIL", error=str(error)))
                    print("FAIL", name, str(error), flush=True)
                finally:
                    if server is not None:
                        try:
                            os.killpg(server.pid, signal.SIGTERM)
                        except ProcessLookupError:
                            pass
                        server.wait(timeout=10)
                    log_file.close()
                    run(
                        ["dropdb", "-h", "/tmp", "-p", str(options.pg_port), "-U", user, "micar"],
                        env=env,
                    )
        finally:
            if started:
                run(["pg_ctl", "-D", str(cluster), "-m", "fast", "stop"], stdout=subprocess.DEVNULL)
    summary = dict(
        at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
        environment="Local isolated source copy and temporary PostgreSQL; each suite starts with fresh database/storage",
        selected=names,
        results=results,
        passed=sum(x["status"] == "PASS" for x in results),
        failed=sum(x["status"] == "FAIL" for x in results),
        historicalSkipped=6,
    )
    target = output / "KetQuaKiemThu.json"
    target.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
    print("RESULT", summary["passed"], "passed;", summary["failed"], "failed;", target, flush=True)
    return int(summary["failed"] > 0)


if __name__ == "__main__":
    raise SystemExit(main())
