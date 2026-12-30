import csv
import json
import os
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import date, datetime, time as midnight, timedelta, timezone
from io import BytesIO, StringIO
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import FileResponse, RedirectResponse
from openpyxl import load_workbook
from pydantic import BaseModel

router = APIRouter()
ROOT = Path(__file__).resolve().parent
MARKET_ZONE = timezone(timedelta(hours=5, minutes=30))
TOTAL_QUESTIONS = 5
WINDOW = 40
SESSION_COOKIE = "classroom_session"

SCHEMA = """
CREATE TABLE IF NOT EXISTS lessons (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    meet_url TEXT NOT NULL,
    candles TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS answers (
    username TEXT NOT NULL,
    lesson_id INTEGER NOT NULL REFERENCES lessons(id),
    question INTEGER NOT NULL,
    side TEXT NOT NULL,
    pnl REAL NOT NULL,
    points INTEGER NOT NULL,
    PRIMARY KEY (username, lesson_id, question)
);
CREATE TABLE IF NOT EXISTS classroom_sessions (
    token TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    role TEXT NOT NULL,
    expires_at INTEGER NOT NULL
);
"""


@contextmanager
def db():
    path = os.getenv("CLASSROOM_DB_PATH") or str(ROOT / "classroom.sqlite3")
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


class SignIn(BaseModel):
    role: Literal["admin", "teacher", "student"]
    username: str
    password: str = ""


class Decision(BaseModel):
    question: Literal[1, 2, 3, 4, 5]
    side: Literal["buy", "sell"]


def current_user(request: Request):
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        with db() as conn:
            row = conn.execute(
                "SELECT username, role FROM classroom_sessions WHERE token = ? AND expires_at > ?",
                (token, int(datetime.now(timezone.utc).timestamp())),
            ).fetchone()
        if row:
            return dict(row)
    raise HTTPException(401, "Sign in to the academy.")


def require_role(user, role):
    if user["role"] != role:
        raise HTTPException(403, f"This action requires a {role} account.")


@router.get("/classroom", include_in_schema=False)
def classroom_page(request: Request):
    headers = {"Cache-Control": "no-store"}
    try:
        current_user(request)
    except HTTPException:
        return RedirectResponse("/login", status_code=303, headers=headers)
    return FileResponse(ROOT / "chart" / "classroom.html", headers=headers)


@router.post("/api/classroom/login")
def sign_in(data: SignIn, request: Request, response: Response):
    username = data.username.strip()
    if not username or len(username) > 80:
        raise HTTPException(400, "Enter a username of up to 80 characters.")

    user = {"username": username, "role": data.role}
    token = secrets.token_urlsafe(32)
    now = int(datetime.now(timezone.utc).timestamp())
    with db() as conn:
        conn.execute("DELETE FROM classroom_sessions WHERE expires_at <= ? OR token = ?",
                     (now, request.cookies.get(SESSION_COOKIE)))
        conn.execute("INSERT INTO classroom_sessions VALUES (?, ?, ?, ?)",
                     (token, username, data.role, now + 86400))
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="lax", max_age=86400)
    return user


@router.get("/api/classroom/me")
def get_user(user=Depends(current_user)):
    return user


@router.post("/api/classroom/logout")
def sign_out(request: Request, response: Response):
    with db() as conn:
        conn.execute("DELETE FROM classroom_sessions WHERE token = ?", (request.cookies.get(SESSION_COOKIE),))
    response.delete_cookie(SESSION_COOKIE)
    return {"success": True}


@router.post("/logout", include_in_schema=False)
def leave_workspace(request: Request):
    response = RedirectResponse("/login", status_code=303, headers={"Cache-Control": "no-store"})
    sign_out(request, response)
    return response


def parse_timestamp(value):
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, date):
        parsed = datetime.combine(value, midnight.min)
    else:
        text = str(value).strip()
        if text.isdigit() and len(text) in (10, 13):
            return int(text[:10])
        for fmt in (None, "%d/%m/%Y", "%d/%m/%Y %H:%M", "%d/%m/%Y %H:%M:%S"):
            try:
                parsed = datetime.fromisoformat(text) if fmt is None else datetime.strptime(text, fmt)
                break
            except ValueError:
                continue
        else:
            raise ValueError("Use a valid date or timestamp.")
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=MARKET_ZONE)
    return int(parsed.timestamp())


def parse_rows(rows):
    rows = iter(rows)
    header = [str(cell).strip().lower().replace(" ", "").replace("_", "") for cell in next(rows, ())]
    time_col = next((name for name in ("timestamp", "datetime", "date", "time") if name in header), None)
    prices = ("open", "high", "low", "close")
    if not time_col or not all(name in header for name in prices):
        raise ValueError("Include date or timestamp, open, high, low, and close columns.")

    idx = {name: header.index(name) for name in (*prices, time_col)}
    vol_idx = header.index("volume") if "volume" in header else None
    candles = []

    for row_num, row in enumerate(rows, start=2):
        if not any(cell is not None and str(cell).strip() for cell in row):
            continue
        try:
            candle = {name: float(row[idx[name]]) for name in prices}
            candle["time"] = parse_timestamp(row[idx[time_col]])
            if vol_idx is not None and vol_idx < len(row) and row[vol_idx] not in (None, ""):
                candle["volume"] = float(row[vol_idx])
        except Exception as err:
            raise ValueError(f"Row {row_num} has invalid candle data: {err}") from None
        candles.append(candle)

    expected = TOTAL_QUESTIONS * WINDOW
    if len(candles) != expected:
        raise ValueError(f"Upload exactly {expected} candle rows. Found {len(candles)}.")
    candles.sort(key=lambda c: c["time"])
    return candles


def read_candles(filename, content):
    suffix = Path(filename).suffix.lower()
    if suffix == ".csv":
        return parse_rows(csv.reader(StringIO(content.decode("utf-8-sig"))))
    if suffix == ".xlsx":
        wb = load_workbook(BytesIO(content), read_only=True, data_only=True)
        try:
            return parse_rows(wb.worksheets[0].iter_rows(values_only=True))
        finally:
            wb.close()
    raise ValueError("Upload a CSV or an Excel .xlsx file.")


@router.post("/api/classroom/lessons", status_code=201)
def add_lesson(
    name: str = Form(max_length=120),
    meet_url: str = Form(max_length=500),
    upload: UploadFile = File(),
    user=Depends(current_user),
):
    require_role(user, "teacher")
    name, meet_url = name.strip(), meet_url.strip()
    if not name:
        raise HTTPException(400, "Enter a lesson name.")
    if not meet_url.startswith(("http://", "https://")):
        raise HTTPException(400, "Enter a valid meeting link starting with http:// or https://.")

    try:
        candles = read_candles(upload.filename or "", upload.file.read())
    except Exception as err:
        raise HTTPException(400, str(err)) from None

    with db() as conn:
        cur = conn.execute(
            "INSERT INTO lessons (name, meet_url, candles) VALUES (?, ?, ?)",
            (name, meet_url, json.dumps(candles)),
        )
        return {"id": cur.lastrowid, "name": name, "question_count": TOTAL_QUESTIONS}


@router.get("/api/classroom/lessons")
def list_lessons(user=Depends(current_user)):
    require_role(user, "student")
    with db() as conn:
        rows = conn.execute("SELECT id, name, meet_url FROM lessons ORDER BY id DESC").fetchall()
        return [dict(row) for row in rows]


def load_lesson_and_answers(conn, username, lesson_id):
    lesson = conn.execute("SELECT name, candles FROM lessons WHERE id = ?", (lesson_id,)).fetchone()
    if lesson is None:
        raise HTTPException(404, "Lesson not found.")
    answers = conn.execute(
        "SELECT question, side, pnl, points FROM answers WHERE username = ? AND lesson_id = ? ORDER BY question",
        (username, lesson_id),
    ).fetchall()
    return lesson, answers


@router.get("/api/classroom/lessons/{lesson_id}/assignment")
def get_assignment(lesson_id: int, user=Depends(current_user)):
    require_role(user, "student")
    with db() as conn:
        lesson, answers = load_lesson_and_answers(conn, user["username"], lesson_id)

    answered = len(answers)
    visible = None
    if answered < TOTAL_QUESTIONS:
        start = answered * WINDOW
        visible = json.loads(lesson["candles"])[start:start + WINDOW - 1]

    return {
        "lesson": lesson["name"],
        "total": TOTAL_QUESTIONS,
        "answered": answered,
        "score": sum(a["points"] for a in answers),
        "candles": visible,
    }


@router.post("/api/classroom/lessons/{lesson_id}/answer")
def answer_question(lesson_id: int, data: Decision, user=Depends(current_user)):
    require_role(user, "student")
    with db() as conn:
        lesson, answers = load_lesson_and_answers(conn, user["username"], lesson_id)
        outcome = json.loads(lesson["candles"])[data.question * WINDOW - 1]

        if data.question <= len(answers):
            saved = answers[data.question - 1]
            if data.side != saved["side"]:
                raise HTTPException(409, "This question has already been answered.")
            pnl = float(saved["pnl"])
            points = saved["points"]
            score = sum(a["points"] for a in answers)
        elif data.question == len(answers) + 1:
            diff = outcome["close"] - outcome["open"]
            pnl = round(diff if data.side == "buy" else -diff, 4)
            points = int(pnl > 0)
            conn.execute(
                "INSERT INTO answers VALUES (?, ?, ?, ?, ?, ?)",
                (user["username"], lesson_id, data.question, data.side, pnl, points),
            )
            score = sum(a["points"] for a in answers) + points
        else:
            raise HTTPException(409, "Answer the current question first.")

    return {"outcome": outcome, "pnl": pnl, "points": points, "score": score}
