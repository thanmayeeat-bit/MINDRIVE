
const canvas = document.getElementById("gameCanvas");
const ctx = canvas ? canvas.getContext("2d") : null;

// =====================================
// GAME VARIABLES
// =====================================

let gameRunning = false;
let animationId = null;
let lastFrameTime = 0;

let score = 0;
let gameSpeed = 0;
let targetSpeed = 0;
let roadOffset = 0;

let eegConnected = false;
let eegPrediction = null;
let eegClass1Probability = 0;

const MAX_SPEED = 220;
const ROAD_WIDTH = 260;
const CAR_WIDTH = 42;
const CAR_HEIGHT = 75;

const keys = {};

// =====================================
// PRE-RACE READINESS VARIABLES
// =====================================

let selectedStressLevel = null;

// =====================================
// KEYBOARD CONTROLS
// =====================================

document.addEventListener("keydown", (event) => {
    keys[event.key.toLowerCase()] = true;

    if (["ArrowUp", "ArrowDown", " "].includes(event.key)) {
        event.preventDefault();
    }
});

document.addEventListener("keyup", (event) => {
    keys[event.key.toLowerCase()] = false;
});

// =====================================
// CANVAS
// =====================================

function resizeCanvas() {
    if (!canvas) return;

    canvas.width = canvas.clientWidth || 400;
    canvas.height = canvas.clientHeight || 560;

    drawGame();
}

function drawRoad() {
    if (!canvas || !ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const center = width / 2;
    const roadLeft = center - ROAD_WIDTH / 2;

    ctx.fillStyle = "#176b35";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#333333";
    ctx.fillRect(roadLeft, 0, ROAD_WIDTH, height);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(roadLeft, 0, 5, height);
    ctx.fillRect(roadLeft + ROAD_WIDTH - 5, 0, 5, height);

    // Road markings
    ctx.fillStyle = "#ffffff";

    const dashHeight = 45;
    const gap = 45;

    for (
        let y = -dashHeight + (roadOffset % (dashHeight + gap));
        y < height;
        y += dashHeight + gap
    ) {
        ctx.fillRect(center - 3, y, 6, dashHeight);
    }
}

function drawCar() {
    if (!canvas || !ctx) return;

    const center = canvas.width / 2;
    const carX = center - CAR_WIDTH / 2;
    const carY = canvas.height - CAR_HEIGHT - 35;

    ctx.fillStyle = "#1687ff";
    ctx.fillRect(carX, carY, CAR_WIDTH, CAR_HEIGHT);

    ctx.fillStyle = "#a8ddff";
    ctx.fillRect(carX + 7, carY + 13, CAR_WIDTH - 14, 25);

    ctx.fillStyle = "#d9f3ff";
    ctx.fillRect(carX + 8, carY + 5, CAR_WIDTH - 16, 12);
    ctx.fillRect(carX + 8, carY + 43, CAR_WIDTH - 16, 13);

    ctx.fillStyle = "#111111";
    ctx.fillRect(carX - 5, carY + 12, 6, 18);
    ctx.fillRect(carX + CAR_WIDTH - 1, carY + 12, 6, 18);
    ctx.fillRect(carX - 5, carY + 48, 6, 18);
    ctx.fillRect(carX + CAR_WIDTH - 1, carY + 48, 6, 18);

    ctx.fillStyle = "#ffff99";
    ctx.fillRect(carX + 5, carY + 2, 9, 5);
    ctx.fillRect(carX + CAR_WIDTH - 14, carY + 2, 9, 5);
}

function drawGame() {
    if (!canvas || !ctx || !canvas.width || !canvas.height) return;

    drawRoad();
    drawCar();
}

// =====================================
// DISPLAY
// =====================================

function updateSpeedDisplay() {
    const speedElement = document.getElementById("speed");
    const scoreElement = document.getElementById("score");

    if (speedElement) {
        speedElement.textContent = Math.round(gameSpeed);
    }

    if (scoreElement) {
        scoreElement.textContent = Math.floor(score);
    }
}

// =====================================
// GAME LOOP
// =====================================

function update(timestamp) {
    if (!gameRunning) return;

    if (!lastFrameTime) lastFrameTime = timestamp;

    const deltaTime = Math.min(
        (timestamp - lastFrameTime) / 1000,
        0.05
    );

    lastFrameTime = timestamp;

    // EEG speed control
    if (eegConnected && eegPrediction !== null) {
        targetSpeed = (eegClass1Probability / 100) * MAX_SPEED;
    } else {
        // Keyboard backup
        if (keys["arrowup"] || keys["w"]) {
            targetSpeed = Math.min(
                targetSpeed + 85 * deltaTime,
                MAX_SPEED
            );
        } else if (keys[" "] || keys["arrowdown"]) {
            targetSpeed = Math.max(
                targetSpeed - 110 * deltaTime,
                0
            );
        } else {
            targetSpeed = Math.max(
                targetSpeed - 20 * deltaTime,
                0
            );
        }
    }

    // Smooth speed changes
    const smoothing = 1 - Math.exp(-2.5 * deltaTime);

    gameSpeed += (targetSpeed - gameSpeed) * smoothing;

    // Actual speed controls road movement
    roadOffset += gameSpeed * deltaTime * 5;

    score += gameSpeed * deltaTime * 0.1;

    drawGame();
    updateSpeedDisplay();

    animationId = requestAnimationFrame(update);
}

// =====================================
// START AND STOP
// =====================================

function startGame() {
    if (!canvas) {
        console.error("Game canvas not found");
        return;
    }

    if (animationId) {
        cancelAnimationFrame(animationId);
    }

    score = 0;
    gameSpeed = 0;
    targetSpeed = 0;
    roadOffset = 0;
    lastFrameTime = 0;

    gameRunning = true;

    const overlay = document.getElementById("gameOverlay");

    if (overlay) {
        overlay.style.display = "none";
    }

    drawGame();
    updateSpeedDisplay();

    animationId = requestAnimationFrame(update);
}

function endGame() {
    gameRunning = false;

    if (animationId) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }

    const overlay = document.getElementById("gameOverlay");

    if (overlay) {
        overlay.style.display = "flex";
    }
}

window.startGame = startGame;
window.endGame = endGame;

// =====================================
// START RACE BUTTON
// =====================================

const startButton = document.getElementById("startBtn");

if (startButton) {
    startButton.addEventListener("click", startGame);
}

// =====================================
// EEG PYTHON BRIDGE
// =====================================

async function updateEEGDisplay() {
    try {
        const response = await fetch(
            "http://127.0.0.1:8765/status"
        );

        if (!response.ok) {
            throw new Error("Bridge response error");
        }

        const data = await response.json();

        eegConnected = data.connected === true;
        eegPrediction = data.prediction;

        const probabilities = data.probabilities || {};

        eegClass1Probability = Number(
            probabilities["1.0"] ?? probabilities["1"] ?? 0
        );

        // Match the actual HTML IDs
        const deviceStatus = document.getElementById("deviceStatus");
        const focusLevel = document.getElementById("focusLevel");
        const focusBar = document.getElementById("focusBar");

        if (deviceStatus) {
            deviceStatus.textContent = eegConnected
                ? "CONNECTED"
                : "NOT CONNECTED";
        }

        if (focusLevel) {
            focusLevel.textContent =
                eegConnected && eegPrediction !== null
                    ? eegClass1Probability.toFixed(1) + "%"
                    : "WAITING";
        }

        if (focusBar) {
            focusBar.style.width =
                eegConnected ? eegClass1Probability + "%" : "0%";
        }

    } catch (error) {
        eegConnected = false;
        eegPrediction = null;
        eegClass1Probability = 0;

        const deviceStatus = document.getElementById("deviceStatus");
        const focusLevel = document.getElementById("focusLevel");
        const focusBar = document.getElementById("focusBar");

        if (deviceStatus) deviceStatus.textContent = "NOT CONNECTED";
        if (focusLevel) focusLevel.textContent = "WAITING";
        if (focusBar) focusBar.style.width = "0%";

        console.log("EEG bridge error:", error);
    }

    // Update readiness hardware information too
    updateReadinessHardwareDisplay();
}

// =====================================
// PRE-RACE STRESS SELECTION
// =====================================

const stressButtons = document.querySelectorAll("[data-stress-value]");

stressButtons.forEach(button => {
    button.addEventListener("click", () => {
        selectedStressLevel = Number(button.dataset.stressValue);

        // Remove previous selection
        stressButtons.forEach(option => {
            option.classList.remove("selected");
        });

        // Highlight selected option
        button.classList.add("selected");

        // Update readiness message
        const readinessMessage = document.getElementById("readinessMessage");

        if (readinessMessage) {
            readinessMessage.textContent =
                "Stress level " + selectedStressLevel +
                " selected. Now check your readiness.";
        }
    });
});

// =====================================
// READINESS HARDWARE DISPLAY
// =====================================

function updateReadinessHardwareDisplay() {
    const readinessDeviceStatus =
        document.getElementById("readinessDeviceStatus");

    const readinessSignalQuality =
        document.getElementById("readinessSignalQuality");

    if (readinessDeviceStatus) {
        readinessDeviceStatus.textContent = eegConnected
            ? "CONNECTED"
            : "NOT CONNECTED";
    }

    if (readinessSignalQuality) {
        readinessSignalQuality.textContent =
            eegConnected
                ? "NOT VERIFIED"
                : "NO EEG SIGNAL";
    }
}

// =====================================
// READINESS CHECK BUTTON
// =====================================

const readinessButton =
    document.getElementById("runReadinessCheck");

if (readinessButton) {
    readinessButton.addEventListener("click", () => {
        const readinessResult =
            document.getElementById("readinessResult");

        const readinessMessage =
            document.getElementById("readinessMessage");

        if (!readinessResult || !readinessMessage) return;

        // Stress rating is required for this assessment
        if (selectedStressLevel === null) {
            readinessResult.textContent = "ASSESSMENT INCOMPLETE";
            readinessMessage.textContent =
                "Please select your stress level from 1 to 5 first.";
            return;
        }

        // EEG is currently disconnected
        if (!eegConnected) {
            readinessResult.textContent = "EEG NOT CONNECTED";

            readinessMessage.textContent =
                "Your stress rating is " + selectedStressLevel +
                "/5. The EEG device is not connected. " +
                "You can connect it or use the game's keyboard controls.";

            return;
        }

        // High self-reported stress
        if (selectedStressLevel >= 4) {
            readinessResult.textContent = "TAKE A SHORT PAUSE";

            readinessMessage.textContent =
                "You reported a higher stress level (" +
                selectedStressLevel + "/5). Consider taking a short " +
                "break and starting when you feel comfortable. " +
                "This is only a self-reported check.";

            return;
        }

        // Lower or moderate self-reported stress, with EEG connected
        readinessResult.textContent = "READY TO TRY";

        readinessMessage.textContent =
            "Your stress rating is " + selectedStressLevel +
            "/5 and your EEG device is connected. " +
            "Signal quality is not verified yet. " +
            "You may continue to the game when you feel comfortable.";
    });
}

// =====================================
// PAGE NAVIGATION
// =====================================

const navButtons = document.querySelectorAll(".nav");
const pages = document.querySelectorAll(".page");
const pageTitle = document.getElementById("pageTitle");

const pageNames = {
    home: "Dashboard",
    readiness: "Pre-Race Check",
    quick: "Quick Race",
    eeg: "EEG Control Center",
    practice: "Practice Mode",
    stats: "Race Stats",
    settings: "Settings",
    about: "About MindDrive"
};

function showPage(pageName) {
    pages.forEach(page => page.classList.remove("active"));
    navButtons.forEach(button => button.classList.remove("active"));

    const selectedPage = document.getElementById(pageName);

    if (selectedPage) {
        selectedPage.classList.add("active");
    }

    const selectedButton = document.querySelector(
        `.nav[data-page="${pageName}"]`
    );

    if (selectedButton) {
        selectedButton.classList.add("active");
    }

    if (pageTitle) {
        pageTitle.textContent = pageNames[pageName] || "MINDDRIVE";
    }

    if (pageName === "quick") {
        resizeCanvas();
    }

    if (pageName === "readiness") {
        updateReadinessHardwareDisplay();
    }
}

// Sidebar navigation
navButtons.forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.page);
    });
});

// Dashboard navigation buttons
document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.go);
    });
});

// =====================================
// INITIALIZATION
// =====================================

window.addEventListener("resize", resizeCanvas);

resizeCanvas();
updateSpeedDisplay();

updateEEGDisplay();
setInterval(updateEEGDisplay, 500);
