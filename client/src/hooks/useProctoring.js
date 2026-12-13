import { useState, useEffect, useRef } from 'react';

// Switching tabs fires both "visibilitychange" and "blur", and a permission prompt can
// fire "blur" too. Events this close together count as one warning.
const WARNING_COOLDOWN_MS = 2000;

export const useProctoring = (onCheatAttempt) => {
    const [stream, setStream] = useState(null);
    const [isCameraActive, setIsCameraActive] = useState(false);
    const [warnings, setWarnings] = useState(0);
    const streamRef = useRef(null);
    const warningsRef = useRef(0);
    const lastWarningAtRef = useRef(0);
    // Always call the latest callback, so it sees the page's current state.
    const onCheatAttemptRef = useRef(onCheatAttempt);
    onCheatAttemptRef.current = onCheatAttempt;

    // Initialize Camera/Mic
    useEffect(() => {
        let cancelled = false;
        const startProctoring = async () => {
            try {
                const mediaStream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: true,
                });
                // The page was left before the user answered the permission prompt.
                if (cancelled) {
                    mediaStream.getTracks().forEach(track => track.stop());
                    return;
                }
                setStream(mediaStream);
                streamRef.current = mediaStream;
                setIsCameraActive(true);
            } catch (err) {
                if (cancelled) return;
                console.error("Failed to access camera/microphone:", err);
                // Handle permission denial or errors
                onCheatAttemptRef.current?.("Camera/Microphone access is required for this interview", 1);
            }
        };

        startProctoring();

        return () => {
            cancelled = true;
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
                streamRef.current = null;
            }
        };
    }, []); // Only run once on mount

    // Monitor Tab Switching and Window Focus
    useEffect(() => {
        const incrementWarning = (reason) => {
            const now = Date.now();
            if (now - lastWarningAtRef.current < WARNING_COOLDOWN_MS) return;
            lastWarningAtRef.current = now;
            warningsRef.current += 1;
            setWarnings(warningsRef.current);
            onCheatAttemptRef.current?.(reason, warningsRef.current);
        };

        const handleVisibilityChange = () => {
            if (document.hidden) {
                incrementWarning("Tab Switched");
            }
        };

        const handleWindowBlur = () => {
            incrementWarning("Window Lost Focus");
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);
        window.addEventListener("blur", handleWindowBlur);

        return () => {
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            window.removeEventListener("blur", handleWindowBlur);
        };
    }, []);

    return { stream, isCameraActive, warnings };
};
