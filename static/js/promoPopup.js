const promoOverlay =
    document.getElementById("promo-overlay");

const promoClose =
    document.getElementById("promo-close");


function openPromo() {

    promoOverlay.classList.add("show");

}


function closePromo() {

    promoOverlay.classList.remove("show");

}


// Tampilkan popup ketika dashboard dibuka
window.addEventListener("load", () => {

    setTimeout(() => {

        openPromo();

    }, 700);

});


// Tombol X
promoClose.addEventListener("click", () => {

    closePromo();

});


// Klik area gelap untuk menutup
promoOverlay.addEventListener("click", (event) => {

    if (event.target === promoOverlay) {

        closePromo();

    }

});