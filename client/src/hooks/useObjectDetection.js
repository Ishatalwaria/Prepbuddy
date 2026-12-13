import { useEffect, useRef, useState } from 'react';

// TensorFlow.js and the COCO-SSD model are ~1.8 MB of JavaScript. They are loaded with a
// dynamic import after the interview page has rendered, so the page itself stays small
// and the first question appears without waiting for them.
const loadDetector = async () => {
    const [tf, cocoSsd] = await Promise.all([import('@tensorflow/tfjs'), import('@tensorflow-models/coco-ssd')]);
    await tf.ready();
    return cocoSsd.load();
};

const useObjectDetection = ({ videoRef, onPhoneDetected }) => {
    const [model, setModel] = useState(null);
    const [isDetecting, setIsDetecting] = useState(false);
    const detectionIntervalRef = useRef(null);

    useEffect(() => {
        let cancelled = false;
        const loadModel = async () => {
            try {
                const loadedModel = await loadDetector();
                if (cancelled) return;
                setModel(loadedModel);
                console.log('📦 Object Detection Model Loaded');
            } catch (err) {
                console.error('Failed to load object detection model:', err);
            }
        };
        loadModel();
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (model && videoRef.current && !isDetecting) {
            startDetection();
        }
        return () => stopDetection();
    }, [model, videoRef]);

    const startDetection = () => {
        setIsDetecting(true);
        detectionIntervalRef.current = setInterval(async () => {
            if (videoRef.current && videoRef.current.readyState === 4) {
                try {
                    const predictions = await model.detect(videoRef.current);

                    const phonePrediction = predictions.find(
                        (p) => p.class === 'cell phone' && p.score > 0.6
                    );

                    if (phonePrediction) {
                        console.warn('📱 Phone Detected!', phonePrediction);
                        if (onPhoneDetected) onPhoneDetected();
                    }
                } catch {
                    // console.warn("Detection frame skipped");
                }
            }
        }, 1000); // Check every second to save resources
    };

    const stopDetection = () => {
        if (detectionIntervalRef.current) {
            clearInterval(detectionIntervalRef.current);
            detectionIntervalRef.current = null;
        }
        setIsDetecting(false);
    };

    return { isDetecting };
};

export default useObjectDetection;
