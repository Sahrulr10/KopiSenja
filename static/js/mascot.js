(function () {
    const root = document.getElementById("senja-mascot");
    if (!root) return;

    const btn = root.querySelector(".mascot-btn");
    const bubble = document.getElementById("mascot-bubble");
    const pupils = root.querySelectorAll(".mascot-pupil");
    const menu = document.getElementById("mascot-menu");
    const chat = document.getElementById("senja-chat");
    const chatMessages = document.getElementById("chat-messages");
    const chatChips = document.getElementById("chat-chips");
    const chatClose = document.getElementById("chat-close");

    const SLEEP_AFTER = 45000; // ms tanpa aktivitas sebelum Senja tidur

    /* ==========================
       TEKS "HAI SENJA"
    ========================== */
    const HAI_MESSAGES = [
        "Hai juga! Aku Senja ☀️",
        "Hai hai! Kopi apa hari ini?",
        "Halo! Udah cek menu baru belum?",
        "Hehe, hai~ Semangat ya!",
        "Hai! Senja paling enak ditemani kopi"
    ];

    /* ==========================
       TANYA JAWAB (edit di sini)
       q      = pertanyaan (jadi tombol)
       a      = jawaban (\n = baris baru)
       action = tombol opsional di bawah jawaban
    ========================== */
    const FAQ = [
        {
            q: "Menu apa saja yang ada?",
            a: "Ada 3 kategori ya:\n Coffee: Americano, Cappuccino, Latte, Senja Brew, Macchiato, Mocha\n Non-Coffee: Matcha, Chocolate, Taro, Red Velvet\n Snacks: French Fries, Dimsum, Singkong Goreng, Sate Taichan",
            action: { label: "Lihat menu", target: "#store" }
        },
        {
            q: "Berapa kisaran harga?",
            a: "Harga mulai dari Rp 20.000 (Singkong Goreng) sampai Rp 32.000 (Red Velvet). Untuk minuman, harga yang tertera adalah ukuran Small. Medium tambah Rp 4.000 dan Large tambah Rp 8.000."
        },
        {
            q: "Bisa atur gula dan es?",
            a: "Bisa banget! Setiap minuman bisa kamu atur:\n• Gula: No, Less, atau Normal\n• Es: No, Less, atau Normal\n• Ukuran: Small, Medium, atau Large\nPilihannya muncul di keranjang dan wajib diisi dulu sebelum checkout."
        },
        {
            q: "Cara memesan?",
            a: "Gampang kok:\n1. Login dulu (bisa pakai Google)\n2. Klik Tambah ke Keranjang di menu favoritmu\n3. Buka keranjang, atur gula, es, dan ukuran untuk minuman\n4. Checkout, lalu pilih outlet, metode pembayaran, dan isi nomor telepon\n5. Tunggu pesananmu dikonfirmasi admin"
        },
        {
            q: "Pembayaran apa saja?",
            a: "Saat ini tersedia DANA, GoPay, OVO, dan ShopeePay."
        },
        {
            q: "Berapa lama pesanan jadi?",
            a: "Setelah pesananmu dikonfirmasi, admin outlet akan memberi estimasi waktu. Kamu bisa pantau progresnya di halaman status pesanan sampai pesananmu siap."
        },
        {
            q: "Di mana lokasi outlet?",
            a: "Kami punya 2 outlet:\nKopi Senja Bekasi: Jl. Karang Satria, Bekasi\n Kopi Senja Jakarta: Jl. Sudirman, Jakarta",
            action: { label: "Lihat lokasi", target: "#location" }
        },
        {
            q: "Jam buka?",
            a: "Kedua outlet buka setiap hari pukul 08:00 sampai 22:00."
        },
        {
            q: "Bisa delivery?",
            a: "Bisa. Di halaman checkout pilih Delivery, lalu konfirmasi alamat pengirimanmu. Kalau mau ambil sendiri, pilih Pickup dan tentukan outletnya."
        },
        {
            q: "Di mana voucher saya?",
            a: "Setelah login, klik avatarmu di pojok kanan atas lalu pilih My Voucher. Di HP, buka menu (ikon garis tiga) lalu pilih My Voucher."
        }
    ];

    const AVATAR = '<svg class="senja-avatar senja-avatar-sm" viewBox="0 0 40 40" aria-hidden="true"><use href="#senja-face"></use></svg>';

    const rand = (min, max) => Math.random() * (max - min) + min;
    const pick = list => list[Math.floor(Math.random() * list.length)];

    let menuOpen = false;
    let chatOpen = false;
    let botBusy = false;   // bot sedang "mengetik"
    let greeted = false;
    let lastMove = 0;

    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "false");

    /* ---------- bubble ---------- */
    let bubbleTimer;
    function say(text, ms = 3200) {
        if (chatOpen || menuOpen) return;
        bubble.textContent = text;
        bubble.classList.add("show");
        clearTimeout(bubbleTimer);
        bubbleTimer = setTimeout(() => bubble.classList.remove("show"), ms);
    }

    /* ---------- putar ulang class animasi ---------- */
    const classTimers = {};
    function playClass(cls, ms) {
        clearTimeout(classTimers[cls]);
        root.classList.remove(cls);
        void root.offsetWidth;
        root.classList.add(cls);
        classTimers[cls] = setTimeout(() => root.classList.remove(cls), ms);
    }

    /* ---------- partikel ---------- */
    function burst(chars, count) {
        for (let i = 0; i < count; i++) {
            const s = document.createElement("span");
            s.className = "mascot-spark";
            s.textContent = pick(chars);
            const angle = (Math.PI * 2 * i) / count + rand(-0.3, 0.3);
            const dist = rand(50, 85);
            s.style.setProperty("--dx", Math.cos(angle) * dist + "px");
            s.style.setProperty("--dy", Math.sin(angle) * dist - 15 + "px");
            s.style.color = pick(["#ffd27a", "#ff9a5c", "#ff7a8a", "#fff1c9"]);
            s.addEventListener("animationend", () => s.remove());
            root.appendChild(s);
        }
    }

    /* ---------- mata ---------- */
    function setPupils(x, y) {
        pupils.forEach(p => {
            p.style.transform = "translate(" + x + "px, " + y + "px)";
        });
    }

    if (window.matchMedia("(pointer: fine)").matches) {
        let busy = false;
        document.addEventListener("mousemove", e => {
            lastMove = Date.now();
            if (busy || chatOpen) return; // saat chat terbuka, Senja fokus ke chat
            busy = true;
            requestAnimationFrame(() => {
                const r = root.getBoundingClientRect();
                const dx = e.clientX - (r.left + r.width / 2);
                const dy = e.clientY - (r.top + r.height / 2);
                const dist = Math.hypot(dx, dy) || 1;
                const strength = Math.min(dist / 250, 1) * 3.2;
                setPupils((dx / dist) * strength, (dy / dist) * strength);
                busy = false;
            });
        }, { passive: true });
    }

    /* ---------- hover (mouse) ---------- */
    btn.addEventListener("pointerenter", e => {
        if (e.pointerType === "mouse") root.classList.add("is-hover");
    });
    btn.addEventListener("pointerleave", () => root.classList.remove("is-hover"));

    /* ==========================
       MENU PILIHAN
    ========================== */
    function openMenu() {
        menuOpen = true;
        bubble.classList.remove("show");
        menu.classList.add("show");
        btn.setAttribute("aria-expanded", "true");
    }

    function closeMenu() {
        menuOpen = false;
        menu.classList.remove("show");
        btn.setAttribute("aria-expanded", "false");
    }

    btn.addEventListener("click", () => {
        if (chatOpen) {
            closeChat();
            playClass("is-wiggle", 900);
            return;
        }
        if (menuOpen) {
            closeMenu();
            return;
        }
        playClass("is-jump", 650);
        openMenu();
    });

    menu.addEventListener("click", e => {
        const item = e.target.closest(".mascot-menu-item");
        if (!item) return;
        closeMenu();
        if (item.dataset.action === "ask") openChat();
        else sayHai();
    });

    document.addEventListener("pointerdown", e => {
        if (menuOpen && !root.contains(e.target)) closeMenu();
    });

    document.addEventListener("keydown", e => {
        if (e.key !== "Escape") return;
        if (chatOpen) closeChat();
        else if (menuOpen) closeMenu();
    });

    /* ==========================
       HAI SENJA
    ========================== */
    let haiTimes = [];
    function sayHai() {
        const now = Date.now();
        haiTimes = haiTimes.filter(t => now - t < 4000);
        haiTimes.push(now);

        if (haiTimes.length >= 5) {
            haiTimes = [];
            playClass("is-spin", 1100);
            burst(["✦", "★"], 8);
            say("Wuaaah, pusing~ 🌀", 2600);
            return;
        }

        playClass("is-jump", 650);
        playClass("is-happy", 1300);
        burst(["♥", "✦", "★"], 6);
        say(pick(HAI_MESSAGES));
    }

    /* ==========================
       CHAT "TANYAKAN SENJA"
    ========================== */
    function scrollChat() {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function addMessage(role, text, action) {
        const row = document.createElement("div");
        row.className = "chat-row " + role;

        if (role === "bot") row.insertAdjacentHTML("beforeend", AVATAR);

        const bubbleEl = document.createElement("div");
        bubbleEl.className = "chat-bubble";
        bubbleEl.textContent = text;

        if (action) {
            const wrap = document.createElement("div");
            wrap.className = "chat-actions";

            const a = document.createElement("button");
            a.type = "button";
            a.className = "chat-action";
            a.textContent = action.label;
            a.addEventListener("click", () => {
                const target = document.querySelector(action.target);
                if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
                if (window.innerWidth <= 768) closeChat(); // di HP, tutup supaya konten terlihat
            });

            wrap.appendChild(a);
            bubbleEl.appendChild(wrap);
        }

        row.appendChild(bubbleEl);
        chatMessages.appendChild(row);
        scrollChat();
    }

    function showTyping() {
        const row = document.createElement("div");
        row.className = "chat-row bot typing";
        row.innerHTML = AVATAR + '<div class="chat-bubble"><span class="dot"></span><span class="dot"></span><span class="dot"></span></div>';
        chatMessages.appendChild(row);
        scrollChat();
        return row;
    }

    function setChipsDisabled(state) {
        chatChips.classList.toggle("is-disabled", state);
    }

    // Senja bereaksi saat jawaban muncul
    function react() {
        playClass("is-jump", 650);
        playClass("is-happy", 1100);
        burst(["✦", "♥"], 4);
        if (chatOpen) setPupils(0, -3);
    }

    function botSay(text, action, thinkMs) {
        botBusy = true;
        setChipsDisabled(true);
        root.classList.add("is-thinking");
        setPupils(-2.6, -3.4);

        const typing = showTyping();

        setTimeout(() => {
            typing.remove();
            root.classList.remove("is-thinking");
            addMessage("bot", text, action);
            react();
            botBusy = false;
            setChipsDisabled(false);
        }, thinkMs);
    }

    function ask(item) {
        if (botBusy) return;
        addMessage("user", item.q);
        botSay(item.a, item.action, 650 + Math.min(item.a.length * 6, 900));
    }

    FAQ.forEach(item => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chat-chip";
        chip.textContent = item.q;
        chip.addEventListener("click", () => {
            if (botBusy) return;
            chip.classList.add("asked");
            ask(item);
        });
        chatChips.appendChild(chip);
    });

    function openChat() {
        chatOpen = true;
        bubble.classList.remove("show");
        chat.classList.add("open");
        chat.setAttribute("aria-hidden", "false");
        root.classList.add("is-chatting");
        setPupils(0, -3);
        playClass("is-wiggle", 900);

        if (!greeted) {
            greeted = true;
            botSay("Hai! Aku Senja ☀️ Pilih pertanyaan di bawah ya, aku siap bantu!", null, 700);
        }
    }

    function closeChat() {
        chatOpen = false;
        chat.classList.remove("open");
        chat.setAttribute("aria-hidden", "true");
        root.classList.remove("is-chatting", "is-thinking");
        setPupils(0, 0);
    }

    chatClose.addEventListener("click", closeChat);

    /* ==========================
       BEREAKSI SAAT TAMBAH KE KERANJANG
    ========================== */
    document.querySelectorAll(".add-cart").forEach(b => {
        b.addEventListener("click", () => {
            if (document.body.dataset.loggedIn !== "true") return;

            const card = b.closest(".coffee-card, .new-feature");
            const title = card ? card.querySelector("h3") : null;
            const name = title ? title.textContent.trim() : "Pesananmu";

            playClass("is-cheer", 900);
            playClass("is-happy", 1500);
            burst(["★", "✦", "♥"], 8);
            say(name + " masuk keranjang! 🎉");
        });
    });

    /* ==========================
       TIDUR & BANGUN
    ========================== */
    let sleepTimer;
    let lastActivity = 0;

    function fallAsleep() {
        // Jangan tidur saat menu atau chat sedang terbuka
        if (chatOpen || menuOpen) {
            sleepTimer = setTimeout(fallAsleep, SLEEP_AFTER);
            return;
        }
        root.classList.add("is-sleeping");
        say("Hoaam... ngantuk 😴", 2600);
    }

    function wake() {
        root.classList.remove("is-sleeping");
        playClass("is-jump", 650);
        say("Eh, kamu balik! ☀️", 2400);
    }

    function activity() {
        if (root.classList.contains("is-sleeping")) wake();

        const now = Date.now();
        if (now - lastActivity < 400) return;
        lastActivity = now;

        clearTimeout(sleepTimer);
        sleepTimer = setTimeout(fallAsleep, SLEEP_AFTER);
    }

    ["mousemove", "keydown", "scroll", "touchstart", "pointerdown"].forEach(ev => {
        window.addEventListener(ev, activity, { passive: true });
    });
    activity();

    /* ---------- gerakan kecil acak saat idle ---------- */
    function fidget() {
        if (!root.classList.contains("is-sleeping") && !chatOpen && !menuOpen) {
            if (Math.random() < 0.5) {
                playClass("is-wiggle", 900);
            } else if (Date.now() - lastMove > 3000) {
                setPupils(-3, 0.5);
                setTimeout(() => setPupils(3, 0.5), 700);
                setTimeout(() => setPupils(0, 0), 1500);
            }
        }
        setTimeout(fidget, rand(8000, 15000));
    }
    setTimeout(fidget, 6000);

    /* ---------- sapaan sesuai jam ---------- */
    function greeting() {
        const h = new Date().getHours();
        if (h >= 5 && h < 11) return "Selamat pagi! Kopi dulu yuk ☕";
        if (h >= 11 && h < 15) return "Selamat siang! Sudah makan belum?";
        if (h >= 15 && h < 19) return "Selamat sore! Waktunya kopi senja 🌇";
        return "Selamat malam! Masih melek? Kopi dulu ☕";
    }

    // Tunggu popup promo selesai dulu
    setTimeout(() => {
        playClass("is-wiggle", 900);
        playClass("is-happy", 1400);
        say(greeting(), 4200);
    }, 4500);

    /* ==========================
       NAIK/TURUN MENGIKUTI KERANJANG
    ========================== */
    const cartBar = document.getElementById("cart-mini-bar");
    const cartPanel = document.getElementById("cart-panel");
    let lowerTimer;

    function syncWithCart() {
        const active =
            (cartBar && cartBar.classList.contains("show")) ||
            (cartPanel && cartPanel.classList.contains("open"));

        clearTimeout(lowerTimer);

        if (active) {
            root.classList.add("cart-active");
        } else {
            lowerTimer = setTimeout(() => root.classList.remove("cart-active"), 700);
        }
    }

    const cartObserver = new MutationObserver(syncWithCart);
    [cartBar, cartPanel].forEach(el => {
        if (el) cartObserver.observe(el, { attributes: true, attributeFilter: ["class"] });
    });
    syncWithCart();
})();