import { useState, useRef, useCallback } from "react";
import { toast } from "sonner";

interface AudioPreview {
  blob: Blob;
  url: string;
  duration: number;
}

interface UseVoiceRecordingProps {
  onTranscriptionComplete: (text: string) => void;
  isLoggedIn?: boolean;
  onLoginRequired?: () => void;
}

export function useVoiceRecording({
  onTranscriptionComplete,
  isLoggedIn = true,
  onLoginRequired,
}: UseVoiceRecordingProps) {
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
  const recordingTimeRef = useRef(0);

  /**
   * Start recording audio from the microphone
   */
  const startRecording = useCallback(async () => {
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

        setAudioPreview({
          blob,
          url,
          duration: recordingTimeRef.current,
        });
        setShowPreview(true);
      };

      mediaRecorder.start(100);
      setIsRecording(true);
      setRecordingTime(0);
      recordingTimeRef.current = 0;

      // Start timer
      timerRef.current = setInterval(() => {
        recordingTimeRef.current += 1;
        setRecordingTime((prev) => prev + 1);
      }, 1000);

      toast.success("Recording started");
    } catch (error) {
      console.error("Error accessing microphone:", error);
      toast.error("Failed to access microphone");
    }
  }, [isLoggedIn, onLoginRequired]);

  /**
   * Stop recording and show preview
   */
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);

      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }

      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, [isRecording]);

  /**
   * Toggle recording state
   */
  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  /**
   * Play/pause audio preview
   */
  const togglePlayback = useCallback(() => {
    if (!audioPreview) return;

    if (!audioRef.current) {
      audioRef.current = new Audio(audioPreview.url);
      audioRef.current.onended = () => setIsPlaying(false);
    }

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
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioPreview?.url) {
      URL.revokeObjectURL(audioPreview.url);
    }
    setAudioPreview(null);
    setShowPreview(false);
    setIsPlaying(false);
  }, [audioPreview]);

  /**
   * Send audio for transcription
   */
  const handleConfirm = useCallback(async () => {
    if (!audioPreview) return;

    setIsTranscribing(true);

    try {
      const formData = new FormData();
      formData.append("audio", audioPreview.blob, "recording.webm");

      const response = await fetch("/api/audio/transcribe", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Transcription failed");
      }

      const data = await response.json();
      const transcription = data.text || "";

      if (transcription) {
        onTranscriptionComplete(transcription);
        toast.success("Transcription complete!");
      } else {
        toast.error("No speech detected");
      }

      handleCancel();
    } catch (error) {
      console.error("Transcription error:", error);
      toast.error("Failed to transcribe audio");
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

  return {
    isRecording,
    isTranscribing,
    showPreview,
    audioPreview,
    isPlaying,
    recordingTime,
    toggleRecording,
    togglePlayback,
    handleCancel,
    handleConfirm,
    formatTime,
  };
}
