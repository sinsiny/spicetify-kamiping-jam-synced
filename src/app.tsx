import { SettingsSection } from "spcr-settings";
import { hyperSprite, HYPER_FRAME_COUNT } from "./resources/hyper";

// hyper.gif is a 4-frame head shake: A (left) -> B (center) -> C (right) -> D (center).
// A and C are the "hits", so by default one full cycle spans 2 beats and A lands on a beat.
//
// Instead of playing a video at an estimated rate and resetting it now and then (which drifts),
// the frame to show is computed every animation frame directly from the song position and the
// track's beat grid. Pausing, seeking and tempo changes are therefore always in sync.

const settings = new SettingsSection("Kamiping Settings", "kamiping-settings");
const ELEMENT_ID = "kamiping-sprite";
const FALLBACK_BPM = 120;

let audioData: any = null; // audio analysis of the current track
let audioDataUri: string | null = null; // track the analysis belongs to
let currentFrame = -1;

function getNumberSetting(id: string, fallback: number): number {
    const value = Number(settings.getFieldValue(id));
    return Number.isFinite(value) && String(settings.getFieldValue(id) ?? "").trim() !== "" ? value : fallback;
}

function getBeatsPerCycle(): number {
    const value = Number(String(settings.getFieldValue("kamiping-beats-per-cycle") ?? "2"));
    return value > 0 ? value : 2;
}

// Fetch audio analysis (beats, tempo) with retries
async function fetchAudioData(uri?: string, retryDelay = 200, maxRetries = 10): Promise<any> {
    try {
        return await Spicetify.getAudioData(uri);
    } catch (error) {
        if (maxRetries > 0) {
            await new Promise(resolve => setTimeout(resolve, retryDelay));
            return fetchAudioData(uri, retryDelay, maxRetries - 1);
        }
        console.warn("[KAMIPING] Could not fetch audio data, falling back to fixed BPM:", error);
        return null;
    }
}

async function loadAudioDataForCurrentTrack() {
    const uri = Spicetify.Player.data?.item?.uri ?? null;
    audioData = null;
    audioDataUri = uri;
    if (!uri) return;
    const data = await fetchAudioData(uri);
    if (audioDataUri !== uri) return; // track changed while fetching
    audioData = data;
    console.log("[KAMIPING] Audio data loaded:", {
        tempo: data?.track?.tempo,
        beats: data?.beats?.length,
    });
}

// Continuous beat position (beat index + fraction) at the given song time in seconds
function beatPositionAt(seconds: number): number {
    const beats = audioData?.beats;
    if (beats && beats.length > 1) {
        if (seconds < beats[0].start) {
            const firstDuration = beats[1].start - beats[0].start;
            return (seconds - beats[0].start) / firstDuration;
        }
        // Binary search for the last beat starting at or before `seconds`
        let lo = 0;
        let hi = beats.length - 1;
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (beats[mid].start <= seconds) lo = mid;
            else hi = mid - 1;
        }
        const beat = beats[lo];
        const next = beats[lo + 1];
        const duration = next ? next.start - beat.start : beat.duration || (beats[lo].start - beats[lo - 1].start);
        return lo + (seconds - beat.start) / duration;
    }
    const bpm = audioData?.track?.tempo || getNumberSetting("kamiping-fallback-bpm", FALLBACK_BPM);
    return (seconds * bpm) / 60;
}

function frameAt(progressMs: number): number {
    const offsetMs = getNumberSetting("kamiping-offset-ms", 0);
    const beatPos = beatPositionAt((progressMs + offsetMs) / 1000);
    const cyclePos = beatPos / getBeatsPerCycle();
    // +0.5 so the hit frame is centered on the beat rather than starting at it
    const frame = Math.floor(cyclePos * HYPER_FRAME_COUNT + 0.5);
    return ((frame % HYPER_FRAME_COUNT) + HYPER_FRAME_COUNT) % HYPER_FRAME_COUNT;
}

function renderLoop() {
    const element = document.getElementById(ELEMENT_ID);
    if (element) {
        const frame = frameAt(Spicetify.Player.getProgress());
        if (frame !== currentFrame) {
            currentFrame = frame;
            element.style.backgroundPositionX = `${(frame * 100) / (HYPER_FRAME_COUNT - 1)}%`;
        }
    }
    requestAnimationFrame(renderLoop);
}

async function waitForElement(selector: string, maxAttempts = 50, interval = 100) {
    for (let attempts = 0; attempts < maxAttempts; attempts++) {
        const element = document.querySelector(selector);
        if (element) return element;
        await new Promise(resolve => setTimeout(resolve, interval));
    }
    throw new Error(`Element ${selector} not found after ${maxAttempts} attempts.`);
}

async function createSpriteElement() {
    try {
        const bottomPlayerClass = ".main-nowPlayingBar-right";
        const leftLibraryClass = ".main-yourLibraryX-libraryItemContainer";
        const leftSize = getNumberSetting("kamiping-left-size", 100);
        const commonStyle = `aspect-ratio: 16 / 9; background-image: url("${hyperSprite}"); background-size: ${HYPER_FRAME_COUNT * 100}% 100%; background-repeat: no-repeat;`;
        const bottomPlayerStyle = `${commonStyle} height: 65px; flex-shrink: 0;`;
        const leftLibraryStyle = `${commonStyle} width: ${leftSize}%; max-width: 300px; position: absolute; bottom: 0; pointer-events: none; z-index: 1;`;
        const isBottom = settings.getFieldValue("kamiping-position") === "Bottom (Player)";

        const targetElement = await waitForElement(isBottom ? bottomPlayerClass : leftLibraryClass);
        document.getElementById(ELEMENT_ID)?.remove();

        const element = document.createElement("div");
        element.id = ELEMENT_ID;
        element.setAttribute("style", isBottom ? bottomPlayerStyle : leftLibraryStyle);
        currentFrame = -1;
        targetElement.insertBefore(element, targetElement.firstChild);
    } catch (error) {
        console.error("[KAMIPING] Could not create element: ", error);
    }
}

async function main() {
    while (!Spicetify?.Player?.addEventListener || !Spicetify?.getAudioData || !Spicetify?.Player?.getProgress) {
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    console.log("[KAMIPING] Extension loaded.");

    settings.addDropDown("kamiping-position", "Position", ["Bottom (Player)", "Left (Library)"], 0);
    settings.addDropDown("kamiping-beats-per-cycle", "Beats per head-shake cycle (left+right). 2 = shake on every beat, 4 = half speed, 1 = double speed", ["1", "2", "4"], 1);
    settings.addInput("kamiping-offset-ms", "Timing offset in ms (positive = earlier, negative = later; Default: 0)", "");
    settings.addInput("kamiping-fallback-bpm", "BPM used when the track has no beat data (Default: 120)", "");
    settings.addInput("kamiping-left-size", "Size on the left library in % (Left only, Default: 100)", "");
    settings.addButton("kamiping-reload", "Apply position / size", "Save and reload", () => { createSpriteElement(); });
    settings.pushSettings();

    await createSpriteElement();
    loadAudioDataForCurrentTrack();
    requestAnimationFrame(renderLoop);

    Spicetify.Player.addEventListener("songchange", () => {
        loadAudioDataForCurrentTrack();
    });
}

export default main;
