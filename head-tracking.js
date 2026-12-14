
import {
    FaceLandmarker,
    FilesetResolver
} from "@mediapipe/tasks-vision";

let faceLandmarker = null;
let cameraStream = null;
let tracking = false;
let animationFrame = null;

let neutralYaw = null;
let calibrationValues = [];
let smoothedSteering = 0;

const video = document.getElementById("headCamera");
const status = document.getElementById("headTrackingStatus");
const direction = document.getElementById("headDirection");

window.headTrackingActive = false;
window.headSteering = 0;

function updateStatus(message) {
    if (status) status.textContent = "Camera: " + message;
}

async function startHeadTracking() {
    if (tracking) return;

    try {
        updateStatus("Starting...");

        if (!faceLandmarker) {
            updateStatus("Loading model...");

            const vision = await FilesetResolver.forVisionTasks(
                "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm"
            );

            faceLandmarker = await FaceLandmarker.createFromOptions(
                vision,
                {
                    baseOptions: {
                        modelAssetPath:
                            "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
                        delegate: "CPU"
                    },
                    runningMode: "VIDEO",
                    numFaces: 1
                }
            );
        }

        updateStatus("Requesting camera...");

        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: "user",
                width: 640,
                height: 480
            },
            audio: false
        });

        video.srcObject = cameraStream;
        await video.play();

        tracking = true;
        window.headTrackingActive = true;

        neutralYaw = null;
        calibrationValues = [];
        smoothedSteering = 0;
        window.headSteering = 0;

        updateStatus("Calibrating - face forward");
        trackHead();

    } catch (error) {
        console.error("Head tracking error:", error);

        updateStatus("Error - check camera permission");
        window.headTrackingActive = false;
        tracking = false;
    }
}

function trackHead() {
    if (!tracking) return;

    if (video.readyState >= 2) {
        const result = faceLandmarker.detectForVideo(
            video,
            performance.now()
        );

        if (result.faceLandmarks && result.faceLandmarks.length > 0) {
            const landmarks = result.faceLandmarks[0];

            // Eye positions
            const leftEye = landmarks[33];
            const rightEye = landmarks[263];

            // Nose position
            const nose = landmarks[1];

            const eyeCenter = (leftEye.x + rightEye.x) / 2;
            const eyeDistance = Math.abs(rightEye.x - leftEye.x);

            if (eyeDistance > 0.001) {
                // Nose movement relative to the eye centre
                const yaw = (nose.x - eyeCenter) / eyeDistance;

                // Calibrate straight-facing position
                if (neutralYaw === null) {
                    calibrationValues.push(yaw);

                    if (calibrationValues.length >= 30) {
                        neutralYaw =
                            calibrationValues.reduce((a, b) => a + b, 0) /
                            calibrationValues.length;

                        updateStatus("Tracking active");
                        if (direction) {
                            direction.textContent = "HEAD: CENTER";
                        }
                    }
                } else {
                    const difference = yaw - neutralYaw;

                    const deadZone = 0.035;
                    const sensitivity = 0.13;

                    let steering = 0;

                    if (Math.abs(difference) > deadZone) {
                        steering = Math.max(
                            -1,
                            Math.min(
                                1,
                                (difference - Math.sign(difference) * deadZone) /
                                sensitivity
                            )
                        );
                    }

                    // Smooth movement to reduce camera jitter
                    smoothedSteering +=
                        (steering - smoothedSteering) * 0.18;

                    // Convert to car steering range
                    // Mirrored preview: invert direction.
                    window.headSteering = -smoothedSteering * 45;

                    if (window.headSteering < -7) {
                        if (direction) direction.textContent = "HEAD: LEFT";
                    } else if (window.headSteering > 7) {
                        if (direction) direction.textContent = "HEAD: RIGHT";
                    } else {
                        if (direction) direction.textContent = "HEAD: CENTER";
                    }
                }
            }

        } else {
            window.headSteering = 0;
            smoothedSteering = 0;

            if (direction) {
                direction.textContent = "HEAD: FACE NOT DETECTED";
            }
        }
    }

    animationFrame = requestAnimationFrame(trackHead);
}

function stopHeadTracking() {
    tracking = false;
    window.headTrackingActive = false;
    window.headSteering = 0;

    if (animationFrame) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }

    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
    }

    if (video) video.srcObject = null;

    updateStatus("Stopped");

    if (direction) {
        direction.textContent = "HEAD: CENTER";
    }
}

window.startHeadTracking = startHeadTracking;
window.stopHeadTracking = stopHeadTracking;
