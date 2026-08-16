const isLoggedIn = document.body.dataset.loggedIn === "true";
const cartPanel = document.getElementById("cart-panel");
const cartMiniBar = document.getElementById("cart-mini-bar");
const cartMiniCount = document.getElementById("cart-mini-count");
const cartMiniTotal = document.getElementById("cart-mini-total");
const cartItems = document.getElementById("cart-items");
const buttons = document.querySelectorAll(".add-cart");
const toast = document.getElementById("toast");

let cart = [];
let miniBarVisible = false;

// Pilihan untuk minuman
const SUGAR_OPTIONS = ["No Sugar", "Less Sugar", "Normal Sugar"];
const ICE_OPTIONS = ["No Ice", "Less Ice", "Normal Ice"];
const SIZE_OPTIONS = ["Small", "Medium", "Large"];

const SIZE_PRICE = {
    "Small": 0,
    "Medium": 4000,
    "Large": 8000
};

function getItemPrice(item) {
    const basePrice = item.price;
    const sizeExtra = item.category === "drink" && item.size ? (SIZE_PRICE[item.size] || 0) : 0;
    return basePrice + sizeExtra;
}

function getItemTotal(item) {
    return getItemPrice(item) * item.qty;
}

function saveCart() {
    localStorage.setItem("cart", JSON.stringify(cart));
}

function showMiniBar() {
    if (miniBarVisible) return;
    miniBarVisible = true;
    setTimeout(() => cartMiniBar.classList.add("show"), 10);
}

function hideMiniBar() {
    miniBarVisible = false;
    cartMiniBar.classList.remove("show");
}

function updateMiniBar() {
    const totalItems = cart.reduce((sum, i) => sum + i.qty, 0);
    const totalPrice = cart.reduce((sum, i) => sum + getItemTotal(i), 0);
    
    cartMiniCount.textContent = `${totalItems} produk`;
    cartMiniTotal.textContent = totalPrice.toLocaleString("id-ID");
    document.getElementById("cart-total").textContent = totalPrice.toLocaleString("id-ID");

    if (totalItems === 0) {
        cartPanel.classList.remove("open");
        hideMiniBar();
        localStorage.removeItem("cart");
    }
}

function isItemComplete(item) {
    if (item.category === "snack") return true;
    return item.sugar && item.ice && item.size;
}

function allItemsComplete() {
    return cart.every(item => isItemComplete(item));
}

function renderOptionGroup(label, options, selectedValue, itemName, field) {
    return `
    <div class="option-group">
        <span class="option-label">${label}</span>
        <div class="option-pills">
            ${options.map(opt => `
                <button class="option-pill ${selectedValue === opt ? 'selected' : ''}"
                    data-item="${itemName}"
                    data-field="${field}"
                    data-value="${opt}">
                    ${opt}
                </button>
            `).join("")}
        </div>
    </div>`;
}

function renderCart() {
    cartItems.innerHTML = "";

    if (cart.length === 0) {
        cartItems.innerHTML = `<p class="empty-cart">Keranjang masih kosong</p>`;
        updateMiniBar();
        saveCart();
        return;
    }

    cart.forEach(item => {
        const incomplete = item.category === "drink" && !isItemComplete(item);

        cartItems.innerHTML += `
        <div class="cart-item ${incomplete ? 'incomplete' : ''}" data-name="${item.name}">
            <div class="cart-item-main">
                <div class="cart-item-info">
                    <h4>${item.name}</h4>
                    <p>Rp ${getItemTotal(item).toLocaleString("id-ID")}</p>
                    ${incomplete ? `<span class="incomplete-warning">⚠ Pilih preferensi dulu</span>` : 
                      item.category === "drink" ? `<span class="item-pref">${item.size} · ${item.sugar} · ${item.ice}</span>` : ''}
                </div>
                <div class="cart-item-right">
                    <div class="qty-controls">
                        <button class="minus" data-name="${item.name}">−</button>
                        <span>${item.qty}</span>
                        <button class="plus" data-name="${item.name}">+</button>
                    </div>
                    ${item.category === "drink" ? `
                    <button class="toggle-options" data-name="${item.name}">
                        ${item.expanded ? '▲' : '▼'}
                    </button>` : ''}
                </div>
            </div>

            ${item.category === "drink" && item.expanded ? `
            <div class="cart-item-options">
                ${renderOptionGroup("Gula", SUGAR_OPTIONS, item.sugar, item.name, "sugar")}
                ${renderOptionGroup("Es", ICE_OPTIONS, item.ice, item.name, "ice")}
                ${renderOptionGroup("Ukuran", SIZE_OPTIONS, item.size, item.name, "size")}
            </div>` : ''}
        </div>`;
    });

    // Update checkout button
    const checkoutBtn = document.getElementById("checkout-btn");
    if (allItemsComplete()) {
        checkoutBtn.disabled = false;
        checkoutBtn.style.opacity = "1";
        checkoutBtn.style.cursor = "pointer";
    } else {
        checkoutBtn.disabled = true;
        checkoutBtn.style.opacity = "0.5";
        checkoutBtn.style.cursor = "not-allowed";
    }

    updateMiniBar();
    saveCart();
    attachEvents();
}

function attachEvents() {
    // Plus minus
    document.querySelectorAll(".plus").forEach(btn => {
        btn.addEventListener("click", () => {
            const item = cart.find(i => i.name === btn.dataset.name);
            if (item) { item.qty++; renderCart(); }
        });
    });

    document.querySelectorAll(".minus").forEach(btn => {
        btn.addEventListener("click", () => {
            const item = cart.find(i => i.name === btn.dataset.name);
            if (item) {
                item.qty--;
                if (item.qty <= 0) cart = cart.filter(i => i.name !== item.name);
                renderCart();
            }
        });
    });

    // Toggle options
    document.querySelectorAll(".toggle-options").forEach(btn => {
        btn.addEventListener("click", () => {
            const item = cart.find(i => i.name === btn.dataset.name);
            if (item) {
                item.expanded = !item.expanded;
                renderCart();
            }
        });
    });

    // Pilih option pill
    document.querySelectorAll(".option-pill").forEach(btn => {
        btn.addEventListener("click", () => {
            const item = cart.find(i => i.name === btn.dataset.item);
            if (item) {
                item[btn.dataset.field] = btn.dataset.value;
                renderCart();
            }
        });
    });
}

// Klik mini bar → buka cart panel
cartMiniBar.addEventListener("click", () => {
    hideMiniBar();
    setTimeout(() => cartPanel.classList.add("open"), 10);
});

// Tutup cart panel
document.getElementById("close-cart").addEventListener("click", () => {
    cartPanel.classList.remove("open");
    if (cart.length > 0) {
        setTimeout(() => showMiniBar(), 400);
    }
});

// Tambah ke keranjang
buttons.forEach(button => {
    button.addEventListener("click", () => {
        if (!isLoggedIn) {
            showNotif("Silakan login terlebih dahulu untuk memesan.", "error");
            document.getElementById("login-modal").classList.add("show");
            return;
        }

        const name = button.dataset.name;
        const price = Number(button.dataset.price);
        const category = button.dataset.category || "snack";
        const existing = cart.find(item => item.name === name);

        if (existing) {
            existing.qty++;
        } else {
            cart.push({
                name,
                price,
                qty: 1,
                category,
                sugar: null,
                ice: null,
                size: null,
                expanded: category === "drink" // auto buka kalau minuman
            });
        }

        showToast(`${name} ditambahkan`);
        renderCart();

        if (!cartPanel.classList.contains("open")) {
            showMiniBar();
        } else if (category === "drink") {
            // Scroll ke item baru di cart panel
            setTimeout(() => {
                const newItem = document.querySelector(`.cart-item[data-name="${name}"]`);
                if (newItem) newItem.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }, 100);
        }
    });
});

// Checkout
document.getElementById("checkout-btn").addEventListener("click", () => {
    if (cart.length === 0 || !allItemsComplete()) return;
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/checkout";
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = "cart_data";
    input.value = JSON.stringify(cart);
    form.appendChild(input);
    document.body.appendChild(form);
    form.submit();
});

// Load saved cart
const savedCart = localStorage.getItem("cart");
if (savedCart) {
    cart = JSON.parse(savedCart);
    renderCart();
    if (cart.length > 0) showMiniBar();
}

function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2000);
}