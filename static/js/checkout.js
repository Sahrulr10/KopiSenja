const payBtn = document.getElementById("pay-btn");
const phoneInput = document.getElementById("phone-input");
const btnPickup = document.getElementById("btn-pickup");
const btnDelivery = document.getElementById("btn-delivery");
const sectionPickup = document.getElementById("section-pickup");
const sectionDelivery = document.getElementById("section-delivery");
const addressForm = document.getElementById("address-form");
const addressInput = document.getElementById("address-input");
const confirmAddressBtn = document.getElementById("confirm-address-btn");
const addressConfirmed = document.getElementById("address-confirmed");
const confirmedAddressText = document.getElementById("confirmed-address-text");
const editAddressBtn = document.getElementById("edit-address-btn");
const deliveryFeeRow = document.getElementById("delivery-fee-row");
const totalPriceDisplay = document.getElementById("total-price-display");
const voucherDiscountRow = document.getElementById("voucher-discount-row");
const voucherDiscountAmount = document.getElementById("voucher-discount-amount");

const DELIVERY_FEE = 8000;

let deliveryMode = "pickup"; // "pickup" | "delivery"
let addressText = "";
let addressIsConfirmed = false;
let deliveryMap;
let deliveryMarker;

let selectedLatitude = null;
let selectedLongitude = null;

function initDeliveryMap() {

    const defaultLocation = {
        lat: -6.2088,
        lng: 106.8456
    };

    deliveryMap = new google.maps.Map(
        document.getElementById("delivery-map"),
        {
            center: defaultLocation,
            zoom: 12,

            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false
        }
    );

    deliveryMap.addListener("click", (event) => {

        setDeliveryLocation(
            event.latLng.lat(),
            event.latLng.lng()
        );

    });

}

function setDeliveryLocation(lat, lng) {

    selectedLatitude = lat;
    selectedLongitude = lng;

    const position = {
        lat: lat,
        lng: lng
    };

    if (deliveryMarker) {

        deliveryMarker.setPosition(position);

    } else {

        deliveryMarker =
            new google.maps.Marker({
                position: position,
                map: deliveryMap,
                title: "Lokasi Pengiriman"
            });

    }

    deliveryMap.setCenter(position);
    deliveryMap.setZoom(17);

    const locationStatus =
        document.getElementById("location-status");

    locationStatus.classList.remove("error");
    locationStatus.classList.add("success");

    locationStatus.innerHTML = `Lokasi pengiriman berhasil dipilih.`;

}

const currentLocationBtn =
    document.getElementById("current-location-btn");

currentLocationBtn.addEventListener("click", () => {

    if (!navigator.geolocation) {

        showLocationError(
            "Browser tidak mendukung lokasi."
        );

        return;

    }

    currentLocationBtn.disabled = true;

    currentLocationBtn.innerHTML = `
        <i class="fa-solid fa-spinner fa-spin"></i>
        Mencari lokasi...
    `;


    navigator.geolocation.getCurrentPosition(

        (position) => {

            const lat =
                position.coords.latitude;

            const lng =
                position.coords.longitude;

            setDeliveryLocation(lat, lng);

            currentLocationBtn.disabled = false;

            currentLocationBtn.innerHTML = `
                <i class="fa-solid fa-location-crosshairs"></i>
                Gunakan Lokasi Saya
            `;

        },

        (error) => {

            console.error(error);

            showLocationError(
                "Lokasi tidak dapat ditemukan. Pastikan izin lokasi diberikan."
            );

            currentLocationBtn.disabled = false;

            currentLocationBtn.innerHTML = `
                <i class="fa-solid fa-location-crosshairs"></i>
                Gunakan Lokasi Saya
            `;

        },

        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        }

    );

});

function showLocationError(message) {

    const locationStatus =
        document.getElementById("location-status");

    locationStatus.classList.remove("success");
    locationStatus.classList.add("error");

    locationStatus.innerHTML = `
        <i class="fa-solid fa-circle-exclamation"></i>
        ${message}
    `;

}

function formatRupiah(value) {
    return "Rp " + value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function getSelectedVoucherDiscount(subtotal) {
    const selected = document.querySelector('input[name="voucher"]:checked');
    if (!selected || !selected.value) return 0;

    const type = selected.dataset.discountType;
    const value = parseInt(selected.dataset.discountValue, 10) || 0;
    const maxDiscount = selected.dataset.maxDiscount ? parseInt(selected.dataset.maxDiscount, 10) : null;

    let discount = 0;
    if (type === "percent") {
        discount = Math.floor(subtotal * value / 100);
        if (maxDiscount !== null) {
            discount = Math.min(discount, maxDiscount);
        }
    } else if (type === "fixed") {
        discount = Math.min(value, subtotal);
    }

    return discount;
}

function updateTotalDisplay() {
    const deliveryFee = deliveryMode === "delivery" ? DELIVERY_FEE : 0;
    const discount = getSelectedVoucherDiscount(total);
    const finalTotal = total - discount + deliveryFee;

    totalPriceDisplay.textContent = formatRupiah(finalTotal);
    deliveryFeeRow.style.display = deliveryMode === "delivery" ? "flex" : "none";

    if (discount > 0) {
        voucherDiscountRow.style.display = "flex";
        voucherDiscountAmount.textContent = "- " + formatRupiah(discount);
    } else {
        voucherDiscountRow.style.display = "none";
    }
}

function setMode(mode) {
    deliveryMode = mode;

    if (mode === "pickup") {
        btnPickup.classList.add("active");
        btnDelivery.classList.remove("active");
        sectionPickup.style.display = "block";
        sectionDelivery.style.display = "none";
    } else {
        btnDelivery.classList.add("active");
        btnPickup.classList.remove("active");
        sectionPickup.style.display = "none";
        sectionDelivery.style.display = "block";
    }

    updateTotalDisplay();
}

document.querySelectorAll('input[name="voucher"]').forEach(radio => {
    radio.addEventListener("change", updateTotalDisplay);
});
btnPickup.addEventListener("click", () => setMode("pickup"));
btnDelivery.addEventListener("click", () => setMode("delivery"));

confirmAddressBtn.addEventListener("click", () => {
    const value = addressInput.value.trim();

    if (!value || value.length < 10) {
        addressInput.style.borderColor = "rgba(231, 76, 60, 0.6)";
        addressInput.focus();
        return;
    }

    addressInput.style.borderColor = "rgba(255,255,255,.1)";
    addressText = value;
    addressIsConfirmed = true;

    confirmedAddressText.textContent = addressText;
    addressForm.style.display = "none";
    addressConfirmed.style.display = "flex";
});

editAddressBtn.addEventListener("click", () => {
    addressIsConfirmed = false;
    addressConfirmed.style.display = "none";
    addressForm.style.display = "block";
    addressInput.focus();
});

payBtn.addEventListener("click", () => {

    const payment =
        document.querySelector(
            'input[name="payment"]:checked'
        ).value;

    const phone =
        phoneInput.value.trim();

    let outlet = "";


    // =========================
    // PICKUP
    // =========================

    if (deliveryMode === "pickup") {

        outlet =
            document.querySelector(
                'input[name="outlet"]:checked'
            ).value;

    }


    // =========================
    // DELIVERY
    // =========================

    else {

        // Cek lokasi Google Maps
        if (
            selectedLatitude === null ||
            selectedLongitude === null
        ) {

            sectionDelivery.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });

            showLocationError(
                "Silakan pilih lokasi pengiriman terlebih dahulu."
            );

            return;
        }


        // Cek alamat / patokan
        if (!addressIsConfirmed) {

            sectionDelivery.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });

            addressInput.style.borderColor =
                "rgba(231, 76, 60, 0.6)";

            addressInput.focus();

            return;
        }


        // Ambil outlet delivery
        outlet =
            document.querySelector(
                'input[name="delivery-outlet"]:checked'
            ).value;

    }


    // =========================
    // CEK NOMOR TELEPON
    // =========================

    if (!phone) {

        phoneInput.style.borderColor =
            "rgba(231, 76, 60, 0.6)";

        phoneInput.focus();

        return;
    }


    if (phone.length < 10) {

        phoneInput.style.borderColor =
            "rgba(231, 76, 60, 0.6)";

        phoneInput.focus();

        return;
    }


    phoneInput.style.borderColor =
        "rgba(255,255,255,.1)";


    // =========================
    // TOTAL
    // =========================

    const deliveryFeeFinal =
    deliveryMode === "delivery"
        ? DELIVERY_FEE
        : 0;

    const voucherDiscountFinal =
        getSelectedVoucherDiscount(total);

    const finalTotal =
        total - voucherDiscountFinal + deliveryFeeFinal;

    const selectedVoucherInput =
        document.querySelector('input[name="voucher"]:checked');

    const voucherUserId =
        selectedVoucherInput ? selectedVoucherInput.value : "";

    // =========================
    // KIRIM KE FLASK
    // =========================

    const form =
        document.createElement("form");

    form.method = "POST";
    form.action = "/order";


    const fields = {

        delivery_type:
            deliveryMode,

        outlet:
            outlet,

        address:
            deliveryMode === "delivery"
                ? addressText
                : "",

        latitude:
            deliveryMode === "delivery"
                ? selectedLatitude
                : "",

        longitude:
            deliveryMode === "delivery"
                ? selectedLongitude
                : "",

        payment:
            payment,

        phone:
            phone,

        cart_data:
            JSON.stringify(cartData),

        total:
            finalTotal,

        voucher_user_id:
            voucherUserId

    };


    Object.entries(fields).forEach(
        ([key, value]) => {

            const input =
                document.createElement("input");

            input.type = "hidden";
            input.name = key;
            input.value = value;

            form.appendChild(input);

        }
    );


    document.body.appendChild(form);

    form.submit();

});

// Validasi input nomor telepon — hanya angka
phoneInput.addEventListener("input", () => {
    phoneInput.value = phoneInput.value.replace(/[^0-9]/g, "");
    phoneInput.style.borderColor = "rgba(255,255,255,.1)";
});

// Reset warna border saat user mulai mengisi alamat
addressInput.addEventListener("input", () => {
    addressInput.style.borderColor = "rgba(255,255,255,.1)";
});