const items = document.querySelectorAll(".coffee-item");

items.forEach(item => {

    item.querySelector(".coffee-header")
        .addEventListener("click", () => {

            item.classList.toggle("active");

        });

});

document.querySelectorAll('.store-dropdown-item').forEach(item => {
    item.addEventListener('click', function(e) {
        e.preventDefault();
        const target = document.getElementById(this.dataset.target);
        if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    });
});

// Tangkap kode referral dari URL (?ref=KODE) dan simpan ke form register
const urlParams = new URLSearchParams(window.location.search);
const refCode = urlParams.get("ref");

if (refCode) {
    const refInput = document.getElementById("ref-code-input");
    if (refInput) {
        refInput.value = refCode;
    }

    // Otomatis buka modal register kalau ada kode referral di URL
    const registerModal = document.getElementById("register-modal");
    if (registerModal) {
        registerModal.classList.add("show");
    }
}