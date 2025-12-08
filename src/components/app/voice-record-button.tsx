"use client";

import React, { useState, useRef, useCallback } from "react";
import { Mic, MicOff, Loader2, X, Check, Play, Pause } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ElegantButton } from "@/components/app/buttons/elegant-button";
import styles from "@/components/app/buttons/spacious-ai-button.module.css";

interface VoiceRecordButtonProps {
  onTranscriptionComplete: (text: string) => void;
  className?: string;
  disabled?: boolean;
  isLoggedIn?: boolean;
  onLoginRequired?: () => void;
}

interface AudioPreview {
  blob: Blob;
  url: string;
  duration: number;
}

/**
 * Voice recording button that captures audio and sends it for transcription
 */
export function VoiceRecordButton({
  onTranscriptionComplete,
  className = "",
  disabled = false,
  isLoggedIn = true,
  onLoginRequired,
}: VoiceRecordButtonProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [audioPreview, setAudioPreview] = useState<AudioPreview | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const recordingTimeRef = useRef(0); // Track recording time in a ref for accurate capture

  /**
   * Start recording audio from the microphone
   */
  const startRecording = useCallback(async () => {
    // Check if user is logged in before starting recording
    if (!isLoggedIn) {
      onLoginRequired?.();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "audio/mp4",
      });

      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: mediaRecorder.mimeType,
        });
        const url = URL.createObjectURL(blob);

        // Use the ref value for accurate duration
        setAudioPreview({
          blob,
          url,
          duration: recordingTimeRef.current,
        });
        setShowPreview(true);
      };

      mediaRecorder.start(100); // Collect data every 100ms
      setIsRecording(true);
      setRecordingTime(0);
      recordingTimeRef.current = 0;

      // Start timer
      timerRef.current = setInterval(() => {
        recordingTimeRef.current += 1;
        setRecordingTime(recordingTimeRef.current);
      }, 1000);

      toast.info("Recording started", {
        description: "Speak clearly into your microphone",
      });
    } catch (error) {
      console.error("Error accessing microphone:", error);
      toast.error("Microphone access denied", {
        description: "Please allow microphone access to record audio",
      });
    }
  }, [isLoggedIn, onLoginRequired]);

  /**
   * Stop recording and show preview
   */
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);

      // Stop timer
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }

      // Stop all tracks
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    }
  }, [isRecording]);

  /**
   * Handle click on the record button
   */
  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (disabled || isTranscribing) return;

      if (isRecording) {
        stopRecording();
      } else {
        startRecording();
      }
    },
    [disabled, isTranscribing, isRecording, stopRecording, startRecording]
  );

  /**
   * Play/pause audio preview
   */
  const togglePlayback = useCallback(() => {
    if (!audioRef.current || !audioPreview) return;

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play();
      setIsPlaying(true);
    }
  }, [isPlaying, audioPreview]);

  /**
   * Cancel the recording and close preview
   */
  const handleCancel = useCallback(() => {
    if (audioPreview?.url) {
      URL.revokeObjectURL(audioPreview.url);
    }
    setAudioPreview(null);
    setShowPreview(false);
    setIsPlaying(false);
    setRecordingTime(0);
  }, [audioPreview]);

  /**
   * Send audio for transcription
   */
  const handleConfirm = useCallback(async () => {
    if (!audioPreview) return;

    setIsTranscribing(true);

    try {
      const formData = new FormData();

      // Determine file extension from MIME type
      const ext = audioPreview.blob.type.includes("webm") ? "webm" : "mp4";
      formData.append("file", audioPreview.blob, `recording.${ext}`);

      const response = await fetch("/api/audio/transcribe", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (response.ok && data.text) {
        onTranscriptionComplete(data.text);
        toast.success("Transcription complete", {
          description: "Your voice note has been converted to text",
        });
        handleCancel();
      } else {
        throw new Error(data.error || "Failed to transcribe audio");
      }
    } catch (error) {
      console.error("Transcription error:", error);
      toast.error("Transcription failed", {
        description:
          error instanceof Error ? error.message : "Please try again",
      });
    } finally {
      setIsTranscribing(false);
    }
  }, [audioPreview, onTranscriptionComplete, handleCancel]);

  /**
   * Format seconds to MM:SS
   */
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <>
      {/* Recording Button */}
      <div
        onClick={handleClick}
        className={`${styles.button} ${className} cursor-pointer flex items-center justify-center`}
        style={{
          padding: "12px 16px",
        }}
        role="button"
        tabIndex={0}
        aria-label={isRecording ? "Stop recording" : "Start voice recording"}
      >
        {isTranscribing ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : isRecording ? (
          <div className="relative">
            <MicOff className="h-5 w-5 text-red-400" />
            <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full animate-pulse" />
          </div>
        ) : (
          <Mic className="h-5 w-5" />
        )}
      </div>

      {/* Recording Timer Indicator */}
      {isRecording && (
        <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 text-sm text-muted-foreground flex items-center gap-2">
          <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
          <span>{formatTime(recordingTime)}</span>
        </div>
      )}

      {/* Audio Preview Dialog */}
      <Dialog
        open={showPreview}
        onOpenChange={(open) => !open && handleCancel()}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Voice Recording Preview</DialogTitle>
            <DialogDescription>
              Listen to your recording before sending for transcription
            </DialogDescription>
          </DialogHeader>

          <div className="py-6">
            {audioPreview && (
              <div className="flex flex-col items-center gap-4">
                {/* Audio Player */}
                <audio
                  ref={audioRef}
                  src={audioPreview.url}
                  onEnded={() => setIsPlaying(false)}
                  className="hidden"
                />

                {/* Playback Controls */}
                <div className="flex items-center gap-4 w-full justify-center">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-14 w-14 rounded-full"
                    onClick={togglePlayback}
                  >
                    {isPlaying ? (
                      <Pause className="h-6 w-6" />
                    ) : (
                      <Play className="h-6 w-6 ml-1" />
                    )}
                  </Button>
                </div>

                {/* Duration */}
                <p className="text-sm text-muted-foreground">
                  Duration: {formatTime(audioPreview.duration)}
                </p>

                {/* Waveform Visualization (simplified) */}
                <div className="w-full h-12 bg-muted/30 rounded-lg flex items-center justify-center gap-1 px-4">
                  {Array.from({ length: 30 }).map((_, i) => (
                    <div
                      key={i}
                      className="w-1 bg-primary/60 rounded-full transition-all"
                      style={{
                        height: `${Math.random() * 80 + 20}%`,
                        opacity: isPlaying ? 1 : 0.5,
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="flex-row gap-2 sm:justify-between">
            <Button
              variant="outline"
              onClick={handleCancel}
              disabled={isTranscribing}
              className="flex-1"
            >
              <X className="h-4 w-4 mr-2" />
              Cancel
            </Button>
            <ElegantButton
              onClick={handleConfirm}
              disabled={isTranscribing}
              className="flex-1 flex items-center justify-center gap-2"
            >
              {isTranscribing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Transcribing...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  Transcribe
                </>
              )}
            </ElegantButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
