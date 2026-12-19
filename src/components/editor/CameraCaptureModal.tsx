"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, Square, Video, X } from "lucide-react";
import { useApp } from "@/components/providers/AppContext";

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCaptureFile: (file: File) => Promise<void>;
}

export function CameraCaptureModal({
  open,
  onClose,
  onCaptureFile,
}: CameraCaptureModalProps) {
  const { t } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [mode, setMode] = useState<"photo" | "video">("photo");
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setRecording(false);
    setSeconds(0);
  }, []);

  const startStream = useCallback(async () => {
    stopStream();
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: mode === "video",
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setError(t.cameraPermissionError);
    }
  }, [facingMode, mode, stopStream, t.cameraPermissionError]);

  useEffect(() => {
    if (open) {
      void startStream();
    } else {
      stopStream();
    }
    return () => {
      stopStream();
    };
  }, [open, startStream, stopStream]);

  useEffect(() => {
    if (!recording) return;
    const interval = setInterval(() => {
      setSeconds((prev) => {
        if (prev >= 59) {
          recorderRef.current?.stop();
          return 60;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [recording]);

  if (!open) return null;

  const handleTakePhoto = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const file = new File([blob], `camera_${Date.now()}.webp`, {
          type: "image/webp",
        });
        stopStream();
        onClose();
        await onCaptureFile(file);
      },
      "image/webp",
      0.88
    );
  };

  const handleToggleRecord = () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }

    const stream = streamRef.current;
    if (!stream) return;

    chunksRef.current = [];
    const mimeCandidates = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4",
    ];
    const chosenMime =
      mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";

    const recorder = chosenMime
      ? new MediaRecorder(stream, {
          mimeType: chosenMime,
          videoBitsPerSecond: 2_200_000,
        })
      : new MediaRecorder(stream);

    let accumulatedBytes = 0;
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
        accumulatedBytes += ev.data.size;
        // Auto-stop safely before hitting 25MB limit (~23.5MB threshold)
        if (accumulatedBytes >= 23.5 * 1024 * 1024 && recorder.state === "recording") {
          recorder.stop();
        }
      }
    };

    recorder.onstop = async () => {
      const finalMime = chosenMime.includes("mp4") ? "video/mp4" : "video/webm";
      const ext = finalMime === "video/mp4" ? "mp4" : "webm";
      const blob = new Blob(chunksRef.current, { type: finalMime });
      if (blob.size > 0) {
        const file = new File([blob], `clip_${Date.now()}.${ext}`, {
          type: finalMime,
        });
        stopStream();
        onClose();
        await onCaptureFile(file);
      }
    };

    recorderRef.current = recorder;
    recorder.start(500);
    setSeconds(0);
    setRecording(true);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.cameraModalTitle}
    >
      <div className="w-full max-w-xl rounded-2xl bg-elevated border border-hairline shadow-modal overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-hairline">
          <h3 className="font-display font-semibold text-base text-ink-primary">
            {t.cameraModalTitle}
          </h3>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label={t.closeEditor}
            className="p-2 rounded-lg text-ink-secondary hover:bg-surface transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Mode Switcher */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-surface p-1 border border-hairline">
              <button
                type="button"
                disabled={recording}
                onClick={() => setMode("photo")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  mode === "photo"
                    ? "bg-elevated text-ink-primary shadow-sm"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                {t.cameraPhotoMode}
              </button>
              <button
                type="button"
                disabled={recording}
                onClick={() => setMode("video")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  mode === "video"
                    ? "bg-elevated text-ink-primary shadow-sm"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                {t.cameraVideoMode}
              </button>
            </div>

            <button
              type="button"
              disabled={recording}
              onClick={() =>
                setFacingMode((prev) =>
                  prev === "environment" ? "user" : "environment"
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-hairline bg-surface hover:bg-surface-hover text-xs font-medium text-ink-secondary transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t.cameraSwitchFacing}
            </button>
          </div>

          {/* Live Viewfinder */}
          <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black flex items-center justify-center">
            {error ? (
              <p className="px-6 text-center text-sm text-white/85">{error}</p>
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            )}

            {recording && (
              <div className="absolute top-3 left-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-600 text-white text-xs font-mono font-semibold shadow">
                <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                {String(Math.floor(seconds / 60)).padStart(2, "0")}:
                {String(seconds % 60).padStart(2, "0")} / 01:00
              </div>
            )}
          </div>

          {/* Capture CTA */}
          <div className="flex items-center justify-center pt-1 pb-1">
            {mode === "photo" ? (
              <button
                type="button"
                disabled={Boolean(error)}
                onClick={handleTakePhoto}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white font-medium text-sm inline-flex items-center gap-2 shadow-sm transition-all disabled:opacity-50"
              >
                <Camera className="w-4 h-4" />
                {t.cameraTakePhoto}
              </button>
            ) : (
              <button
                type="button"
                disabled={Boolean(error)}
                onClick={handleToggleRecord}
                className={`min-h-[44px] px-6 py-2.5 rounded-xl font-medium text-sm inline-flex items-center gap-2 shadow-sm transition-all disabled:opacity-50 ${
                  recording
                    ? "bg-red-600 hover:bg-red-700 text-white"
                    : "bg-accent hover:bg-accent-hover text-white"
                }`}
              >
                {recording ? (
                  <>
                    <Square className="w-4 h-4 fill-current" />
                    {t.cameraStopRecord}
                  </>
                ) : (
                  <>
                    <Video className="w-4 h-4" />
                    {t.cameraStartRecord}
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
