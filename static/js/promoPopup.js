const promoOverlay =
    document.getElementById("promo-overlay");


function openPromo() {

    promoOverlay.classList.add("show");

    setTimeout(() => {

        closePromo();

    }, 3000);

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