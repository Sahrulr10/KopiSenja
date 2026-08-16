const profileBtn = document.querySelector(".profile-btn");
const dropdown = document.querySelector(".dropdown-menu");

if(profileBtn){

    profileBtn.addEventListener("click", () => {

        dropdown.style.display =
            dropdown.style.display === "block"
            ? "none"
            : "block";

    });

}