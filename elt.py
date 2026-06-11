"""
GeoLife GPS Trajectories — ETL Pipeline
Target: Supabase (PostgreSQL) — tested against supabase-py 2.x / postgrest-py 2.30

Setup:
    pip install pandas numpy supabase python-dotenv tqdm

.env file (same directory):
    SUPABASE_URL=https://your-project.supabase.co
    SUPABASE_KEY=your-service-role-key
"""

import os, math, json, time, glob
from datetime import datetime, timedelta
from pathlib import Path

import pandas as pd
import numpy as np
from dotenv import load_dotenv
from postgrest._sync.request_builder import ReturnMethod   # ← explicit import
from supabase import create_client, Client
from tqdm import tqdm

load_dotenv()

# ── Config ────────────────────────────────────────────────────────────────────

GEOLIFE_ROOT         = "./GeoLife Trajectories 1.3/Data"  # ← your path
MAX_SAMPLED_PER_TRAJ = 500    # max [lat,lon] pairs stored per trajectory
BATCH_SIZE           = 50     # rows per Supabase call

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

# ── Supabase client ───────────────────────────────────────────────────────────

def get_client() -> Client:
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise ValueError("Set SUPABASE_URL and SUPABASE_KEY in your .env file")
    return create_client(SUPABASE_URL, SUPABASE_KEY)


def safe_upsert(sb: Client, table: str, rows: list[dict], on_conflict: str, retries: int = 3):
    """
    Upsert rows into Supabase.
    - Uses ReturnMethod.minimal  → no response body, faster + avoids PGRST125
    - ignore_duplicates=True     → safe to re-run ETL without errors
    - on_conflict                → the unique column(s) to conflict on
    """
    for attempt in range(retries):
        try:
            (
                sb.table(table)
                .upsert(
                    rows,
                    returning=ReturnMethod.minimal,   # ← enum, not string
                    ignore_duplicates=True,
                    on_conflict=on_conflict,
                )
                .execute()
            )
            return
        except Exception as e:
            if attempt < retries - 1:
                time.sleep(1.5 * (attempt + 1))
            else:
                raise

# ── Haversine ─────────────────────────────────────────────────────────────────

def vectorized_haversine(lats: np.ndarray, lons: np.ndarray) -> np.ndarray:
    R = 6371.0
    lat1, lat2 = np.radians(lats[:-1]), np.radians(lats[1:])
    dlat = lat2 - lat1
    dlon = np.radians(lons[1:] - lons[:-1])
    a = np.sin(dlat/2)**2 + np.cos(lat1)*np.cos(lat2)*np.sin(dlon/2)**2
    return R * 2 * np.arctan2(np.sqrt(a), np.sqrt(1 - a))

# ── .plt parser ───────────────────────────────────────────────────────────────

PLT_COLS = ["lat", "lon", "_u", "altitude_ft", "_df", "date", "time"]

def parse_plt(filepath: str) -> pd.DataFrame | None:
    try:
        df = pd.read_csv(filepath, skiprows=6, header=None, names=PLT_COLS,
                         dtype={"lat": float, "lon": float, "altitude_ft": float})
        if len(df) < 2:
            return None
        df["timestamp"] = pd.to_datetime(df["date"] + " " + df["time"],
                                          format="%Y-%m-%d %H:%M:%S")
        df = df[["lat","lon","altitude_ft","timestamp"]].dropna().sort_values("timestamp").reset_index(drop=True)
        return df if len(df) >= 2 else None
    except Exception:
        return None

# ── labels.txt parser ─────────────────────────────────────────────────────────

def parse_labels(path: str) -> list[dict]:
    labels = []
    try:
        for line in open(path).readlines()[1:]:
            p = line.strip().split("\t")
            if len(p) == 3:
                labels.append({
                    "start": datetime.strptime(p[0], "%Y/%m/%d %H:%M:%S"),
                    "end":   datetime.strptime(p[1], "%Y/%m/%d %H:%M:%S"),
                    "mode":  p[2].lower()
                })
    except Exception:
        pass
    return labels

def match_mode(start: datetime, end: datetime, labels: list[dict]) -> str | None:
    best, best_overlap = None, timedelta(0)
    for l in labels:
        overlap = min(end, l["end"]) - max(start, l["start"])
        if overlap > best_overlap:
            best_overlap, best = overlap, l["mode"]
    return best

# ── Metrics ───────────────────────────────────────────────────────────────────

def compute_metrics(df: pd.DataFrame) -> dict:
    lats  = df["lat"].values
    lons  = df["lon"].values
    alts  = df["altitude_ft"].values
    times = df["timestamp"].values.astype("datetime64[s]").astype(float)

    dists  = vectorized_haversine(lats, lons)
    dt     = np.diff(times)
    with np.errstate(divide="ignore", invalid="ignore"):
        spds = np.where(dt > 0, (dists / dt) * 3600, 0.0)

    valid_spd = spds[spds < 300]
    valid_alt = alts[alts > -1000]

    bbox = {
        "min_lat": round(float(lats.min()), 6), "max_lat": round(float(lats.max()), 6),
        "min_lon": round(float(lons.min()), 6), "max_lon": round(float(lons.max()), 6),
    }
    return {
        "total_distance_km": round(float(np.sum(dists)), 4),
        "duration_minutes":  round(float(times[-1] - times[0]) / 60, 2),
        "avg_speed_kmh":     round(float(np.mean(valid_spd)) if len(valid_spd) else 0.0, 3),
        "max_speed_kmh":     round(float(np.percentile(spds, 95)), 3),
        "avg_altitude_ft":   round(float(np.mean(valid_alt)) if len(valid_alt) else 0.0, 1),
        "max_altitude_ft":   round(float(np.max(valid_alt))  if len(valid_alt) else 0.0, 1),
        "point_count":       int(len(df)),
        "_bbox":             bbox,   # prefixed so it's easy to pop before spread
    }

def downsample(df: pd.DataFrame) -> list:
    n = len(df)
    idx = list(range(n)) if n <= MAX_SAMPLED_PER_TRAJ else \
          list(np.linspace(0, n-1, MAX_SAMPLED_PER_TRAJ, dtype=int))
    return [[round(float(r[0]),6), round(float(r[1]),6)]
            for r in df.iloc[idx][["lat","lon"]].values]

# ── Per-user processing ───────────────────────────────────────────────────────

def process_user(user_dir: str, user_id: int) -> tuple[dict, list[dict]]:
    labels     = parse_labels(os.path.join(user_dir, "labels.txt"))
    plt_files  = glob.glob(os.path.join(user_dir, "Trajectory", "*.plt"))
    traj_docs  = []
    total_dist = 0.0
    total_dur  = 0.0
    mode_counts: dict[str, int] = {}

    for plt_path in plt_files:
        df = parse_plt(plt_path)
        if df is None:
            continue

        metrics  = compute_metrics(df)
        bbox     = metrics.pop("_bbox")          # remove nested dict before **spread
        sampled  = downsample(df)
        start_ts = df["timestamp"].iloc[0]
        end_ts   = df["timestamp"].iloc[-1]
        mode     = match_mode(start_ts, end_ts, labels)

        traj_docs.append({
            "user_id":         user_id,
            "trajectory_id":   Path(plt_path).stem,
            "start_time":      start_ts.isoformat(),
            "end_time":        end_ts.isoformat(),
            "day_of_week":     start_ts.strftime("%A"),
            "is_weekend":      bool(start_ts.weekday() >= 5),
            "transport_mode":  mode,
            "has_label":       mode is not None,
            "sampled_points":  json.dumps(sampled),   # JSONB → string
            "bbox":            json.dumps(bbox),       # JSONB → string
            **metrics,                                 # only scalars now
        })

        total_dist += metrics["total_distance_km"]
        total_dur  += metrics["duration_minutes"]
        if mode:
            mode_counts[mode] = mode_counts.get(mode, 0) + 1

    user_doc = {
        "user_id":              user_id,
        "trajectory_count":     len(traj_docs),
        "total_distance_km":    round(total_dist, 3),
        "total_duration_hours": round(total_dur / 60, 3),
        "has_labels":           bool(len(labels) > 0),
        "transport_modes":      json.dumps(mode_counts),  # JSONB → string
    }
    return user_doc, traj_docs

# ── Schema SQL (paste into Supabase SQL Editor) ───────────────────────────────

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    user_id              INT PRIMARY KEY,
    trajectory_count     INT,
    total_distance_km    FLOAT,
    total_duration_hours FLOAT,
    has_labels           BOOLEAN,
    transport_modes      JSONB
);

CREATE TABLE IF NOT EXISTS trajectories (
    id                 BIGSERIAL PRIMARY KEY,
    user_id            INT NOT NULL REFERENCES users(user_id),
    trajectory_id      TEXT NOT NULL,
    start_time         TIMESTAMPTZ,
    end_time           TIMESTAMPTZ,
    day_of_week        TEXT,
    is_weekend         BOOLEAN,
    transport_mode     TEXT,
    has_label          BOOLEAN,
    total_distance_km  FLOAT,
    duration_minutes   FLOAT,
    avg_speed_kmh      FLOAT,
    max_speed_kmh      FLOAT,
    avg_altitude_ft    FLOAT,
    max_altitude_ft    FLOAT,
    point_count        INT,
    bbox               JSONB,
    sampled_points     JSONB
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_traj_unique  ON trajectories(user_id, trajectory_id);
CREATE INDEX        IF NOT EXISTS idx_traj_mode    ON trajectories(transport_mode);
CREATE INDEX        IF NOT EXISTS idx_traj_weekend ON trajectories(is_weekend);
CREATE INDEX        IF NOT EXISTS idx_traj_start   ON trajectories(start_time);
"""

# ── Main ──────────────────────────────────────────────────────────────────────

def run_etl():
    print("=" * 60)
    print("GeoLife ETL → Supabase")
    print("=" * 60)

    if not os.path.isdir(GEOLIFE_ROOT):
        raise FileNotFoundError(f"Data folder not found: {GEOLIFE_ROOT}")

    user_dirs = sorted([d for d in glob.glob(os.path.join(GEOLIFE_ROOT, "*")) if os.path.isdir(d)])
    print(f"Found {len(user_dirs)} user directories\n")

    sb = get_client()
    print("Connected to Supabase ✓\n")

    all_traj: list[dict] = []
    user_docs: list[dict] = []

    for user_dir in tqdm(user_dirs, desc="Processing users"):
        user_id = int(Path(user_dir).name)
        u, trajs = process_user(user_dir, user_id)
        user_docs.append(u)
        all_traj.extend(trajs)

    # Insert users
    print(f"\nInserting {len(user_docs)} users...")
    safe_upsert(sb, "users", user_docs, on_conflict="user_id")
    print("Users ✓")

    # Insert trajectories in batches
    print(f"\nInserting {len(all_traj)} trajectories (batch={BATCH_SIZE})...")
    for i in tqdm(range(0, len(all_traj), BATCH_SIZE), desc="Inserting"):
        safe_upsert(sb, "trajectories", all_traj[i:i+BATCH_SIZE],
                    on_conflict="user_id,trajectory_id")
        time.sleep(0.08)

    total_pts = sum(len(json.loads(t["sampled_points"])) for t in all_traj)
    print(f"\n{'='*60}")
    print("ETL complete!")
    print(f"  Users:          {len(user_docs)}")
    print(f"  Trajectories:   {len(all_traj)}")
    print(f"  Sampled points: {total_pts:,}")
    print(f"  Est. DB size:   ~{(total_pts*20 + len(all_traj)*300)/1e6:.0f} MB")
    print("=" * 60)


if __name__ == "__main__":
    print(__doc__)
    print("\nRun this SQL in Supabase SQL Editor first:\n")
    print(SCHEMA_SQL)
    ok = input("Tables created? (y/n): ").strip().lower()
    if ok != "y":
        print("Create tables first, then re-run.")
        exit(0)
    run_etl()