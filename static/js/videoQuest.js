const videoQuestOverlay = document.getElementById("video-quest-overlay");
const videoQuestClose = document.getElementById("video-quest-close");
const videoPlayer = document.getElementById("video-quest-player");
const videoPlayPause = document.getElementById("video-quest-playpause");
const videoRewind = document.getElementById("video-quest-rewind");
const videoSkip = document.getElementById("video-quest-skip");
const videoProgressFill = document.getElementById("video-quest-progress-fill");
const videoResetMsg = document.getElementById("video-quest-reset-msg");

let maxWatchedTime = 0;
let questCompleted = false;

function openVideoQuestModal(videoUrl) {
    videoPlayer.src = videoUrl;
    videoPlayer.currentTime = 0;
    maxWatchedTime = 0;
    questCompleted = false;
    videoProgressFill.style.width = "0%";
    videoQuestOverlay.classList.add("show");
}

function closeVideoQuestModal() {
    videoPlayer.pause();
    videoQuestOverlay.classList.remove("show");
}

if (videoQuestClose) {
    videoQuestClose.addEventListener("click", closeVideoQuestModal);
}

if (videoQuestOverlay) {
    videoQuestOverlay.addEventListener("click", (e) => {
        if (e.target === videoQuestOverlay) {
            closeVideoQuestModal();
        }
    });
}

if (videoPlayPause) {
    videoPlayPause.addEventListener("click", () => {
        if (videoPlayer.paused) {
            videoPlayer.play();
        } else {
            videoPlayer.pause();
        }
    });

    videoPlayer.addEventListener("play", () => {
        videoPlayPause.innerHTML = '<i class="fa-solid fa-pause"></i>';
    });

    videoPlayer.addEventListener("pause", () => {
        videoPlayPause.innerHTML = '<i class="fa-solid fa-play"></i>';
    });
}

// MUNDUR 5 DETIK - berfungsi normal
if (videoRewind) {
    videoRewind.addEventListener("click", () => {
        videoPlayer.currentTime = Math.max(0, videoPlayer.currentTime - 5);
    });
}

function triggerVideoReset() {
    videoPlayer.currentTime = 0;
    maxWatchedTime = 0;
    videoPlayer.play();

    videoResetMsg.classList.add("show");
    setTimeout(() => {
        videoResetMsg.classList.remove("show");
    }, 2000);
}

// SKIP 5 DETIK - JEBAKAN, otomatis reset ke awal
if (videoSkip) {
    videoSkip.addEventListener("click", triggerVideoReset);
}

if (videoPlayer) {
    // Update progress bar & lacak posisi terjauh yang ditonton secara normal
    videoPlayer.addEventListener("timeupdate", () => {
        if (videoPlayer.currentTime > maxWatchedTime) {
            maxWatchedTime = videoPlayer.currentTime;
        }
        const percent = (videoPlayer.currentTime / videoPlayer.duration) * 100;
        videoProgressFill.style.width = percent + "%";
    });

    // Cegah loncat maju lewat cara lain (keyboard shortcut, dsb)
    videoPlayer.addEventListener("seeking", () => {
        if (videoPlayer.currentTime > maxWatchedTime + 1) {
            triggerVideoReset();
        }
    });

    // Video selesai ditonton sampai akhir -> tutup otomatis + reload
    videoPlayer.addEventListener("ended", () => {
        if (questCompleted) return;
        questCompleted = true;

        fetch("/api/quest/video-complete", { method: "POST" })
            .then(res => res.json())
            .then(() => {
                closeVideoQuestModal();
                window.location.reload();
            })
            .catch(err => {
                console.error(err);
                closeVideoQuestModal();
            });
    });
}

// SHARE VIDEO - tombol di luar modal, klik langsung selesai
function shareVideoQuest(videoUrl) {
    const shareData = {
        title: "Kopi Senja",
        text: "Yuk nonton video Kopi Senja!",
        url: window.location.origin + videoUrl
    };

    if (navigator.share) {
        navigator.share(shareData).catch(() => {});
    }

    return fetch("/api/quest/share-video", { method: "POST" })
        .then(res => res.json());
}

const questShareVideoBtn = document.getElementById("quest-share-video-btn");
if (questShareVideoBtn) {
    questShareVideoBtn.addEventListener("click", () => {
        if (questShareVideoBtn.disabled) return;

        questShareVideoBtn.disabled = true;
        questShareVideoBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Membagikan...';

        shareVideoQuest(questShareVideoBtn.dataset.videoUrl)
            .then(() => {
                window.location.reload();
            })
            .catch(err => {
                console.error(err);
                questShareVideoBtn.disabled = false;
                questShareVideoBtn.innerHTML = '<i class="fa-solid fa-share-nodes"></i> Bagikan';
            });
    });
}