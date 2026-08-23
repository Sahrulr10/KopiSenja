from flask import Flask, render_template, request, redirect, session, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
from requests_oauthlib import OAuth2Session
from dotenv import load_dotenv
import psycopg2
import psycopg2.extras
import json
import os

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

        conn = get_db()
        cursor = conn.cursor()

        cursor.execute("SELECT * FROM users WHERE email=%s", (email,))
        existing = cursor.fetchone()

        if existing:
            conn.close()
            return render_template("dashboard.html", register_error="Email sudah terdaftar.")

        hashed_password = generate_password_hash(password)
        cursor.execute(
            "INSERT INTO users (username, email, password) VALUES (%s, %s, %s) RETURNING id",
            (username, email, hashed_password)
        )
        new_id = cursor.fetchone()["id"]
        conn.commit()

        assign_welcome_vouchers(cursor, new_id)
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
    conn.close()

    return render_template("voucher.html", vouchers=vouchers)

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

    return render_template("admin.html", orders=orders_list, vouchers=vouchers)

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

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0")