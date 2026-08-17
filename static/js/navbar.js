const sections = document.querySelectorAll("section");
const navLinks = document.querySelectorAll(".nav-link");
const indicator = document.querySelector(".nav-indicator");
const navMenu = document.querySelector(".nav-menu");
const hamburger = document.getElementById("hamburger");
const mobileMenu = document.getElementById("mobile-menu");
const mobileMenuOverlay = document.getElementById("mobile-menu-overlay");
const mobileMenuClose = document.getElementById("mobile-menu-close");
const storeDropdownArrow = document.getElementById("store-dropdown-arrow");
const mobileStoreArrow = document.getElementById("mobile-store-arrow");
const mobileStoreSub = document.getElementById("mobile-store-sub");

function openMobileSidebar() {
    hamburger.classList.add("open");
    mobileMenu.classList.add("open");
    mobileMenuOverlay.classList.add("show");
    document.body.style.overflow = "hidden";
}

function closeMobileSidebar() {
    hamburger.classList.remove("open");
    mobileMenu.classList.remove("open");
    mobileMenuOverlay.classList.remove("show");
    document.body.style.overflow = "";
}

// HAMBURGER
hamburger.addEventListener("click", () => {
    if (mobileMenu.classList.contains("open")) {
        closeMobileSidebar();
    } else {
        openMobileSidebar();
    }
});

// TOMBOL X
if (mobileMenuClose) {
    mobileMenuClose.addEventListener("click", closeMobileSidebar);
}

// KLIK OVERLAY (area gelap di luar sidebar)
mobileMenuOverlay.addEventListener("click", closeMobileSidebar);

// Animasi logo dari home
const dashLogo = document.getElementById("dashboard-transition-logo");
if (dashLogo && sessionStorage.getItem("fromHome")) {
    sessionStorage.removeItem("fromHome");

    setTimeout(() => {
        dashLogo.classList.add("show");

        setTimeout(() => {
            dashLogo.classList.add("hide");
            setTimeout(() => {
                dashLogo.remove();
            }, 300);
        }, 600);
    }, 100);
}

function moveIndicator(link) {
    const menuLeft = navMenu.getBoundingClientRect().left;
    const linkRect = link.getBoundingClientRect();

    indicator.style.width = `${linkRect.width}px`;
    indicator.style.left = `${linkRect.left - menuLeft}px`;
}

moveIndicator(document.querySelector(".nav-link.active"));

window.addEventListener("scroll", () => {

    const navbar = document.querySelector(".navbar");
    if (window.scrollY > 50) {
        navbar.classList.add("scrolled");
    } else {
        navbar.classList.remove("scrolled");
    }

    if (window.scrollY < 100) {
        const dashboardLink = document.querySelector('a[href="#dashboard"]');
        navLinks.forEach(link => link.classList.remove("active"));
        dashboardLink.classList.add("active");
        moveIndicator(dashboardLink);
        return;
    }

    let current = "dashboard";

    sections.forEach(section => {
        const sectionTop = section.offsetTop - 200;
        const sectionHeight = section.clientHeight;

        if (
            window.scrollY >= sectionTop &&
            window.scrollY < sectionTop + sectionHeight
        ) {
            current = section.id;
        }
    });

    navLinks.forEach(link => {
        link.classList.remove("active");

        if (link.getAttribute("href") === "#" + current) {
            link.classList.add("active");
            moveIndicator(link);
        }
    });

    if (current === "store") {
        storeNavLink.classList.add("active");
        moveIndicator(storeNavLink);
    }
});

const storeNavLink = document.getElementById("store-nav-link");
const storeDropdownMenu = document.querySelector(".store-dropdown-menu");

storeDropdownArrow.addEventListener("click", (e) => {
    e.stopPropagation();
    e.preventDefault();
    storeDropdownMenu.classList.toggle("open");
    storeDropdownArrow.classList.toggle("open");
});

document.addEventListener("click", () => {
    storeDropdownMenu.classList.remove("open");
    storeDropdownArrow.classList.remove("open");
});

storeDropdownMenu.addEventListener("click", (e) => {
    e.stopPropagation();
});

document.querySelectorAll(".store-dropdown-item").forEach(item => {
    item.addEventListener("click", function () {
        const target = document.getElementById(this.dataset.target);
        storeDropdownMenu.classList.remove("open");
        storeDropdownArrow.classList.remove("open");
        if (target) {
            target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    });
});

// Tutup mobile menu saat link biasa diklik (Dashboard, Blog, Location, dst)
document.querySelectorAll(".mobile-link:not(#mobile-open-login)").forEach(link => {
    link.addEventListener("click", closeMobileSidebar);
});

// Mobile store sub-menu scroll
document.querySelectorAll(".mobile-sub-link").forEach(link => {
    link.addEventListener("click", function () {
        const target = document.getElementById(this.dataset.target);
        closeMobileSidebar();
        if (target) {
            setTimeout(() => {
                target.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 400);
        }
    });
});

// Tombol Login di sidebar mobile
const mobileOpenLogin = document.getElementById("mobile-open-login");
if (mobileOpenLogin) {
    mobileOpenLogin.addEventListener("click", (e) => {
        e.preventDefault();
        closeMobileSidebar();
        document.getElementById("login-modal").classList.add("show");
    });
}

// TOGGLE SUBMENU STORE - MOBILE
if (mobileStoreArrow) {
    mobileStoreArrow.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        mobileStoreSub.classList.toggle("open");
        mobileStoreArrow.classList.toggle("open");
    });
}

// SEARCH PRODUK - LOGIC BERSAMA (dipakai desktop & mobile)
function filterStoreProducts(query) {
    const q = query.trim().toLowerCase();

    document.querySelectorAll(".store-container").forEach(container => {
        let anyVisible = false;

        container.querySelectorAll(".coffee-card").forEach(card => {
            const name = card.querySelector("h3").textContent.toLowerCase();
            const match = name.includes(q);
            card.style.display = match ? "" : "none";
            if (match) anyVisible = true;
        });

        const sectionTitle = container.previousElementSibling;
        if (sectionTitle && sectionTitle.classList.contains("menu-section-title")) {
            sectionTitle.style.display = (q === "" || anyVisible) ? "" : "none";
        }
    });
}

// SEARCH DESKTOP
const navSearchInput = document.getElementById("nav-search-input");

if (navSearchInput) {

    navSearchInput.addEventListener("focus", () => {
        const storeSection = document.getElementById("store");
        if (storeSection) {
            storeSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    });

    navSearchInput.addEventListener("input", () => {
        filterStoreProducts(navSearchInput.value);
    });
}

// SEARCH MOBILE
const mobileSearchBtn = document.getElementById("mobile-search-btn");
const mobileSearchOverlay = document.getElementById("mobile-search-overlay");
const mobileSearchInput = document.getElementById("mobile-search-input");
const mobileSearchClose = document.getElementById("mobile-search-close");

function openMobileSearch() {
    mobileSearchOverlay.classList.add("show");
    setTimeout(() => mobileSearchInput.focus(), 300);
}

function closeMobileSearch() {
    mobileSearchOverlay.classList.remove("show");
}

if (mobileSearchBtn) {
    mobileSearchBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openMobileSearch();

        const storeSection = document.getElementById("store");
        if (storeSection) {
            storeSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    });
}

if (mobileSearchClose) {
    mobileSearchClose.addEventListener("click", closeMobileSearch);
}

if (mobileSearchInput) {
    mobileSearchInput.addEventListener("input", () => {
        filterStoreProducts(mobileSearchInput.value);
    });
}

// Klik di luar search box mobile -> tutup
document.addEventListener("click", (e) => {
    if (
        mobileSearchOverlay &&
        mobileSearchOverlay.classList.contains("show") &&
        !mobileSearchOverlay.contains(e.target) &&
        e.target !== mobileSearchBtn &&
        !mobileSearchBtn.contains(e.target)
    ) {
        closeMobileSearch();
    }
});