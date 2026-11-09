(function () {
    const root = document.getElementById("senja-mascot");
    if (!root) return;

    const btn = root.querySelector(".mascot-btn");
    const bubble = document.getElementById("mascot-bubble");
    const pupils = root.querySelectorAll(".mascot-pupil");

    const SLEEP_AFTER = 45000; // ms tanpa aktivitas sebelum Senja tidur

    const CLICK_MESSAGES = [
        "Halo! Aku Senja",
        "Kopi apa hari ini?",
        "Hehe, geli~",
        "Udah cek menu baru belum?",
        "Senja paling enak ditemani kopi",
        "Semangat ya!"
    ];

    const rand = (min, max) => Math.random() * (max - min) + min;
    const pick = list => list[Math.floor(Math.random() * list.length)];

    /* ---------- bubble ---------- */
    let bubbleTimer;
    function say(text, ms = 3200) {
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

    let lastMove = 0;
    if (window.matchMedia("(pointer: fine)").matches) {
        let busy = false;
        document.addEventListener("mousemove", e => {
            lastMove = Date.now();
            if (busy) return;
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

    /* ---------- klik ---------- */
    let clicks = [];
    btn.addEventListener("click", () => {
        const now = Date.now();
        clicks = clicks.filter(t => now - t < 3000);
        clicks.push(now);

        if (clicks.length >= 5) {
            clicks = [];
            playClass("is-spin", 1100);
            burst(["✦", "★"], 8);
            say("Wuaaah, pusing~", 2600);
            return;
        }

        playClass("is-jump", 650);
        playClass("is-happy", 1300);
        burst(["♥", "✦", "★"], 6);
        say(pick(CLICK_MESSAGES));
    });

    /* ---------- bereaksi saat user menambah ke keranjang ---------- */
    document.querySelectorAll(".add-cart").forEach(b => {
        b.addEventListener("click", () => {
            if (document.body.dataset.loggedIn !== "true") return;

            const card = b.closest(".coffee-card, .new-feature");
            const title = card ? card.querySelector("h3") : null;
            const name = title ? title.textContent.trim() : "Pesananmu";

            playClass("is-cheer", 900);
            playClass("is-happy", 1500);
            burst(["★", "✦", "♥"], 8);
            say(name + " masuk keranjang!");
        });
    });

    /* ---------- tidur & bangun ---------- */
    let sleepTimer;
    let lastActivity = 0;

    function fallAsleep() {
        root.classList.add("is-sleeping");
        say("Hoaam... ngantuk", 2600);
    }

    function wake() {
        root.classList.remove("is-sleeping");
        playClass("is-jump", 650);
        say("Eh, kamu balik!", 2400);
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
        if (!root.classList.contains("is-sleeping")) {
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
        if (h >= 5 && h < 11) return "Selamat pagi! Kopi dulu yuk";
        if (h >= 11 && h < 15) return "Selamat siang! Sudah makan belum?";
        if (h >= 15 && h < 19) return "Selamat sore! Waktunya kopi senja";
        return "Selamat malam! Masih melek? Kopi dulu";
    }

    // Tunggu popup promo selesai dulu
    setTimeout(() => {
        playClass("is-wiggle", 900);
        playClass("is-happy", 1400);
        say(greeting(), 4200);
    }, 4500);
})();