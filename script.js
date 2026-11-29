"use strict";

const $ = id => document.getElementById(id);

// =====================================
// MUSIC DATABASE (INDEXEDDB)
// =====================================

let db;

const request = indexedDB.open("JeevikaMusicLibrary", 1);

request.onupgradeneeded = event => {
    const database = event.target.result;

    if (!database.objectStoreNames.contains("songs")) {
        database.createObjectStore("songs", {
            keyPath: "id",
            autoIncrement: true
        });
    }
};

request.onsuccess = async event => {
    db = event.target.result;
    await loadLibrary();
};

request.onerror = () => {
    $("uploadStatus").textContent =
        "Storage unavailable. Please try another browser.";
};

// Save a song
function saveSong(song) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction("songs", "readwrite");
        transaction.objectStore("songs").add(song);

        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
    });
}

// Get all songs
function getSongs() {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction("songs", "readonly");
        const request = transaction.objectStore("songs").getAll();

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Delete a song
function deleteSong(id) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction("songs", "readwrite");
        transaction.objectStore("songs").delete(id);

        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
    });
}

let songs = [];
let currentIndex = -1;
let currentURL = null;
let shuffle = false;
let repeat = false;

// =====================================
// UPLOAD MUSIC
// =====================================

async function uploadFiles(files) {
    if (!db) {
        $("uploadStatus").textContent = "Please wait. Storage is loading.";
        return;
    }

    const validFiles = Array.from(files).filter(file =>
        file.type.startsWith("audio/")
    );

    if (!validFiles.length) {
        $("uploadStatus").textContent = "Please select valid audio files.";
        return;
    }

    let uploaded = 0;

    for (const file of validFiles) {
        try {
            await saveSong({
                name: file.name.replace(/\.[^/.]+$/, ""),
                filename: file.name,
                type: file.type,
                size: file.size,
                audio: file
            });

            uploaded++;
        } catch (error) {
            console.error("Upload failed:", error);
        }
    }

    $("uploadStatus").textContent =
        `${uploaded} of ${validFiles.length} songs saved successfully!`;

    $("fileInput").value = "";

    await loadLibrary();
}

$("fileInput").addEventListener("change", event => {
    uploadFiles(event.target.files);
});

// Drag and drop upload
const dropZone = $("dropZone");

dropZone.addEventListener("dragover", event => {
    event.preventDefault();
    dropZone.classList.add("drag-over");
});

dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("drag-over");
});

dropZone.addEventListener("drop", event => {
    event.preventDefault();
    dropZone.classList.remove("drag-over");
    uploadFiles(event.dataTransfer.files);
});

// =====================================
// LOAD MUSIC LIBRARY
// =====================================

async function loadLibrary() {
    songs = await getSongs();
    renderLibrary();
}

function renderLibrary() {
    const list = $("songList");

    $("songCount").textContent =
        `${songs.length} SONG${songs.length === 1 ? "" : "S"}`;

    list.replaceChildren();

    if (!songs.length) {
        const empty = document.createElement("div");
        empty.className = "empty-library";
        empty.innerHTML = "<span>🎵</span><p>Your library is waiting for its first song.</p>";
        list.appendChild(empty);
        return;
    }

    songs.forEach((song, index) => {
        const row = document.createElement("div");
        row.className = "song-item";

        if (index === currentIndex) {
            row.classList.add("current");
        }

        const number = document.createElement("span");
        number.className = "song-number";
        number.textContent = String(index + 1).padStart(2, "0");

        const details = document.createElement("div");
        details.className = "song-details";

        const title = document.createElement("h4");
        title.textContent = song.name;

        const info = document.createElement("p");
        info.textContent =
            `${song.filename} · ${(song.size / 1048576).toFixed(2)} MB`;

        details.append(title, info);

        const play = document.createElement("button");
        play.className = "song-action";
        play.textContent = "▶ PLAY";
        play.addEventListener("click", () => playSong(index));

        const remove = document.createElement("button");
        remove.className = "song-action delete";
        remove.textContent = "✕";
        remove.title = "Delete song";
        remove.addEventListener("click", () => removeSong(song.id));

        row.append(number, details, play, remove);
        list.appendChild(row);
    });
}

// =====================================
// AUDIO PLAYER
// =====================================

const audio = $("audioPlayer");

function playSong(index) {
    if (!songs[index]) return;

    currentIndex = index;

    const song = songs[index];

    if (currentURL) {
        URL.revokeObjectURL(currentURL);
    }

    currentURL = URL.createObjectURL(song.audio);

    audio.src = currentURL;

    $("songTitle").textContent = song.name;
    $("songArtist").textContent = "Your personal music collection";
    $("albumArt").textContent = "♫";

    audio.play()
        .then(() => {
            $("playingIndicator").textContent = "PLAYING";
            $("playBtn").textContent = "Ⅱ";
        })
        .catch(error => {
            console.error("Playback error:", error);
            $("playingIndicator").textContent = "PLAY ERROR";
            $("uploadStatus").textContent =
                "This audio format may not be supported by your browser.";
        });

    renderLibrary();
}

$("playBtn").addEventListener("click", () => {
    if (currentIndex === -1) {
        if (songs.length) playSong(0);
        return;
    }

    if (audio.paused) {
        audio.play().catch(error => console.error(error));
    } else {
        audio.pause();
    }
});

audio.addEventListener("play", () => {
    $("playBtn").textContent = "Ⅱ";
    $("playingIndicator").textContent = "PLAYING";
});

audio.addEventListener("pause", () => {
    $("playBtn").textContent = "▶";

    if (!audio.ended) {
        $("playingIndicator").textContent = "PAUSED";
    }
});

audio.addEventListener("loadedmetadata", () => {
    $("duration").textContent = formatTime(audio.duration);
});

audio.addEventListener("timeupdate", () => {
    if (!audio.duration) return;

    $("seekBar").value =
        (audio.currentTime / audio.duration) * 100;

    $("currentTime").textContent = formatTime(audio.currentTime);
});

$("seekBar").addEventListener("input", () => {
    if (audio.duration) {
        audio.currentTime =
            (Number($("seekBar").value) / 100) * audio.duration;
    }
});

function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return "0:00";

    const minutes = Math.floor(seconds / 60);
    const remaining = Math.floor(seconds % 60);

    return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

// =====================================
// VOLUME
// =====================================

audio.volume = 0.8;

$("volumeBar").addEventListener("input", event => {
    audio.volume = Number(event.target.value) / 100;

    $("volumeValue").textContent =
        `${event.target.value}%`;
});

// =====================================
// PLAYLIST CONTROLS
// =====================================

function nextSong() {
    if (!songs.length) return;

    let next;

    if (shuffle && songs.length > 1) {
        do {
            next = Math.floor(Math.random() * songs.length);
        } while (next === currentIndex);
    } else {
        next = (currentIndex + 1) % songs.length;
    }

    playSong(next);
}

function previousSong() {
    if (!songs.length) return;

    if (audio.currentTime > 3) {
        audio.currentTime = 0;
        return;
    }

    const previous =
        (currentIndex - 1 + songs.length) % songs.length;

    playSong(previous);
}

$("nextBtn").addEventListener("click", nextSong);
$("previousBtn").addEventListener("click", previousSong);

$("shuffleBtn").addEventListener("click", () => {
    shuffle = !shuffle;
    $("shuffleBtn").classList.toggle("active", shuffle);
});

$("repeatBtn").addEventListener("click", () => {
    repeat = !repeat;
    audio.loop = repeat;
    $("repeatBtn").classList.toggle("active", repeat);
});

audio.addEventListener("ended", () => {
    if (!repeat) nextSong();
});

// =====================================
// REMOVE SONG
// =====================================

async function removeSong(id) {
    const index = songs.findIndex(song => song.id === id);

    if (index === -1) return;

    if (!confirm(`Delete "${songs[index].name}" from your library?`)) {
        return;
    }

    if (index === currentIndex) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();

        if (currentURL) URL.revokeObjectURL(currentURL);

        currentURL = null;
        currentIndex = -1;

        $("songTitle").textContent = "No song selected";
        $("songArtist").textContent = "Upload your first song";
        $("albumArt").textContent = "♫";
        $("playingIndicator").textContent = "READY";
        $("playBtn").textContent = "▶";
    } else if (index < currentIndex) {
        currentIndex--;
    }

    await deleteSong(id);
    await loadLibrary();
}

// =====================================
// DANCE FLOOR
// =====================================

const modes = {
    bollywood: ["💃", "BOLLYWOOD MAGIC!", "Express yourself with every move."],
    freestyle: ["🕺", "YOUR OWN STYLE!", "There are no rules on this floor."],
    hiphop: ["🔥", "FEEL THE BEAT!", "Bring your energy and confidence."],
    party: ["🎉", "PARTY TIME!", "Let the celebration begin."]
};

document.querySelectorAll(".mode").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".mode")
            .forEach(item => item.classList.remove("active"));

        button.classList.add("active");

        const [emoji, title, subtitle] = modes[button.dataset.mode];

        $("dancer").textContent = emoji;
        $("danceMessage").textContent = title;
        $("danceSubmessage").textContent = subtitle;
    });
});

// =====================================
// DANCE COACH
// =====================================

const routines = {
    bollywood: [
        ["Bollywood Groove", "💃", "1-2: Step right and left.\n3-4: Move shoulders.\n5-6: Add gentle hip movements.\n7-8: Clap and pose."],
        ["The Thumka", "✨", "1-2: Step right.\n3-4: Shift hips.\n5-6: Repeat left.\n7-8: Finish with a pose."],
        ["Wrist Wave", "🪷", "1-2: Raise your right hand.\n3-4: Rotate your wrist.\n5-6: Repeat left.\n7-8: Bring both hands together."],
        ["Side Step", "👣", "1-2: Step right twice.\n3-4: Tap.\n5-6: Step left twice.\n7-8: Switch hands."],
        ["Clap Combination", "👏", "1-2: Step right and clap.\n3-4: Step left and clap.\n5-6: Move shoulders.\n7-8: Raise hands."],
        ["Bollywood Finale", "🌟", "1-2: Side step.\n3-4: Shoulder movement.\n5-6: Hand wave.\n7-8: Signature pose."]
    ],

    freestyle: [
        ["Find Your Rhythm", "🎵", "1-2: Bounce gently.\n3-4: Move shoulders.\n5-6: Side step.\n7-8: Pose."],
        ["Body Groove", "🕺", "1-2: Shift right.\n3-4: Shift left.\n5-6: Move shoulders.\n7-8: Repeat."],
        ["Free Hands", "🙌", "1-2: Extend right arm.\n3-4: Bring it back.\n5-6: Extend left arm.\n7-8: Freestyle."],
        ["The Wave", "🌊", "1-2: Raise right arm.\n3-4: Make a wave.\n5-6: Repeat left.\n7-8: Side step."],
        ["Rhythm Switch", "⚡", "1-2: Step forward.\n3-4: Step backward.\n5-6: Turn gently.\n7-8: Pose."],
        ["Free Flow Finale", "🌈", "1-2: Side step.\n3-4: Move arms.\n5-6: Turn gently.\n7-8: Freestyle."]
    ],

    hiphop: [
        ["Hip-Hop Bounce", "🧢", "1-2: Bend knees gently.\n3-4: Move shoulders.\n5-6: Step right and left.\n7-8: Repeat."],
        ["Two-Step", "👟", "1-2: Step right.\n3-4: Step left.\n5-6: Repeat right.\n7-8: Repeat left."],
        ["Shoulder Groove", "⚡", "1-2: Pop right shoulder.\n3-4: Pop left.\n5-6: Alternate.\n7-8: Bounce."],
        ["The Bounce", "🔥", "1-2: Bounce twice.\n3-4: Step right.\n5-6: Step left.\n7-8: Freeze."],
        ["Arm Flow", "🙌", "1-2: Extend both arms.\n3-4: Bring them back.\n5-6: Shoulder pop.\n7-8: Bounce."],
        ["Hip-Hop Finale", "💥", "1-2: Two-step.\n3-4: Shoulder pops.\n5-6: Change direction.\n7-8: Final pose."]
    ],

    party: [
        ["Party Bounce", "🎉", "1-2: Bounce twice.\n3-4: Step right and left.\n5-6: Clap twice.\n7-8: Raise hands."],
        ["Party Side Step", "👟", "1-2: Step right.\n3-4: Step left.\n5-6: Repeat.\n7-8: Clap."],
        ["Celebration", "🥳", "1-2: Step forward.\n3-4: Step back.\n5-6: Move shoulders.\n7-8: Celebrate."],
        ["Party Wave", "🌊", "1-2: Raise arms.\n3-4: Wave right.\n5-6: Wave left.\n7-8: Clap."],
        ["Energy Boost", "⚡", "1-2: Bounce.\n3-4: Side step.\n5-6: Clap twice.\n7-8: Raise arms."],
        ["Party Finale", "🔥", "1-2: Side step.\n3-4: Raise hands.\n5-6: Clap.\n7-8: Pose."]
    ]
};

let currentStep = 0;
let practiceTimer = null;

function getRoutine() {
    const all = routines[$("danceStyle").value] || routines.bollywood;

    const count = {
        beginner: 3,
        intermediate: 4,
        advanced: 6
    }[$("danceLevel").value] || 3;

    return all.slice(0, count);
}

function showMove() {
    const routine = getRoutine();
    const move = routine[currentStep];

    $("moveNumber").textContent =
        `MOVE ${currentStep + 1} / ${routine.length}`;

    $("moveEmoji").textContent = move[1];
    $("moveTitle").textContent = move[0];
    $("moveDescription").textContent =
        "Follow the eight counts and practise this movement.";

    $("moveInstructions").textContent = move[2];

    $("coachTip").textContent =
        "TIP: Start slowly, maintain your balance and enjoy dancing.";

    $("moveProgress").style.width =
        `${((currentStep + 1) / routine.length) * 100}%`;
}

function stopPractice() {
    clearInterval(practiceTimer);
    practiceTimer = null;

    $("autoPractice").textContent = "▶ START AUTO PRACTICE";
    $("autoPractice").classList.remove("running");
}

$("nextMove").addEventListener("click", () => {
    stopPractice();
    currentStep = (currentStep + 1) % getRoutine().length;
    showMove();
});

$("previousMove").addEventListener("click", () => {
    stopPractice();
    currentStep =
        (currentStep - 1 + getRoutine().length) % getRoutine().length;
    showMove();
});

$("resetCoach").addEventListener("click", () => {
    stopPractice();
    currentStep = 0;
    showMove();
});

["danceStyle", "danceLevel"].forEach(id => {
    $(id).addEventListener("change", () => {
        stopPractice();
        currentStep = 0;
        showMove();
    });
});

$("autoPractice").addEventListener("click", () => {
    if (practiceTimer) {
        stopPractice();
        return;
    }

    $("autoPractice").textContent = "Ⅱ PAUSE PRACTICE";
    $("autoPractice").classList.add("running");

    practiceTimer = setInterval(() => {
        if (currentStep < getRoutine().length - 1) {
            currentStep++;
            showMove();
        } else {
            stopPractice();
            $("autoPractice").textContent = "✓ ROUTINE COMPLETED";
        }
    }, 5000);
});

// =====================================
// STARTUP
// =====================================

showMove();

console.log("Jeevika Dance Floor is ready! 🪩");