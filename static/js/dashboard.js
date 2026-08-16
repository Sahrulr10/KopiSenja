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