const sections = document.querySelectorAll("section");
const navLinks = document.querySelectorAll(".nav-link");
const indicator = document.querySelector(".nav-indicator");
const navMenu = document.querySelector(".nav-menu");
const mobileMenuBtn = document.getElementById("mobile-menu-btn");
const mobileSidebar = document.getElementById("mobile-sidebar");
const mobileOverlay = document.getElementById("mobile-overlay");
const mobileCloseBtn = document.getElementById("mobile-close-btn");
const mobileStoreBtn = document.getElementById("mobile-store-btn");
const mobileStore = document.querySelector(".mobile-store");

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

const mobileMenuClose = document.getElementById("mobile-menu-close");
if (mobileMenuClose) {
    mobileMenuClose.addEventListener("click", closeMobileSidebar);
}

// =========================================
// HAMBURGER
// =========================================

if (mobileMenuBtn) {

    mobileMenuBtn.addEventListener(
        "click",
        openMobileMenu
    );

}


// =========================================
// TOMBOL X
// =========================================

if (mobileCloseBtn) {

    mobileCloseBtn.addEventListener(
        "click",
        closeMobileMenu
    );

}


// =========================================
// KLIK OVERLAY
// =========================================

if (mobileOverlay) {

    mobileOverlay.addEventListener(
        "click",
        closeMobileMenu
    );

}


// =========================================
// STORE DROPDOWN
// =========================================

if (mobileStoreBtn) {

    mobileStoreBtn.addEventListener(
        "click",
        () => {

            mobileStore.classList.toggle("open");

        }
    );

}


// =========================================
// KLIK LINK → TUTUP SIDEBAR
// =========================================

document
    .querySelectorAll(".mobile-nav a")
    .forEach(link => {

        link.addEventListener(
            "click",
            closeMobileMenu
        );

    });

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

storeNavLink.addEventListener("click", (e) => {
    e.stopPropagation();
    storeDropdownMenu.classList.toggle("open");
});

document.addEventListener("click", () => {
    storeDropdownMenu.classList.remove("open");
});

storeDropdownMenu.addEventListener("click", (e) => {
    e.stopPropagation();
});

document.querySelectorAll(".store-dropdown-item").forEach(item => {
    item.addEventListener("click", function () {
        const target = document.getElementById(this.dataset.target);
        storeDropdownMenu.classList.remove("open");
        if (target) {
            target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    });
});

// HAMBURGER MENU
const hamburger = document.getElementById("hamburger");
const mobileMenu = document.getElementById("mobile-menu");

hamburger.addEventListener("click", () => {
    if (mobileMenu.classList.contains("open")) {
        closeMobileSidebar();
    } else {
        openMobileSidebar();
    }
});

mobileMenuOverlay.addEventListener("click", closeMobileSidebar);

// Tutup mobile menu saat link diklik
document.querySelectorAll(".mobile-link").forEach(link => {
    link.addEventListener("click", (closeMobileMenu) => {
        hamburger.classList.remove("open");
        mobileMenu.classList.remove("open");
    });
});

// Mobile store sub-menu scroll
document.querySelectorAll(".mobile-sub-link").forEach(link => {
    link.addEventListener("click", function() {
        const target = document.getElementById(this.dataset.target);
        closeMobileSidebar();
        if (target) {
            setTimeout(() => {
                target.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 400);
        }
    });
});

const mobileOpenLogin = document.getElementById("mobile-open-login");
if (mobileOpenLogin) {
    mobileOpenLogin.addEventListener("click", (e) => {
        e.preventDefault();
        closeMobileSidebar();
        document.getElementById("login-modal").classList.add("show");
    });
}