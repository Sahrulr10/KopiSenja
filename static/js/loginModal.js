// Elemen modal
const loginModal = document.getElementById('login-modal');
const registerModal = document.getElementById('register-modal');
const openLoginBtn = document.getElementById('open-login');
const closeLoginBtn = document.getElementById('close-login');
const closeRegisterBtn = document.getElementById('close-register');
const switchToRegister = document.getElementById('switch-to-register');
const switchToLogin = document.getElementById('switch-to-login');

// Buka login
if (openLoginBtn) {
    openLoginBtn.addEventListener('click', (e) => {
        e.preventDefault();
        loginModal.classList.add('show');
    });
}

// Tutup login
closeLoginBtn.addEventListener('click', () => {
    loginModal.classList.remove('show');
});

// Tutup register
closeRegisterBtn.addEventListener('click', () => {
    registerModal.classList.remove('show');
});

// Klik overlay tutup modal
loginModal.addEventListener('click', (e) => {
    if (e.target === loginModal) loginModal.classList.remove('show');
});

registerModal.addEventListener('click', (e) => {
    if (e.target === registerModal) registerModal.classList.remove('show');
});

// Switch ke register
if (switchToRegister) {
    switchToRegister.addEventListener('click', (e) => {
        e.preventDefault();
        loginModal.classList.remove('show');
        registerModal.classList.add('show');
    });
}

// Switch ke login
if (switchToLogin) {
    switchToLogin.addEventListener('click', (e) => {
        e.preventDefault();
        registerModal.classList.remove('show');
        loginModal.classList.add('show');
    });
}

// Fungsi notifikasi popup
function showNotif(message, type = 'error') {
    const popup = document.getElementById('notif-popup');
    const icon = document.getElementById('notif-icon');
    const msg = document.getElementById('notif-message');

    popup.classList.remove('hidden', 'success', 'error');
    popup.classList.add(type);
    icon.textContent = type === 'success' ? '✓' : '✕';
    msg.textContent = message;

    // Paksa reflow agar animasi berjalan
    popup.offsetHeight;
    popup.classList.add('show');

    setTimeout(() => {
        popup.classList.remove('show');
        setTimeout(() => popup.classList.add('hidden'), 400);
    }, 3000);
}

// Cek flash message dari Flask (login/register gagal)
document.addEventListener('DOMContentLoaded', () => {
    const flashData = document.body.dataset;

    if (flashData.loginError) {
        showNotif(flashData.loginError, 'error');
    }
    if (flashData.registerError) {
        showNotif(flashData.registerError, 'error');
        registerModal.classList.add('show');
    }
    if (flashData.loginSuccess) {
        showNotif(flashData.loginSuccess, 'success');
    }
});