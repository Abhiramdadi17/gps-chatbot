"""
GeoLife Chatbot + Dashboard — FastAPI Backend
============================================================
Endpoints:
  GET  /api/stats/overview          → aggregate totals
  GET  /api/stats/users             → all 182 users summary
  GET  /api/stats/transport-modes   → mode distribution
  GET  /api/trajectories/{user_id}  → trips for one user
  GET  /api/trajectory/{id}/points  → sampled GPS points for map
  POST /api/chat                    → AI chatbot (Groq tool use)

Setup:
  pip install fastapi uvicorn supabase python-dotenv groq

Run:
  uvicorn main:app --reload --port 8000
"""

import os, json, logging
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from supabase import create_client, Client
from groq import Groq, RateLimitError, APIConnectionError, APITimeoutError, InternalServerError

logger = logging.getLogger(__name__)

load_dotenv()

# ── Clients ───────────────────────────────────────────────────────────────────

def get_supabase() -> Client:
    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_KEY")
    if not url or not key:
        raise RuntimeError("Missing SUPABASE_URL / SUPABASE_KEY in .env")
    return create_client(url, key)

def get_groq() -> Groq:
    key = os.getenv("GROQ_API_KEY")
    if not key:
        raise RuntimeError("Missing GROQ_API_KEY in .env")
    return Groq(api_key=key, max_retries=3, timeout=30.0)

sb  = get_supabase()
llm = get_groq()

# ── App ───────────────────────────────────────────────────────────────────────

app = FastAPI(title="GeoLife API", version="1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # tighten in production
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Analytics helpers ─────────────────────────────────────────────────────────

def _rows(result) -> list[dict]:
    return result.data or []

def _one(result) -> dict | None:
    rows = _rows(result)
    return rows[0] if rows else None

# ── Analytics routes ──────────────────────────────────────────────────────────

@app.get("/api/stats/overview")
def stats_overview():
    """Aggregate totals across the entire dataset."""
    users = _rows(sb.table("users").select(
        "trajectory_count, total_distance_km, total_duration_hours"
    ).execute())

    total_trajectories = sum(u["trajectory_count"]     for u in users)
    total_distance_km  = sum(u["total_distance_km"]    for u in users)
    total_hours        = sum(u["total_duration_hours"] for u in users)
    users_with_labels  = _one(
        sb.table("users").select("user_id", count="exact").eq("has_labels", True).execute()
    )

    return {
        "total_users":        len(users),
        "total_trajectories": total_trajectories,
        "total_distance_km":  round(total_distance_km, 1),
        "total_hours":        round(total_hours, 1),
        "users_with_labels":  users_with_labels,
    }


@app.get("/api/stats/users")
def stats_users(limit: int = 182, order_by: str = "total_distance_km"):
    """All users sorted by a metric. order_by options: total_distance_km | total_duration_hours | trajectory_count"""
    allowed = {"total_distance_km", "total_duration_hours", "trajectory_count"}
    if order_by not in allowed:
        raise HTTPException(400, f"order_by must be one of {allowed}")
    rows = _rows(
        sb.table("users")
        .select("*")
        .order(order_by, desc=True)
        .limit(limit)
        .execute()
    )
    # parse transport_modes JSONB (comes back as string from supabase-py)
    for r in rows:
        if isinstance(r.get("transport_modes"), str):
            r["transport_modes"] = json.loads(r["transport_modes"])
    return rows


@app.get("/api/stats/transport-modes")
def stats_transport_modes():
    """Aggregated transport mode counts across all labelled trajectories."""
    rows = _rows(
        sb.table("trajectories")
        .select("transport_mode")
        .eq("has_label", True)
        .execute()
    )
    counts: dict[str, int] = {}
    for r in rows:
        m = r["transport_mode"]
        if m:
            counts[m] = counts.get(m, 0) + 1
    total = sum(counts.values())
    return {
        "counts": dict(sorted(counts.items(), key=lambda x: -x[1])),
        "total":  total,
        "pct":    {k: round(v / total * 100, 1) for k, v in counts.items()} if total else {},
    }


@app.get("/api/stats/daily-pattern")
def stats_daily_pattern():
    """Average distance per day of week."""
    rows = _rows(
        sb.table("trajectories")
        .select("day_of_week, total_distance_km")
        .execute()
    )
    buckets: dict[str, list[float]] = {}
    for r in rows:
        d = r["day_of_week"]
        buckets.setdefault(d, []).append(r["total_distance_km"] or 0)

    order = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"]
    return [
        {"day": d, "avg_distance_km": round(sum(buckets.get(d,[])) / max(len(buckets.get(d,[])),1), 2),
         "trip_count": len(buckets.get(d, []))}
        for d in order
    ]


@app.get("/api/trajectories/{user_id}")
def get_trajectories(user_id: int, limit: int = 100, mode: str | None = None):
    """All trajectories for a user, without sampled_points (use /points endpoint for map)."""
    q = (
        sb.table("trajectories")
        .select("id,trajectory_id,start_time,end_time,day_of_week,is_weekend,"
                "transport_mode,total_distance_km,duration_minutes,avg_speed_kmh,"
                "max_speed_kmh,point_count,bbox")
        .eq("user_id", user_id)
        .order("start_time", desc=False)
        .limit(limit)
    )
    if mode:
        q = q.eq("transport_mode", mode)
    rows = _rows(q.execute())
    for r in rows:
        if isinstance(r.get("bbox"), str):
            r["bbox"] = json.loads(r["bbox"])
    return rows


@app.get("/api/trajectory/{trajectory_db_id}/points")
def get_trajectory_points(trajectory_db_id: int):
    """Sampled GPS points for a single trajectory (for map rendering)."""
    row = _one(
        sb.table("trajectories")
        .select("trajectory_id, sampled_points, bbox, transport_mode, total_distance_km")
        .eq("id", trajectory_db_id)
        .execute()
    )
    if not row:
        raise HTTPException(404, "Trajectory not found")
    if isinstance(row.get("sampled_points"), str):
        row["sampled_points"] = json.loads(row["sampled_points"])
    if isinstance(row.get("bbox"), str):
        row["bbox"] = json.loads(row["bbox"])
    return row


@app.get("/api/stats/top-users")
def top_users(by: str = "distance", n: int = 10):
    """Top N users by distance or duration."""
    col = "total_distance_km" if by == "distance" else "total_duration_hours"
    rows = _rows(
        sb.table("users")
        .select(f"user_id, trajectory_count, {col}, has_labels, transport_modes")
        .order(col, desc=True)
        .limit(n)
        .execute()
    )
    for r in rows:
        if isinstance(r.get("transport_modes"), str):
            r["transport_modes"] = json.loads(r["transport_modes"])
    return rows


# ── Chatbot tool definitions (Groq / OpenAI format) ───────────────────────────

def _fn(name, description, properties, required=None):
    return {
        "type": "function",
        "function": {
            "name": name,
            "description": description,
            "parameters": {"type": "object", "properties": properties, "required": required or []},
        },
    }

TOOLS = [
    _fn("query_top_users",
        "Get the top N users ranked by total_distance_km or total_duration_hours.",
        {
            "by": {"type": "string", "enum": ["distance", "duration"], "description": "Ranking metric"},
            "n":  {"type": "integer", "description": "How many users to return (default 5)"},
        },
        required=["by"]),
    _fn("query_transport_modes",
        "Get aggregated transport mode distribution across all labelled trajectories.",
        {}),
    _fn("query_user_stats",
        "Get summary stats for a specific user by user_id.",
        {"user_id": {"type": "integer", "description": "The user ID (0–181)"}},
        required=["user_id"]),
    _fn("query_trajectories",
        "Query trajectories with optional filters. Use for questions about trips, speeds, distances, weekends, or transport modes.",
        {
            "user_id":        {"type": "integer", "description": "Filter by user (optional)"},
            "transport_mode": {"type": "string",  "description": "Filter by mode: walk, bike, bus, car, taxi, train, subway"},
            "is_weekend":     {"type": "boolean", "description": "Filter weekend trips only"},
            "order_by":       {"type": "string",  "enum": ["total_distance_km","duration_minutes","avg_speed_kmh","start_time"]},
            "order_desc":     {"type": "boolean", "description": "Descending order (default true)"},
            "limit":          {"type": "integer", "description": "Max results (default 10, max 50)"},
        }),
    _fn("query_overview",
        "Get dataset-wide aggregate totals: users, trajectories, total distance, total hours.",
        {}),
    _fn("query_daily_pattern",
        "Get average trip distance and count broken down by day of week.",
        {}),
]

# ── Tool executor ─────────────────────────────────────────────────────────────

def execute_tool(name: str, inputs: dict) -> str:
    """Run the requested tool and return a JSON string result."""
    try:
        if name == "query_overview":
            return json.dumps(stats_overview())

        if name == "query_transport_modes":
            return json.dumps(stats_transport_modes())

        if name == "query_daily_pattern":
            return json.dumps(stats_daily_pattern())

        if name == "query_top_users":
            by = inputs.get("by", "distance")
            n  = min(int(inputs.get("n", 5)), 20)
            return json.dumps(top_users(by=by, n=n))

        if name == "query_user_stats":
            uid = int(inputs["user_id"])
            row = _one(sb.table("users").select("*").eq("user_id", uid).execute())
            if not row:
                return json.dumps({"error": f"User {uid} not found"})
            if isinstance(row.get("transport_modes"), str):
                row["transport_modes"] = json.loads(row["transport_modes"])
            return json.dumps(row)

        if name == "query_trajectories":
            q = sb.table("trajectories").select(
                "user_id, trajectory_id, start_time, end_time, day_of_week, "
                "is_weekend, transport_mode, total_distance_km, duration_minutes, avg_speed_kmh"
            )
            if "user_id"        in inputs: q = q.eq("user_id",        int(inputs["user_id"]))
            if "transport_mode" in inputs: q = q.eq("transport_mode", inputs["transport_mode"])
            if "is_weekend"     in inputs: q = q.eq("is_weekend",     bool(inputs["is_weekend"]))

            order_col  = inputs.get("order_by", "total_distance_km")
            order_desc = bool(inputs.get("order_desc", True))
            limit      = min(int(inputs.get("limit", 10)), 50)

            rows = _rows(q.order(order_col, desc=order_desc).limit(limit).execute())
            return json.dumps(rows)

        return json.dumps({"error": f"Unknown tool: {name}"})

    except Exception as e:
        return json.dumps({"error": str(e)})

# ── Chatbot system prompt ─────────────────────────────────────────────────────

SYSTEM_PROMPT = """You are an expert data analyst for the GeoLife GPS Trajectories dataset
— a Microsoft Research dataset of 182 users tracked over 5 years (2007–2012), mostly in Beijing.

The database contains:
- users table: 182 users with total_distance_km, total_duration_hours, trajectory_count, transport_modes (JSONB), has_labels
- trajectories table: 18,670 trips with start_time, end_time, day_of_week, is_weekend, transport_mode,
  total_distance_km, duration_minutes, avg_speed_kmh, max_speed_kmh, point_count

Transport modes in the data: walk, bike, bus, car, taxi, train, subway (only ~70 users have labels).

When answering:
1. Always use a tool to get real data — never guess numbers.
2. Give precise, specific answers with actual numbers from the query results.
3. Be concise but insightful. Add one interesting observation beyond the literal answer.
4. Format numbers nicely (e.g. "4,821 km" not "4821.3").
5. If a question is ambiguous, pick the most interesting interpretation and state your assumption.
"""

# ── Visualization builder ─────────────────────────────────────────────────────

def build_visualization(tool_name: str, inputs: dict, data) -> dict | None:
    try:
        if tool_name == "query_top_users":
            by = inputs.get("by", "distance")
            key = "total_distance_km" if by == "distance" else "total_duration_hours"
            unit = "km" if by == "distance" else "hrs"
            return {
                "type": "bar_chart",
                "title": f"Top Users by {'Distance' if by == 'distance' else 'Duration'}",
                "unit": unit,
                "data": [{"name": f"#{u['user_id']}", "value": round(u.get(key, 0), 1)} for u in reversed(data)],
            }
        if tool_name == "query_transport_modes":
            return {
                "type": "donut_chart",
                "title": "Transport Mode Distribution",
                "data": [{"name": k, "value": v} for k, v in data.get("counts", {}).items()],
                "pct": data.get("pct", {}),
            }
        if tool_name == "query_daily_pattern":
            return {
                "type": "bar_chart",
                "title": "Avg Distance by Day of Week",
                "unit": "km",
                "data": [{"name": d["day"][:3], "value": d["avg_distance_km"]} for d in data],
            }
        if tool_name == "query_trajectories" and isinstance(data, list) and data:
            return {
                "type": "table",
                "title": "Trajectories",
                "columns": ["Date", "Day", "Mode", "Distance (km)", "Duration (min)", "Speed (km/h)"],
                "rows": [
                    [
                        (t.get("start_time") or "")[:10],
                        (t.get("day_of_week") or "")[:3],
                        t.get("transport_mode") or "—",
                        round(t.get("total_distance_km") or 0, 1),
                        round(t.get("duration_minutes") or 0),
                        round(t.get("avg_speed_kmh") or 0, 1),
                    ]
                    for t in data
                ],
            }
        if tool_name == "query_user_stats" and isinstance(data, dict) and "user_id" in data:
            modes = data.get("transport_modes") or {}
            top_mode = max(modes, key=modes.get) if modes else "—"
            return {
                "type": "stat_cards",
                "title": f"User {data['user_id']} — Summary",
                "stats": [
                    {"label": "Trajectories",    "value": f"{data.get('trajectory_count', 0):,}"},
                    {"label": "Total Distance",  "value": f"{data.get('total_distance_km', 0):,.0f} km"},
                    {"label": "Total Duration",  "value": f"{data.get('total_duration_hours', 0):,.0f} hrs"},
                    {"label": "Top Mode",        "value": top_mode},
                ],
            }
        if tool_name == "query_overview" and isinstance(data, dict):
            return {
                "type": "stat_cards",
                "title": "Dataset Overview",
                "stats": [
                    {"label": "Users",        "value": f"{data.get('total_users', 0):,}"},
                    {"label": "Trajectories", "value": f"{data.get('total_trajectories', 0):,}"},
                    {"label": "Distance",     "value": f"{data.get('total_distance_km', 0):,.0f} km"},
                    {"label": "Hours",        "value": f"{data.get('total_hours', 0):,.0f} hrs"},
                ],
            }
    except Exception:
        pass
    return None


# ── Chat endpoint ─────────────────────────────────────────────────────────────

class ChatRequest(BaseModel):
    message: str
    history: list[dict] = []   # [{"role": "user"|"assistant", "content": "..."}]


@app.post("/api/chat")
def chat(req: ChatRequest):
    """
    Agentic chat endpoint using Groq (OpenAI-compatible tool use).
    Groq picks tool(s), gets real Supabase data, then answers.
    History is kept as plain user/assistant text pairs — tool calls are internal.
    """
    # Build internal message list: system + prior text history + new user turn
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for m in req.history:
        if m.get("role") in ("user", "assistant") and isinstance(m.get("content"), str):
            messages.append({"role": m["role"], "content": m["content"]})
    messages.append({"role": "user", "content": req.message})

    try:
        visualizations = []

        for _ in range(10):
            response = llm.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=messages,
                tools=TOOLS,
                tool_choice="auto",
                max_tokens=1024,
            )

            msg = response.choices[0].message

            # No tool calls → final answer
            if not msg.tool_calls:
                reply = msg.content or ""
                new_history = req.history + [
                    {"role": "user",      "content": req.message},
                    {"role": "assistant", "content": reply},
                ]
                return {"reply": reply, "history": new_history, "visualizations": visualizations}

            # Append assistant turn (with tool_calls) then each tool result
            messages.append({
                "role":       "assistant",
                "content":    msg.content,
                "tool_calls": [
                    {"id": tc.id, "type": "function",
                     "function": {"name": tc.function.name, "arguments": tc.function.arguments}}
                    for tc in msg.tool_calls
                ],
            })
            for tc in msg.tool_calls:
                args   = json.loads(tc.function.arguments)
                result = execute_tool(tc.function.name, args)
                messages.append({"role": "tool", "tool_call_id": tc.id, "content": result})
                viz = build_visualization(tc.function.name, args, json.loads(result))
                if viz:
                    visualizations.append(viz)

        return {"reply": "I wasn't able to complete that query. Please try rephrasing.", "history": req.history, "visualizations": []}

    except RateLimitError:
        logger.warning("Groq rate limit reached")
        raise HTTPException(status_code=429, detail="Rate limit reached. Please wait a moment and try again.")
    except (APIConnectionError, APITimeoutError) as e:
        logger.error("Groq connectivity error: %s", e)
        raise HTTPException(status_code=503, detail="AI service temporarily unavailable. Please try again.")
    except InternalServerError as e:
        logger.error("Groq internal error: %s", e)
        raise HTTPException(status_code=502, detail="AI service returned an error. Please try again.")
    except Exception as e:
        logger.exception("Unexpected chat error")
        raise HTTPException(status_code=500, detail=str(e))


# ── Health check ──────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    return {"status": "ok"}