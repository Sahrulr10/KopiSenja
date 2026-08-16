const timerSection = document.getElementById("timer-section");
const timerBar = document.getElementById("timer-bar");
const timerText = document.getElementById("timer-text");
const statusDesc = document.getElementById("status-desc");

let initialStatus = null;
let countdownInterval = null;

function pad(n) {
    return n.toString().padStart(2, "0");
}

function startCountdown(confirmedAtStr, estimasiMenit) {
    // confirmedAtStr dari SQLite format: "YYYY-MM-DD HH:MM:SS" (UTC)
    const confirmedAt = new Date(confirmedAtStr.replace(" ", "T") + "Z").getTime();
    const totalMs = estimasiMenit * 60 * 1000;
    const endAt = confirmedAt + totalMs;

    if (countdownInterval) clearInterval(countdownInterval);

    function tick() {
        const now = Date.now();
        const remaining = endAt - now;

        if (remaining <= 0) {
            timerBar.style.width = "100%";
            timerText.textContent = "Pesanan sudah siap!";
            clearInterval(countdownInterval);
            return;
        }

        const elapsed = totalMs - remaining;
        const percent = Math.min(100, Math.max(0, (elapsed / totalMs) * 100));
        timerBar.style.width = percent + "%";

        const minutes = Math.floor(remaining / 60000);
        const seconds = Math.floor((remaining % 60000) / 1000);
        timerText.textContent = pad(minutes) + ":" + pad(seconds);
    }

    tick();
    countdownInterval = setInterval(tick, 1000);
}

async function pollStatus() {
    try {
        const res = await fetch(`/api/order-status/${ORDER_ID}`);
        if (!res.ok) return;
        const data = await res.json();

        if (initialStatus === null) {
            initialStatus = data.status;
            if (data.status === "confirmed" && data.confirmed_at) {
                startCountdown(data.confirmed_at, data.estimasi_menit);
            }
            return;
        }

        // Status berubah sejak load terakhir -> reload untuk render ulang tampilan
        if (data.status !== initialStatus) {
            window.location.reload();
        }
    } catch (err) {
        console.error("Gagal cek status pesanan:", err);
    }
}

// Inisialisasi timer kalau halaman di-load langsung dalam status confirmed
if (timerSection && timerSection.style.display !== "none") {
    // ambil data awal dari API supaya dapat confirmed_at & estimasi_menit yang akurat
    pollStatus();
}

// Polling tiap 5 detik untuk deteksi perubahan status (dikonfirmasi/ditolak/selesai)
setInterval(pollStatus, 5000);
pollStatus();