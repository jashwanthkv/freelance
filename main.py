import os
import asyncio
import threading
import logging

from uuid import uuid4
from datetime import datetime, timedelta, timezone
from pathlib import Path
from contextlib import suppress

import pyotp

from dotenv import load_dotenv
from logzero import logger as smartapi_logger
from pydantic import BaseModel, SecretStr
from fastapi import (
    FastAPI,
    HTTPException,
    Query,
    Request,
    Response,
    WebSocket,
    WebSocketDisconnect
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from SmartApi import SmartConnect
from SmartApi.smartWebSocketV2 import SmartWebSocketV2
from classroom import SESSION_COOKIE, current_user, router as classroom_router
from workspace import router as workspace_router


def redact_smartapi_request_log(record: logging.LogRecord) -> bool:

    if record.module == "smartConnect" and record.funcName == "_request":
        record.msg = "Angel One request failed"
        record.args = ()
        record.exc_info = None
        record.exc_text = None
    return True


smartapi_logger.addFilter(redact_smartapi_request_log)
load_dotenv()

app = FastAPI(title="Trading Market Data API")
app.include_router(classroom_router)
app.include_router(workspace_router)

CHART_DIR = Path(__file__).resolve().parent / "chart"
MARKET_TIMEZONE = timezone(timedelta(hours=5, minutes=30))
app.mount("/chart/assets", StaticFiles(directory=CHART_DIR), name="chart_assets")


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:3000"
    ],
    allow_methods=["*"],
    allow_headers=["*"]
)


sessions = {}
academy_feed_lock = threading.Lock()
academy_feed_id = None
academy_feed_date = None


@app.get("/api/chart-session")
def chart_session(request: Request, response: Response):
    user = current_user(request)
    if user["role"] != "student":
        raise HTTPException(403, "Sign in as a student to open the chart.")
    response.headers["Cache-Control"] = "no-store"
    academy_session = request.cookies[SESSION_COOKIE]
    market_session = next((key for key, value in reversed(sessions.copy().items())
                           if value.get("academy_session") == academy_session), None)
    return {
        "username": user["username"],
        "market_session": market_session,
        "academy_feed_configured": all(os.getenv(key) for key in (
            "ANGEL_API_KEY", "ANGEL_CLIENT_ID", "ANGEL_PIN", "ANGEL_TOTP_SECRET"
        )),
    }


class LoginRequest(BaseModel):
    api_key: SecretStr | None = None
    client_id: str | None = None
    pin: SecretStr | None = None
    totp: SecretStr | None = None
    totp_secret: SecretStr | None = None




@app.post("/api/connect")
def connect(data: LoginRequest, request: Request):


    ui_mode = any(
        value is not None
        for value in [
            data.api_key,
            data.client_id,
            data.pin,
            data.totp,
            data.totp_secret
        ]
    )

    if ui_mode:
        api_key = (
            data.api_key.get_secret_value()
            if data.api_key else None
        )
        client_id = data.client_id
        pin = (
            data.pin.get_secret_value()
            if data.pin else None
        )
        if data.totp is not None and data.totp_secret is not None:
            raise HTTPException(
                status_code=400,
                detail="Provide either a TOTP setup secret or a current TOTP code"
            )
        totp = data.totp.get_secret_value() if data.totp else None
        totp_secret = (
            data.totp_secret.get_secret_value()
            if data.totp_secret else None
        )

    else:
        api_key = os.getenv("ANGEL_API_KEY")
        client_id = os.getenv("ANGEL_CLIENT_ID")
        pin = os.getenv("ANGEL_PIN")

        totp = None
        totp_secret = os.getenv("ANGEL_TOTP_SECRET")

    if totp_secret:
        totp_secret = "".join(totp_secret.split())

    if not all([api_key, client_id, pin]) or not (totp or totp_secret):
        raise HTTPException(
            status_code=400,
            detail="Missing Angel One credentials"
        )

    if totp_secret:
        try:
            totp = pyotp.TOTP(totp_secret).now()
        except ValueError:
            if ui_mode:
                raise HTTPException(
                    status_code=400,
                    detail="Enter a valid TOTP setup secret from Angel One"
                ) from None
            raise HTTPException(
                status_code=500,
                detail="Invalid server TOTP configuration"
            ) from None

    try:
        smart = SmartConnect(api_key=api_key)

        response = smart.generateSession(
            client_id,
            pin,
            totp
        )

        if not response.get("status"):
            raise HTTPException(
                status_code=401,
                detail="Angel One authentication failed"
            )

        session_id = str(uuid4())

        sessions[session_id] = {
            "academy_session": request.cookies.get(SESSION_COOKIE) if ui_mode else None,
            "smart": smart,
            "api_key": api_key,
            "client_id": client_id,
            "jwt_token": response["data"]["jwtToken"],
            "feed_token": smart.getfeedToken()
        }

        return {
            "success": True,
            "session_id": session_id,
            "source": "frontend" if ui_mode else "env"
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=502,
            detail="Unable to connect to Angel One"
        )




@app.post("/api/chart-session/connect")
def connect_academy_feed(request: Request, response: Response):
    global academy_feed_id, academy_feed_date
    if current_user(request)["role"] != "student":
        raise HTTPException(403, "Sign in as a student to open the chart.")
    response.headers["Cache-Control"] = "no-store"
    with academy_feed_lock:
        today = datetime.now(MARKET_TIMEZONE).date()
        if academy_feed_date != today or academy_feed_id not in sessions:
            connection = connect(LoginRequest(), request)
            sessions.pop(academy_feed_id, None)
            academy_feed_id = connection["session_id"]
            academy_feed_date = today
        return {"session_id": academy_feed_id}


@app.get("/api/candles")
def get_candles(
    session_id: str,
    from_date: str,
    to_date: str,
    symbol_token: str = "99926000",
    exchange: str = "NSE",
    interval: str = "ONE_MINUTE"
):

    session = sessions.get(session_id)

    if not session:
        raise HTTPException(
            status_code=401,
            detail="Invalid session"
        )

    params = {
        "exchange": exchange,
        "symboltoken": symbol_token,
        "interval": interval,
        "fromdate": from_date,
        "todate": to_date
    }

    try:
        response = session["smart"].getCandleData(params)

        if not response.get("status"):
            raise HTTPException(
                status_code=502,
                detail="Unable to fetch candles"
            )

        candles = []

        for row in response.get("data") or []:
            candle_time = datetime.fromisoformat(row[0])
            if candle_time.tzinfo is None:
                candle_time = candle_time.replace(tzinfo=MARKET_TIMEZONE)
            candles.append({
                "time": int(candle_time.timestamp()),
                "open": row[1],
                "high": row[2],
                "low": row[3],
                "close": row[4],
                "volume": row[5]
            })

        return candles

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=502,
            detail="Market data request failed"
        )



@app.get("/api/instruments")
def search_instruments(session_id: str, q: str = Query(min_length=2, max_length=64)):
    session = sessions.get(session_id)
    if not session:
        raise HTTPException(status_code=401, detail="Invalid session")

    query = q.strip()
    if len(query) < 2:
        return []

    try:
        response = session["smart"].searchScrip("NSE", query)
        if not response.get("status"):
            raise ValueError("Angel One symbol lookup failed")
        stocks = {}
        for item in response.get("data") or []:
            symbol = item.get("tradingsymbol", "")
            token = str(item.get("symboltoken", ""))
            if symbol.endswith(("-EQ", "-BE", "-BZ")) and token.isdigit():
                # Keep the series suffix when it distinguishes the listing.
                stocks[token] = {"symbol": symbol.removesuffix("-EQ"), "token": token}
        return list(stocks.values())[:30]
    except Exception:
        raise HTTPException(status_code=502, detail="Stock search is temporarily unavailable") from None


@app.websocket("/ws/market")
async def live_market(
    websocket: WebSocket,
    session_id: str,
    symbol_token: str = "99926000",
    exchange_type: int = 1,
    include_volume: bool = False
):

    session = sessions.get(session_id)

    if not session:
        await websocket.close(code=1008)
        return

    await websocket.accept()

    loop = asyncio.get_running_loop()
    queue = asyncio.Queue(maxsize=1000)
    stopped = threading.Event()

    angel_ws = SmartWebSocketV2(
        session["jwt_token"],
        session["api_key"],
        session["client_id"],
        session["feed_token"]
    )
    # The SDK keeps this dictionary on its class. Each browser feed owns its subscription.
    angel_ws.input_request_dict = {}

    def enqueue(message):
        if stopped.is_set():
            return

        if queue.full():
            queue.get_nowait()

        queue.put_nowait(message)

    def publish(message):
        if not stopped.is_set():
            loop.call_soon_threadsafe(enqueue, message)

    def on_open(ws):
        if stopped.is_set():
            angel_ws.close_connection()
            return

        angel_ws.subscribe(
            "market_feed",
            SmartWebSocketV2.QUOTE if include_volume else SmartWebSocketV2.LTP_MODE,
            [
                {
                    "exchangeType": exchange_type,
                    "tokens": [symbol_token]
                }
            ]
        )
        publish({
            "type": "status",
            "state": "connected",
            "message": "Angel One feed connected"
        })

    def on_data(ws, message):


        price = message["last_traded_price"] / 100

        tick = {
            "type": "tick",
            "symbol_token": str(message["token"]),
            "price": price,
            "time": int(
                message["exchange_timestamp"] / 1000
            )
        }

        day_volume = message.get("volume_trade_for_the_day")
        if include_volume and isinstance(day_volume, int) and day_volume >= 0:
            tick["day_volume"] = day_volume

        publish(tick)

    def on_error(ws, error):
        publish({
            "type": "error",
            "message": "Angel One feed error"
        })

    def on_close(ws, *args):
        publish({
            "type": "status",
            "state": "disconnected",
            "message": "Angel One feed disconnected"
        })

    angel_ws.on_open = on_open
    angel_ws.on_data = on_data
    angel_ws.on_error = on_error
    angel_ws.on_close = on_close

    def run_feed():
        try:
            angel_ws.connect()
        except Exception:
            publish({
                "type": "error",
                "message": "Market feed connection failed"
            })
        finally:
            publish(None)


    thread = threading.Thread(
        target=run_feed,
        daemon=True
    )

    thread.start()

    async def send_ticks():
        while True:
            tick = await queue.get()
            if tick is None:
                await websocket.close(code=1011)
                return
            await websocket.send_json(tick)

    async def receive_messages():
        while True:
            await websocket.receive_text()

    tasks = [
        asyncio.create_task(send_ticks()),
        asyncio.create_task(receive_messages())
    ]

    try:
        await asyncio.wait(
            tasks,
            return_when=asyncio.FIRST_COMPLETED
        )

    finally:
        stopped.set()

        for task in tasks:
            task.cancel()

        await asyncio.gather(
            *tasks,
            return_exceptions=True
        )

        with suppress(Exception):
            await asyncio.to_thread(
                angel_ws.close_connection
            )


@app.get("/health")
def health():
    return {"status": "running"}
