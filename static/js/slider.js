const slider = document.querySelector(".slider");

const slides =
    document.querySelectorAll(".slider img");

let current = 0;

document
.querySelector(".next")
.addEventListener("click", () => {

    current++;

    if(current >= slides.length)
        current = 0;

    updateSlider();
});

document
.querySelector(".prev")
.addEventListener("click", () => {

    current--;

    if(current < 0)
        current = slides.length - 1;

    updateSlider();
});

function updateSlider() {

    slider.style.transform =
        `translateX(-${current * 100}%)`;
}