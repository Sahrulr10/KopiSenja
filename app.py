from flask import Flask, render_template, request, redirect, session, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
from requests_oauthlib import OAuth2Session
from dotenv import load_dotenv
import psycopg2
import psycopg2.extras
import json
import os
from datetime import datetime
import secrets

load_dotenv()

app = Flask(__name__)
app.secret_key = os.environ.get("FLASK_SECRET_KEY")
app.config["SESSION_COOKIE_SECURE"] = False
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

os.environ["OAUTHLIB_INSECURE_TRANSPORT"] = "1"

DATABASE_URL = os.environ.get("DATABASE_URL")

# Google OAuth config
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET")
GOOGLE_REDIRECT_URI = os.environ.get("GOOGLE_REDIRECT_URI")
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo"
GOOGLE_SCOPE = [
    "openid",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/userinfo.profile"
]

def get_db():
    conn = psycopg2.connect(DATABASE_URL, cursor_factory=psycopg2.extras.RealDictCursor)
    return conn

def init_db():
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT,
        is_admin INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        google_id TEXT
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS orders (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        username TEXT NOT NULL,
        cart TEXT NOT NULL,
        total INTEGER NOT NULL,
        delivery_type TEXT NOT NULL DEFAULT 'pickup',
        outlet TEXT,
        address TEXT,
        payment TEXT NOT NULL,
        phone TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        estimasi_menit INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        confirmed_at TIMESTAMP
    )
    """)

    # --- VOUCHER SYSTEM ---
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS vouchers (
        id SERIAL PRIMARY KEY,
        code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        discount_type TEXT NOT NULL,
        discount_value INTEGER NOT NULL,
        max_discount INTEGER,
        min_purchase INTEGER NOT NULL DEFAULT 0,
        auto_assign_new_user BOOLEAN NOT NULL DEFAULT FALSE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        valid_until TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS user_vouchers (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        voucher_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'unused',
        assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        used_at TIMESTAMP,
        order_id INTEGER
    )
    """)

    cursor.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS voucher_id INTEGER")
    cursor.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_amount INTEGER DEFAULT 0")

    # Seed voucher welcome untuk user baru (50%, tanpa batas maksimal, tanpa minimal belanja)
    cursor.execute("""
        INSERT INTO vouchers (code, name, discount_type, discount_value, max_discount, min_purchase, auto_assign_new_user, is_active)
        VALUES ('WELCOME50', 'Voucher Pengguna Baru 50%', 'percent', 50, NULL, 0, TRUE, TRUE)
        ON CONFLICT (code) DO NOTHING
    """)

        # --- QUEST SYSTEM ---
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS quests (
        id SERIAL PRIMARY KEY,
        code TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        period_type TEXT NOT NULL DEFAULT 'once',
        reward_voucher_id INTEGER REFERENCES vouchers(id),
        video_url TEXT,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS user_quest_progress (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        quest_id INTEGER NOT NULL,
        period_key TEXT NOT NULL,
        progress_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'in_progress',
        completed_at TIMESTAMP,
        reward_user_voucher_id INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, quest_id, period_key)
    )
    """)

    cursor.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code TEXT")
    cursor.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by INTEGER")

    # Seed voucher reward khusus tiap quest
    quest_vouchers = [
        ("QUEST_INVITE20", "Voucher Ajak Teman 20%", "percent", 20, 20000, 0),
        ("QUEST_BUY5_15", "Voucher Belanja Rutin 15%", "percent", 15, 15000, 0),
        ("QUEST_CATEGORY10K", "Voucher Coba Semua Menu", "fixed", 10000, None, 0),
        ("QUEST_VIDEO5K", "Voucher Nonton Video", "fixed", 5000, None, 0),
        ("QUEST_SHARE5K", "Voucher Share Video", "fixed", 5000, None, 0),
    ]

    quest_voucher_ids = {}
    for code, name, dtype, dval, maxd, minp in quest_vouchers:
        cursor.execute("""
            INSERT INTO vouchers (code, name, discount_type, discount_value, max_discount, min_purchase, auto_assign_new_user, is_active)
            VALUES (%s, %s, %s, %s, %s, %s, FALSE, TRUE)
            ON CONFLICT (code) DO UPDATE SET code = EXCLUDED.code
            RETURNING id
        """, (code, name, dtype, dval, maxd, minp))
        quest_voucher_ids[code] = cursor.fetchone()["id"]

    # Seed 5 quest
    quest_defs = [
        ("INVITE_FRIEND", "Ajak Teman", "Ajak temanmu daftar di Kopi Senja pakai kode referralmu.", "unlimited", quest_voucher_ids["QUEST_INVITE20"], None),
        ("BUY_5_WEEK", "Belanja Rutin", "Selesaikan 5 pesanan terpisah dalam satu minggu.", "weekly", quest_voucher_ids["QUEST_BUY5_15"], None),
        ("BUY_ALL_CATEGORY", "Coba Semua Menu", "Pesan minimal 1 minuman dan 1 snack dalam satu pesanan.", "weekly", quest_voucher_ids["QUEST_CATEGORY10K"], None),
        ("WATCH_VIDEO", "Tonton Video", "Tonton video perkenalan Kopi Senja sampai selesai.", "once", quest_voucher_ids["QUEST_VIDEO5K"], "/video/kopisenja-promo.mp4"),
        ("SHARE_VIDEO", "Bagikan Video", "Bagikan video Kopi Senja ke media sosialmu.", "once", quest_voucher_ids["QUEST_SHARE5K"], "/video/kopisenja-promo.mp4"),
    ]

    for code, title, desc, period_type, voucher_id, video_url in quest_defs:
        cursor.execute("""
            INSERT INTO quests (code, title, description, period_type, reward_voucher_id, video_url, is_active)
            VALUES (%s, %s, %s, %s, %s, %s, TRUE)
            ON CONFLICT (code) DO UPDATE SET code = EXCLUDED.code
        """, (code, title, desc, period_type, voucher_id, video_url))

    # Backfill kode referral untuk user lama yang belum punya
    cursor.execute("SELECT id FROM users WHERE referral_code IS NULL")
    users_without_ref = cursor.fetchall()
    for u in users_without_ref:
        ref_code = f"KSJ{u['id']:04d}{secrets.token_hex(2).upper()}"
        cursor.execute("UPDATE users SET referral_code = %s WHERE id = %s", (ref_code, u["id"]))

    conn.commit()
    cursor.close()
    conn.close()

def assign_welcome_vouchers(cursor, user_id):
    cursor.execute("SELECT id FROM vouchers WHERE auto_assign_new_user = TRUE AND is_active = TRUE")
    vouchers_to_assign = cursor.fetchall()

    for v in vouchers_to_assign:
        cursor.execute(
            "INSERT INTO user_vouchers (user_id, voucher_id, status) VALUES (%s, %s, 'unused')",
            (user_id, v["id"])
        )

def grant_quest_reward(cursor, user_id, quest_code, period_key="lifetime"):
    cursor.execute("SELECT id, reward_voucher_id FROM quests WHERE code = %s AND is_active = TRUE", (quest_code,))
    quest = cursor.fetchone()
    if not quest:
        return

    cursor.execute("""
        SELECT id, status FROM user_quest_progress
        WHERE user_id = %s AND quest_id = %s AND period_key = %s
    """, (user_id, quest["id"], period_key))
    existing = cursor.fetchone()

    if existing and existing["status"] == "completed":
        return

    cursor.execute("""
        INSERT INTO user_vouchers (user_id, voucher_id, status)
        VALUES (%s, %s, 'unused')
        RETURNING id
    """, (user_id, quest["reward_voucher_id"]))
    new_voucher = cursor.fetchone()["id"]

    if existing:
        cursor.execute("""
            UPDATE user_quest_progress
            SET status = 'completed', completed_at = CURRENT_TIMESTAMP, reward_user_voucher_id = %s
            WHERE id = %s
        """, (new_voucher, existing["id"]))
    else:
        cursor.execute("""
            INSERT INTO user_quest_progress (user_id, quest_id, period_key, status, completed_at, reward_user_voucher_id)
            VALUES (%s, %s, %s, 'completed', CURRENT_TIMESTAMP, %s)
        """, (user_id, quest["id"], period_key, new_voucher))

def get_week_key(dt=None):
    dt = dt or datetime.now()
    year, week, _ = dt.isocalendar()
    return f"{year}-W{week:02d}"


def check_shopping_quests(cursor, user_id, cart):
    week_key = get_week_key()

    # --- QUEST: BUY_5_WEEK (5 pesanan terpisah dalam satu minggu kalender) ---
    cursor.execute("SELECT id FROM quests WHERE code = 'BUY_5_WEEK' AND is_active = TRUE")
    quest_buy5 = cursor.fetchone()

    if quest_buy5:
        cursor.execute("""
            SELECT id, progress_count, status FROM user_quest_progress
            WHERE user_id = %s AND quest_id = %s AND period_key = %s
        """, (user_id, quest_buy5["id"], week_key))
        progress = cursor.fetchone()

        if not progress:
            cursor.execute("""
                INSERT INTO user_quest_progress (user_id, quest_id, period_key, progress_count, status)
                VALUES (%s, %s, %s, 1, 'in_progress')
            """, (user_id, quest_buy5["id"], week_key))
        elif progress["status"] != "completed":
            new_count = progress["progress_count"] + 1

            if new_count >= 5:
                cursor.execute("""
                    INSERT INTO user_vouchers (user_id, voucher_id, status)
                    VALUES (%s, (SELECT reward_voucher_id FROM quests WHERE id = %s), 'unused')
                    RETURNING id
                """, (user_id, quest_buy5["id"]))
                new_voucher = cursor.fetchone()["id"]

                cursor.execute("""
                    UPDATE user_quest_progress
                    SET progress_count = %s, status = 'completed', completed_at = CURRENT_TIMESTAMP, reward_user_voucher_id = %s
                    WHERE id = %s
                """, (new_count, new_voucher, progress["id"]))
            else:
                cursor.execute("""
                    UPDATE user_quest_progress SET progress_count = %s WHERE id = %s
                """, (new_count, progress["id"]))

    # --- QUEST: BUY_ALL_CATEGORY (drink + snack dalam 1 pesanan yang sama) ---
    categories_in_cart = set(item.get("category") for item in cart)

    if "drink" in categories_in_cart and "snack" in categories_in_cart:
        grant_quest_reward(cursor, user_id, "BUY_ALL_CATEGORY", period_key=week_key)

def compute_cart_subtotal(cart):
    return sum(item["final_price"] * item["qty"] for item in cart)

init_db()

@app.template_filter('fromjson')
def fromjson_filter(value):
    return json.loads(value)

@app.route("/")
def home():
    return render_template("dashboard.html")

@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "POST":
        username = request.form["username"]
        email = request.form["email"]
        password = request.form["password"]
        ref_code = request.form.get("ref_code", "").strip().upper() or None

        conn = get_db()
        cursor = conn.cursor()

        cursor.execute("SELECT * FROM users WHERE email=%s", (email,))
        existing = cursor.fetchone()

        if existing:
            conn.close()
            return render_template("dashboard.html", register_error="Email sudah terdaftar.")

        referred_by_id = None
        if ref_code:
            cursor.execute("SELECT id FROM users WHERE referral_code = %s", (ref_code,))
            referrer = cursor.fetchone()
            if referrer:
                referred_by_id = referrer["id"]

        hashed_password = generate_password_hash(password)
        new_referral_code = f"KSJ{secrets.token_hex(4).upper()}"

        cursor.execute(
            "INSERT INTO users (username, email, password, referral_code, referred_by) VALUES (%s, %s, %s, %s, %s) RETURNING id",
            (username, email, hashed_password, new_referral_code, referred_by_id)
        )
        new_id = cursor.fetchone()["id"]
        conn.commit()

        assign_welcome_vouchers(cursor, new_id)

        if referred_by_id:
            grant_quest_reward(cursor, referred_by_id, "INVITE_FRIEND", period_key=f"invite-{new_id}")
            grant_quest_reward(cursor, new_id, "INVITE_FRIEND", period_key=f"invited-{new_id}")

        conn.commit()

        cursor.execute("SELECT * FROM users WHERE id=%s", (new_id,))
        user = cursor.fetchone()
        conn.close()

        session["user"] = user["username"]
        session["user_id"] = user["id"]
        session["is_admin"] = bool(user["is_admin"])
        return redirect("/dashboard")

    return redirect("/dashboard")

@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        email = request.form["email"]
        password = request.form["password"]

        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM users WHERE email=%s", (email,))
        user = cursor.fetchone()
        conn.close()

        if user and user["password"] and check_password_hash(user["password"], password):
            session["user"] = user["username"]
            session["user_id"] = user["id"]
            session["is_admin"] = bool(user["is_admin"])
            return redirect("/dashboard")
        else:
            return render_template("dashboard.html", login_error="Email atau password salah.")

    return redirect("/dashboard")

# GOOGLE LOGIN
@app.route("/login/google")
def login_google():
    oauth = OAuth2Session(GOOGLE_CLIENT_ID, scope=GOOGLE_SCOPE, redirect_uri=GOOGLE_REDIRECT_URI)
    authorization_url, state = oauth.authorization_url(GOOGLE_AUTH_URL, access_type="offline")
    session["oauth_state"] = state
    print("REDIRECT URI:", GOOGLE_REDIRECT_URI)
    print("AUTH URL:", authorization_url)
    return redirect(authorization_url)

# GOOGLE CALLBACK
@app.route("/auth/google/callback")
def google_callback():
    try:
        oauth = OAuth2Session(
            GOOGLE_CLIENT_ID,
            state=session.get("oauth_state"),
            redirect_uri=GOOGLE_REDIRECT_URI
        )
        token = oauth.fetch_token(
            GOOGLE_TOKEN_URL,
            client_secret=GOOGLE_CLIENT_SECRET,
            authorization_response=request.url
        )

        userinfo = oauth.get(GOOGLE_USERINFO_URL).json()
        print("USERINFO:", userinfo)

        email = userinfo.get("email")
        username = userinfo.get("name", email.split("@")[0])
        google_id = userinfo.get("id")

        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM users WHERE email=%s", (email,))
        user = cursor.fetchone()

        if not user:
            cursor.execute(
                "INSERT INTO users (username, email, password, google_id) VALUES (%s, %s, %s, %s) RETURNING id",
                (username, email, "", google_id)
            )
            new_id = cursor.fetchone()["id"]
            conn.commit()

            assign_welcome_vouchers(cursor, new_id)
            conn.commit()

            cursor.execute("SELECT * FROM users WHERE id=%s", (new_id,))
            user = cursor.fetchone()
        else:
            cursor.execute("UPDATE users SET google_id=%s WHERE email=%s", (google_id, email))
            conn.commit()

        session["user"] = user["username"]
        session["user_id"] = user["id"]
        session["is_admin"] = bool(user["is_admin"])
        conn.close()

        return redirect("/dashboard")

    except Exception as e:
        print("GOOGLE ERROR:", e)
        return redirect("/dashboard")

@app.route("/logout")
def logout():
    session.clear()
    return redirect("/")

@app.route("/dashboard")
def dashboard():
    return render_template("dashboard.html")

@app.route("/profile")
def profile():
    if "user" not in session:
        return redirect("/dashboard")

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE id=%s", (session["user_id"],))
    user = cursor.fetchone()
    cursor.execute("SELECT * FROM orders WHERE user_id=%s ORDER BY created_at DESC", (session["user_id"],))
    orders = cursor.fetchall()

    cursor.execute("""
        SELECT uv.id AS user_voucher_id, uv.status, uv.used_at,
               v.code, v.name, v.discount_type, v.discount_value, v.max_discount, v.min_purchase
        FROM user_vouchers uv
        JOIN vouchers v ON v.id = uv.voucher_id
        WHERE uv.user_id = %s
        ORDER BY uv.assigned_at DESC
    """, (session["user_id"],))
    vouchers = cursor.fetchall()

    conn.close()

    orders_list = []
    for o in orders:
        orders_list.append({
            "id": o["id"],
            "cart": json.loads(o["cart"]),
            "total": o["total"],
            "delivery_type": o["delivery_type"],
            "outlet": o["outlet"],
            "address": o["address"],
            "payment": o["payment"],
            "status": o["status"],
            "created_at": o["created_at"]
        })

    return render_template("profile.html", user=user, orders=orders_list, vouchers=vouchers)

@app.route("/voucher")
def voucher_page():
    if "user" not in session:
        return redirect("/dashboard")

    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT uv.id AS user_voucher_id, uv.status, uv.used_at,
               v.code, v.name, v.discount_type, v.discount_value, v.max_discount, v.min_purchase
        FROM user_vouchers uv
        JOIN vouchers v ON v.id = uv.voucher_id
        WHERE uv.user_id = %s
        ORDER BY uv.assigned_at DESC
    """, (session["user_id"],))
    vouchers = cursor.fetchall()

    cursor.execute("SELECT referral_code FROM users WHERE id = %s", (session["user_id"],))
    referral_code = cursor.fetchone()["referral_code"]

    cursor.execute("SELECT COUNT(*) AS cnt FROM users WHERE referred_by = %s", (session["user_id"],))
    invite_count = cursor.fetchone()["cnt"]

    week_key = get_week_key()

    cursor.execute("""
        SELECT uqp.progress_count, uqp.status
        FROM user_quest_progress uqp
        JOIN quests q ON q.id = uqp.quest_id
        WHERE uqp.user_id = %s AND q.code = 'BUY_5_WEEK' AND uqp.period_key = %s
    """, (session["user_id"], week_key))
    buy5 = cursor.fetchone()

    cursor.execute("""
        SELECT uqp.status
        FROM user_quest_progress uqp
        JOIN quests q ON q.id = uqp.quest_id
        WHERE uqp.user_id = %s AND q.code = 'BUY_ALL_CATEGORY' AND uqp.period_key = %s
    """, (session["user_id"], week_key))
    category = cursor.fetchone()

    cursor.execute("""
        SELECT q.code, uqp.status
        FROM user_quest_progress uqp
        JOIN quests q ON q.id = uqp.quest_id
        WHERE uqp.user_id = %s AND q.code IN ('WATCH_VIDEO','SHARE_VIDEO') AND uqp.period_key = 'lifetime'
    """, (session["user_id"],))
    video_status = {row["code"]: row["status"] for row in cursor.fetchall()}

    cursor.execute("SELECT video_url FROM quests WHERE code = 'WATCH_VIDEO'")
    video_url_row = cursor.fetchone()

    conn.close()

    quests = {
        "referral_code": referral_code,
        "invite_count": invite_count,
        "buy5_count": buy5["progress_count"] if buy5 else 0,
        "buy5_completed": buy5["status"] == "completed" if buy5 else False,
        "category_completed": category["status"] == "completed" if category else False,
        "watch_completed": video_status.get("WATCH_VIDEO") == "completed",
        "share_completed": video_status.get("SHARE_VIDEO") == "completed",
        "video_url": video_url_row["video_url"] if video_url_row else None
    }

    return render_template("voucher.html", vouchers=vouchers, quests=quests)

@app.route("/settings")
def settings():
    if "user" not in session:
        return redirect("/dashboard")
    return render_template("settings.html")

@app.route("/checkout", methods=["POST"])
def checkout():
    if "user" not in session:
        return redirect("/dashboard")

    cart_data = request.form.get("cart_data", "[]")
    cart = json.loads(cart_data)

    SIZE_PRICE = {"Small": 0, "Medium": 4000, "Large": 8000}

    for item in cart:
        size_extra = SIZE_PRICE.get(item.get("size", "Small"), 0) if item.get("category") == "drink" else 0
        item["final_price"] = item["price"] + size_extra

    total = compute_cart_subtotal(cart)

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT uv.id AS user_voucher_id, v.code, v.name,
               v.discount_type, v.discount_value, v.max_discount, v.min_purchase
        FROM user_vouchers uv
        JOIN vouchers v ON v.id = uv.voucher_id
        WHERE uv.user_id = %s AND uv.status = 'unused' AND v.is_active = TRUE
        ORDER BY uv.assigned_at DESC
    """, (session["user_id"],))
    vouchers = cursor.fetchall()
    conn.close()

    return render_template("checkout.html", cart=cart, total=total, vouchers=vouchers)

@app.route("/order", methods=["POST"])
def order():
    if "user" not in session:
        return redirect("/dashboard")

    delivery_type = request.form.get("delivery_type", "pickup")
    outlet = request.form.get("outlet") or None
    address = request.form.get("address") or None
    payment = request.form.get("payment")
    phone = request.form.get("phone")
    cart_data = request.form.get("cart_data", "[]")
    voucher_user_id = request.form.get("voucher_user_id") or None

    if delivery_type not in ("pickup", "delivery"):
        delivery_type = "pickup"

    if delivery_type == "pickup" and not outlet:
        return redirect("/checkout")

    if delivery_type == "delivery" and not address:
        return redirect("/checkout")

    cart = json.loads(cart_data)
    subtotal = compute_cart_subtotal(cart)

    DELIVERY_FEE = 8000
    delivery_fee = DELIVERY_FEE if delivery_type == "delivery" else 0

    conn = get_db()
    cursor = conn.cursor()

    discount_amount = 0
    voucher_id_to_mark = None

    if voucher_user_id:
        cursor.execute("""
            SELECT uv.id AS user_voucher_id, uv.status, v.discount_type,
                   v.discount_value, v.max_discount, v.min_purchase, v.is_active
            FROM user_vouchers uv
            JOIN vouchers v ON v.id = uv.voucher_id
            WHERE uv.id = %s AND uv.user_id = %s
        """, (voucher_user_id, session["user_id"]))
        uv = cursor.fetchone()

        if uv and uv["status"] == "unused" and uv["is_active"] and subtotal >= uv["min_purchase"]:
            if uv["discount_type"] == "percent":
                discount_amount = subtotal * uv["discount_value"] // 100
                if uv["max_discount"]:
                    discount_amount = min(discount_amount, uv["max_discount"])
            else:
                discount_amount = min(uv["discount_value"], subtotal)

            voucher_id_to_mark = uv["user_voucher_id"]

    final_total = subtotal - discount_amount + delivery_fee

    cursor.execute("""
        INSERT INTO orders (user_id, username, cart, total, delivery_type, outlet, address, payment, phone, status, voucher_id, discount_amount)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, 'pending', %s, %s)
        RETURNING id
    """, (
        session["user_id"],
        session["user"],
        cart_data,
        final_total,
        delivery_type,
        outlet,
        address,
        payment,
        phone,
        voucher_id_to_mark,
        discount_amount
    ))
    order_id = cursor.fetchone()["id"]

    if voucher_id_to_mark:
        cursor.execute("""
            UPDATE user_vouchers SET status = 'used', used_at = CURRENT_TIMESTAMP, order_id = %s
            WHERE id = %s
        """, (order_id, voucher_id_to_mark))

    check_shopping_quests(cursor, session["user_id"], cart)

    conn.commit()
    conn.close()

    return redirect(f"/order-status/{order_id}")

@app.route("/order-status/<int:order_id>")
def order_status(order_id):
    if "user" not in session:
        return redirect("/dashboard")

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM orders WHERE id=%s AND user_id=%s",
                   (order_id, session["user_id"]))
    order = cursor.fetchone()
    conn.close()

    if not order:
        return redirect("/dashboard")

    return render_template("order_status.html", order=order)

@app.route("/api/order-status/<int:order_id>")
def api_order_status(order_id):
    if "user" not in session:
        return jsonify({"error": "unauthorized"}), 401

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT status, estimasi_menit, delivery_type, outlet, address, confirmed_at FROM orders WHERE id=%s AND user_id=%s",
                   (order_id, session["user_id"]))
    order = cursor.fetchone()
    conn.close()

    if not order:
        return jsonify({"error": "not found"}), 404

    return jsonify({
        "status": order["status"],
        "estimasi_menit": order["estimasi_menit"],
        "delivery_type": order["delivery_type"],
        "outlet": order["outlet"],
        "address": order["address"],
        "confirmed_at": order["confirmed_at"].isoformat() + "Z" if order["confirmed_at"] else None
    })

@app.route("/admin")
def admin():
    if not session.get("is_admin"):
        return redirect("/dashboard")

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM orders ORDER BY created_at DESC")
    orders = cursor.fetchall()

    cursor.execute("SELECT * FROM vouchers ORDER BY created_at DESC")
    vouchers = cursor.fetchall()

    cursor.execute("""
        SELECT q.id, q.code, q.title, q.description, q.is_active AS quest_active,
               v.id AS voucher_id, v.discount_type, v.discount_value, v.max_discount, v.min_purchase
        FROM quests q
        JOIN vouchers v ON v.id = q.reward_voucher_id
        ORDER BY q.id
    """)
    quests_admin = cursor.fetchall()

    conn.close()

    orders_list = []
    for o in orders:
        orders_list.append({
            "id": o["id"],
            "username": o["username"],
            "cart": json.loads(o["cart"]),
            "total": o["total"],
            "delivery_type": o["delivery_type"],
            "outlet": o["outlet"],
            "address": o["address"],
            "payment": o["payment"],
            "phone": o["phone"],
            "status": o["status"],
            "estimasi_menit": o["estimasi_menit"],
            "created_at": o["created_at"]
        })

        return render_template("admin.html", orders=orders_list, vouchers=vouchers, quests_admin=quests_admin)

@app.route("/admin/voucher/create", methods=["POST"])
def admin_voucher_create():
    if not session.get("is_admin"):
        return redirect("/dashboard")

    code = request.form.get("code", "").strip().upper()
    name = request.form.get("name", "").strip()
    discount_type = request.form.get("discount_type")
    discount_value = request.form.get("discount_value")
    max_discount = request.form.get("max_discount") or None
    min_purchase = request.form.get("min_purchase") or 0
    auto_assign = "auto_assign_new_user" in request.form

    if not code or not name or discount_type not in ("percent", "fixed") or not discount_value:
        return redirect("/admin")

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO vouchers (code, name, discount_type, discount_value, max_discount, min_purchase, auto_assign_new_user, is_active)
        VALUES (%s, %s, %s, %s, %s, %s, %s, TRUE)
        ON CONFLICT (code) DO NOTHING
    """, (
        code, name, discount_type, int(discount_value),
        int(max_discount) if max_discount else None,
        int(min_purchase), auto_assign
    ))
    conn.commit()
    conn.close()

    return redirect("/admin")


@app.route("/admin/voucher/toggle/<int:voucher_id>", methods=["POST"])
def admin_voucher_toggle(voucher_id):
    if not session.get("is_admin"):
        return redirect("/dashboard")

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("UPDATE vouchers SET is_active = NOT is_active WHERE id = %s", (voucher_id,))
    conn.commit()
    conn.close()

    return redirect("/admin")


@app.route("/admin/voucher/delete/<int:voucher_id>", methods=["POST"])
def admin_voucher_delete(voucher_id):
    if not session.get("is_admin"):
        return redirect("/dashboard")

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM vouchers WHERE id = %s", (voucher_id,))
    conn.commit()
    conn.close()

    return redirect("/admin")

@app.route("/admin/confirm/<int:order_id>", methods=["POST"])
def admin_confirm(order_id):
    if not session.get("is_admin"):
        return jsonify({"error": "unauthorized"}), 401

    estimasi = request.form.get("estimasi", 10)

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        UPDATE orders SET status='confirmed', estimasi_menit=%s, confirmed_at=CURRENT_TIMESTAMP
        WHERE id=%s
    """, (int(estimasi), order_id))
    conn.commit()
    conn.close()

    return redirect("/admin")

@app.route("/admin/reject/<int:order_id>", methods=["POST"])
def admin_reject(order_id):
    if not session.get("is_admin"):
        return jsonify({"error": "unauthorized"}), 401

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("UPDATE orders SET status='rejected' WHERE id=%s", (order_id,))
    conn.commit()
    conn.close()

    return redirect("/admin")

@app.route("/admin/complete/<int:order_id>", methods=["POST"])
def admin_complete(order_id):
    if not session.get("is_admin"):
        return jsonify({"error": "unauthorized"}), 401

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("UPDATE orders SET status='completed' WHERE id=%s", (order_id,))
    conn.commit()
    conn.close()

    return redirect("/admin")

@app.route("/admin/voucher/broadcast/<int:voucher_id>", methods=["POST"])
def admin_voucher_broadcast(voucher_id):
    if not session.get("is_admin"):
        return redirect("/dashboard")

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO user_vouchers (user_id, voucher_id, status)
        SELECT u.id, %s, 'unused'
        FROM users u
        WHERE NOT EXISTS (
            SELECT 1 FROM user_vouchers uv
            WHERE uv.user_id = u.id AND uv.voucher_id = %s
        )
    """, (voucher_id, voucher_id))
    conn.commit()
    conn.close()

    return redirect("/admin")

@app.route("/admin/quest/update/<int:quest_id>", methods=["POST"])
def admin_quest_update(quest_id):
    if not session.get("is_admin"):
        return redirect("/dashboard")

    discount_type = request.form.get("discount_type")
    discount_value = request.form.get("discount_value")
    max_discount = request.form.get("max_discount") or None
    min_purchase = request.form.get("min_purchase") or 0

    if discount_type not in ("percent", "fixed") or not discount_value:
        return redirect("/admin")

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT reward_voucher_id FROM quests WHERE id = %s", (quest_id,))
    q = cursor.fetchone()

    if q:
        cursor.execute("""
            UPDATE vouchers SET discount_type = %s, discount_value = %s, max_discount = %s, min_purchase = %s
            WHERE id = %s
        """, (
            discount_type, int(discount_value),
            int(max_discount) if max_discount else None,
            int(min_purchase), q["reward_voucher_id"]
        ))
        conn.commit()

    conn.close()
    return redirect("/admin")


@app.route("/admin/quest/toggle/<int:quest_id>", methods=["POST"])
def admin_quest_toggle(quest_id):
    if not session.get("is_admin"):
        return redirect("/dashboard")

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("UPDATE quests SET is_active = NOT is_active WHERE id = %s", (quest_id,))
    conn.commit()
    conn.close()

    return redirect("/admin")

@app.route("/api/quest/video-complete", methods=["POST"])
def api_quest_video_complete():
    if "user" not in session:
        return jsonify({"error": "unauthorized"}), 401

    conn = get_db()
    cursor = conn.cursor()
    grant_quest_reward(cursor, session["user_id"], "WATCH_VIDEO", period_key="lifetime")
    conn.commit()
    conn.close()

    return jsonify({"success": True})


@app.route("/api/quest/share-video", methods=["POST"])
def api_quest_share_video():
    if "user" not in session:
        return jsonify({"error": "unauthorized"}), 401

    conn = get_db()
    cursor = conn.cursor()
    grant_quest_reward(cursor, session["user_id"], "SHARE_VIDEO", period_key="lifetime")
    conn.commit()
    conn.close()

    return jsonify({"success": True})

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0")