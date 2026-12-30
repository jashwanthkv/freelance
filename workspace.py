"""Role-specific pages and strategy storage for the classroom prototype."""

import json
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel, Field

from classroom import ROOT, current_user, db

router = APIRouter()
CHART_DIR = ROOT / "chart"
NO_CACHE = {"Cache-Control": "no-store"}
STAFF = ("admin", "teacher")
TEMPLATES = {
    "trend", "structure", "zone", "strong", "pin", "doji", "break", "gap",
    "block", "sweep", "volume", "quiet", "width", "mtf", "time", "raw",
}
WORKSPACE_SCHEMA = """
CREATE TABLE IF NOT EXISTS workspace_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    document TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS workspace_strategies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    role TEXT NOT NULL,
    previous_id INTEGER,
    config TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS workspace_strategy_owner ON workspace_strategies(role, username, id);
"""
EXAMPLE_RULES = [
    (1, 5, "Price breakout", "break", {"side": "Up", "look": 1, "buf": .2}),
    (2, 9, "Volume expansion", "volume", {"look": 5, "mult": 1.5}),
    (3, 4, "Strong green candle", "strong", {"side": "Up", "pct": 60}),
    (4, 4, "Pin bar", "pin", {"direction": "Lower", "long": 2, "short": .5}),
]


def prepare_storage(conn):
    conn.executescript(WORKSPACE_SCHEMA)
    conn.executemany(
        "INSERT OR IGNORE INTO workspace_rules (id, document) VALUES (?, ?)",
        [(key, json.dumps({
            "category": category, "title": title, "description": "",
            "revision": 1, "previous_id": None, "state": "published",
            "conditions": [{"kind": kind, "params": params}], "join": "AND",
        })) for key, category, title, kind, params in EXAMPLE_RULES],
    )


def landing(user):
    if user["role"] == "admin":
        return "/admin"
    return "/student" if user["role"] == "student" else "/teacher"


@router.get("/", include_in_schema=False)
def workspace_home(request: Request):
    try:
        destination = landing(current_user(request))
    except HTTPException:
        destination = "/login"
    return RedirectResponse(destination, status_code=303, headers=NO_CACHE)


@router.get("/login", include_in_schema=False)
def login_page():
    return FileResponse(CHART_DIR / "login.html", headers=NO_CACHE)


def role_page(request, allowed, filename):
    try:
        user = current_user(request)
    except HTTPException:
        return RedirectResponse("/login", status_code=303, headers=NO_CACHE)
    if user["role"] not in allowed:
        dest = "/my-strategies" if user["role"] == "student" else "/strategy-builder"
        return RedirectResponse(dest, status_code=303, headers=NO_CACHE)
    return FileResponse(CHART_DIR / filename, headers=NO_CACHE)


@router.get("/admin", include_in_schema=False)
def admin_page(request: Request):
    return role_page(request, ("admin",), "admin.html")


@router.get("/teacher", include_in_schema=False)
def teacher_page(request: Request):
    return role_page(request, STAFF, "teacher.html")


@router.get("/student", include_in_schema=False)
def student_page(request: Request):
    return role_page(request, ("student",), "student.html")


@router.get("/chart", include_in_schema=False)
def chart_page(request: Request):
    return role_page(request, ("student",), "index.html")


@router.get("/rule-builder", include_in_schema=False)
@router.get("/strategy-builder", include_in_schema=False)
def staff_builder(request: Request):
    return role_page(request, STAFF, "strategy-studio.html")


@router.get("/my-strategies", include_in_schema=False)
def student_builder(request: Request):
    return role_page(request, ("student",), "strategy-studio.html")


def require_staff(user):
    if user["role"] not in STAFF:
        raise HTTPException(403, "Only teachers and admins can manage the rule library.")


def owned_strategy(conn, user, strategy_id):
    return conn.execute(
        "SELECT id, config FROM workspace_strategies WHERE id = ? AND username = ? AND role = ?",
        (strategy_id, user["username"], user["role"]),
    ).fetchone()


def list_rules(conn, user):
    rows = [
        {**json.loads(row["document"]), "id": row["id"]}
        for row in conn.execute("SELECT id, document FROM workspace_rules ORDER BY id")
    ]
    return rows if user["role"] in STAFF else [row for row in rows if row["state"] == "published"]


class RuleCondition(BaseModel):
    kind: str
    params: dict[str, str | int | float | None] = Field(max_length=16)


class RuleInput(BaseModel):
    id: int | None = None
    previous_id: int | None = None
    category: int = Field(ge=1, le=13)
    title: str = Field(min_length=1, max_length=72)
    description: str = Field(default="", max_length=250)
    state: Literal["draft", "published"]
    join: Literal["AND", "OR"]
    conditions: list[RuleCondition] = Field(min_length=1, max_length=30)


class StrategyConfig(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    direction: Literal["Buy", "Sell"]
    timeframe: Literal["1 min", "5 min", "15 min"]
    trigger: Literal["Next candle open", "Manual confirmation"]
    quantity: int = Field(ge=1, le=1000000000)
    stop: float = Field(gt=0, lt=100)
    target: float = Field(gt=0, lt=100)
    expiry: int = Field(ge=1, le=500)
    entry: dict
    exit: dict | None = None


class StrategyInput(BaseModel):
    previous_id: int | None = None
    config: StrategyConfig


def rule_refs(group, depth=0):
    if depth > 8 or not isinstance(group, dict):
        raise HTTPException(422, "Check your rule groups.")
    if "rule_id" in group:
        if type(group["rule_id"]) is not int or group["rule_id"] < 1:
            raise HTTPException(422, "Select a published rule.")
        return [group["rule_id"]]
    items = group.get("children")
    kind = group.get("type")
    if kind not in ("AND", "OR", "SCORE") or not isinstance(items, list) or not 1 <= len(items) <= 30:
        raise HTTPException(422, "Add at least one rule to every group.")
    ids = [ref for item in items for ref in rule_refs(item, depth + 1)]
    if kind == "SCORE":
        weights = [item.get("weight") for item in items]
        minimum = group.get("minimum")
        if (any(type(w) is not int or not 1 <= w <= 10000 for w in weights)
            or type(minimum) is not int or not 1 <= minimum <= sum(weights)
            or len(set(ids)) != len(ids)):
            raise HTTPException(422, "Check the score, weights and duplicate rules.")
    return ids


@router.get("/api/workspace")
def library(user=Depends(current_user)):
    with db() as conn:
        prepare_storage(conn)
        strategies = [
            {"id": row["id"], "state": "Private" if user["role"] == "student" else "Draft",
             "config": json.loads(row["config"]), "previous_id": row["previous_id"]}
            for row in conn.execute(
                "SELECT id, config, previous_id FROM workspace_strategies "
                "WHERE username = ? AND role = ? ORDER BY id DESC",
                (user["username"], user["role"]),
            )
        ]
        return {"user": user, "rules": list_rules(conn, user), "strategies": strategies}


@router.post("/api/workspace/rules")
def save_rule(data: RuleInput, user=Depends(current_user)):
    require_staff(user)
    document = data.model_dump(exclude={"id"})
    document["title"] = data.title.strip()
    if not document["title"] or any(c.kind not in TEMPLATES for c in data.conditions):
        raise HTTPException(422, "Enter a rule name and choose a supported rule type.")
    with db() as conn:
        prepare_storage(conn)
        rules = {row["id"]: row for row in list_rules(conn, user)}
        source = rules.get(data.id if data.id is not None else data.previous_id)
        if (data.id is not None or data.previous_id is not None) and not source:
            raise HTTPException(404, "Rule not found.")
        if data.id is not None and source["state"] != "draft":
            raise HTTPException(409, "Published rules require a new version.")
        document["previous_id"] = source["previous_id"] if data.id is not None else data.previous_id
        document["revision"] = source["revision"] if data.id is not None else (source["revision"] + 1 if source else 1)
        if data.id is None:
            cursor = conn.execute("INSERT INTO workspace_rules (document) VALUES (?)", (json.dumps(document),))
            return {**document, "id": cursor.lastrowid}
        conn.execute("UPDATE workspace_rules SET document = ? WHERE id = ?", (json.dumps(document), data.id))
        return {**document, "id": data.id}


@router.delete("/api/workspace/rules/{rule_id}")
def remove_rule(rule_id: int, user=Depends(current_user)):
    require_staff(user)
    with db() as conn:
        prepare_storage(conn)
        rules = {row["id"]: row for row in list_rules(conn, user)}
        rule = rules.get(rule_id)
        if not rule:
            raise HTTPException(404, "Rule not found.")
        if rule["state"] == "draft":
            conn.execute("DELETE FROM workspace_rules WHERE id = ?", (rule_id,))
        else:
            while rule and not rule.get("archived"):
                document = {k: v for k, v in rule.items() if k != "id"}
                document["archived"] = True
                conn.execute("UPDATE workspace_rules SET document = ? WHERE id = ?",
                             (json.dumps(document), rule["id"]))
                rule = rules.get(rule.get("previous_id"))
        return {"rules": list_rules(conn, user)}


@router.post("/api/workspace/strategies", status_code=201)
def save_strategy(data: StrategyInput, user=Depends(current_user)):
    config = data.config.model_dump()
    config["title"] = config["title"].strip()
    if not config["title"]:
        raise HTTPException(422, "Enter a strategy name.")
    references = set(rule_refs(config["entry"]))
    if config["exit"] is not None:
        references.update(rule_refs(config["exit"]))
    with db() as conn:
        prepare_storage(conn)
        referenced_by_previous = set()
        if data.previous_id is not None:
            previous = owned_strategy(conn, user, data.previous_id)
            if not previous:
                raise HTTPException(404, "Strategy not found.")
            old = json.loads(previous["config"])
            referenced_by_previous.update(rule_refs(old["entry"]))
            if old["exit"] is not None:
                referenced_by_previous.update(rule_refs(old["exit"]))
        available = {
            rule["id"] for rule in list_rules(conn, user)
            if rule["state"] == "published" and (not rule.get("archived") or rule["id"] in referenced_by_previous)
        }
        if not references <= available:
            raise HTTPException(422, "Select available published rules.")
        cursor = conn.execute(
            "INSERT INTO workspace_strategies (username,role,previous_id,config) VALUES (?,?,?,?)",
            (user["username"], user["role"], data.previous_id, json.dumps(config)),
        )
        return {"id": cursor.lastrowid, "state": "Private" if user["role"] == "student" else "Draft",
                "config": config, "previous_id": data.previous_id}
