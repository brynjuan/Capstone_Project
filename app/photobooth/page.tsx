"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Webcam from "react-webcam";
import { motion, AnimatePresence } from "framer-motion";
import { QRCodeCanvas } from "qrcode.react";
import NextImage from "next/image";
import Link from "next/link";
import imageCompression from "browser-image-compression";
import { Camera, RefreshCw, Download, Timer, ArrowLeft, CheckCircle, XCircle } from "lucide-react";
import { uploadPhotoboothImage } from "../actions/kiosk";

export default function PhotoboothPage() {
  const webcamRef = useRef<Webcam>(null);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const alertTimerRef = useRef<NodeJS.Timeout | null>(null);

  const [cameraKey, setCameraKey] = useState(0);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [cameraError, setCameraError] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [showFlash, setShowFlash] = useState(false);

  const [photoboothResult, setPhotoboothResult] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoboothUrl, setPhotoboothUrl] = useState<string | null>(null);

  const [alertData, setAlertData] = useState<{
    show: boolean;
    type: "success" | "error";
    title: string;
    message: string;
  }>({ show: false, type: "success", title: "", message: "" });

  const playSound = useCallback((src: string, volume = 0.6) => {
    const audio = new Audio(src);
    audio.volume = volume;
    audio.play().catch(() => {});
  }, []);

  const showAlert = useCallback(
    (type: "success" | "error", title: string, message: string) => {
      playSound(type === "success" ? "/sounds/succes.mp3" : "/sounds/error.mp3", 0.7);
      setAlertData({ show: true, type, title, message });
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
      alertTimerRef.current = setTimeout(() => {
        setAlertData((prev) => ({ ...prev, show: false }));
      }, 4500);
    },
    [playSound]
  );

  useEffect(() => {
    return () => {
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    };
  }, []);

  const retryCamera = () => {
    setCameraError(false);
    setCameraKey((prev) => prev + 1);
  };

  const toggleFacingMode = () => {
    setCameraError(false);
    setFacingMode((prev) => (prev === "user" ? "environment" : "user"));
    setCameraKey((prev) => prev + 1);
  };

  const capturePhoto = useCallback(() => {
    if (!webcamRef.current) return;
    const webcamImageSrc = webcamRef.current.getScreenshot();
    if (!webcamImageSrc) {
      showAlert("error", "Kamera Belum Siap", "Pastikan izin kamera aktif lalu coba lagi.");
      return;
    }

    setShowFlash(true);
    setTimeout(() => setShowFlash(false), 250);

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const webcamImg = new window.Image();
    const frameImg = new window.Image();

    webcamImg.onload = () => {
      canvas.width = webcamImg.width;
      canvas.height = webcamImg.height;
      ctx?.drawImage(webcamImg, 0, 0, canvas.width, canvas.height);

      frameImg.onload = async () => {
        ctx?.drawImage(frameImg, 0, 0, canvas.width, canvas.height);
        const finalImage = canvas.toDataURL("image/jpeg", 0.9);

        const processUpload = async (imgData: string) => {
          setPhotoboothResult(imgData);
          setIsUploadingPhoto(true);
          try {
            const response = await uploadPhotoboothImage(imgData);
            if (response.success && response.url) {
              setPhotoboothUrl(response.url);
              playSound("/sounds/succes.mp3", 0.7);
            } else {
              showAlert("error", "Gagal Mengunggah", "Tidak dapat menyimpan foto ke server Telkom.");
            }
          } catch {
            showAlert("error", "Gagal Mengunggah", "Terjadi kesalahan koneksi saat mengunggah foto.");
          } finally {
            setIsUploadingPhoto(false);
          }
        };

        try {
          const res = await fetch(finalImage);
          const blob = await res.blob();
          const options = { maxSizeMB: 0.5, maxWidthOrHeight: 1024, useWebWorker: true };
          const compressedFile = await imageCompression(
            new File([blob], "photobooth.jpg", { type: "image/jpeg" }),
            options
          );
          const reader = new FileReader();
          reader.onloadend = async () => {
            await processUpload(reader.result as string);
          };
          reader.readAsDataURL(compressedFile);
        } catch {
          await processUpload(finalImage);
        }
      };

      frameImg.onerror = () => {
        showAlert("error", "Bingkai Tidak Ditemukan", "Gagal memuat bingkai foto Telkom.");
      };
      frameImg.src = "/frame-telkom.png";
    };

    webcamImg.src = webcamImageSrc;
  }, [playSound, showAlert]);

  const startTimerCapture = () => {
    if (countdown !== null) return;
    let current = 3;
    setCountdown(current);
    playSound("/sounds/beep.mp3", 0.5);

    countdownIntervalRef.current = setInterval(() => {
      current -= 1;
      if (current > 0) {
        setCountdown(current);
        playSound("/sounds/beep.mp3", 0.5);
      } else {
        if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
        setCountdown(null);
        capturePhoto();
      }
    }, 1000);
  };

  const handleReset = () => {
    setPhotoboothResult(null);
    setPhotoboothUrl(null);
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-black flex flex-col items-center justify-center p-4 md:p-10 font-sans select-none">
      {/* Background Video Telkom */}
      <video
        autoPlay
        loop
        muted
        playsInline
        src="/video-telkom.mp4"
        className="fixed inset-0 w-full h-full object-cover z-0 opacity-40"
      />
      <div className="fixed inset-0 bg-black/65 backdrop-blur-md z-0" />

      {/* Toast Notification */}
      <AnimatePresence>
        {alertData.show && (
          <motion.div
            initial={{ opacity: 0, y: -40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.9 }}
            className="fixed top-8 left-1/2 -translate-x-1/2 z-50 w-[90vw] max-w-lg"
          >
            <div
              className={`p-5 rounded-3xl backdrop-blur-2xl shadow-2xl flex items-center gap-4 border-2 ${
                alertData.type === "success"
                  ? "bg-green-950/80 border-green-500/50"
                  : "bg-red-950/80 border-red-500/50"
              }`}
            >
              {alertData.type === "success" ? (
                <CheckCircle className="w-8 h-8 text-green-400 shrink-0" />
              ) : (
                <XCircle className="w-8 h-8 text-red-400 shrink-0" />
              )}
              <div className="flex-1">
                <h3 className="text-lg font-bold text-white">{alertData.title}</h3>
                <p className="text-gray-300 text-sm">{alertData.message}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Photobooth Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.35 }}
        className="relative z-10 bg-white/10 backdrop-blur-2xl p-6 md:p-10 rounded-[36px] border border-white/20 shadow-2xl flex flex-col lg:flex-row gap-8 lg:gap-10 max-w-6xl w-full items-center"
      >
        {/* Area Kamera / Hasil Foto (Rasio 4:3 sesuai frame-telkom.png 640x480) */}
        <div className="w-full max-w-[640px] aspect-[4/3] relative overflow-hidden rounded-3xl bg-black border-4 border-red-500/50 shadow-[0_0_40px_rgba(220,38,38,0.2)]">
          {!photoboothResult ? (
            <>
              {cameraError ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 z-20 bg-black/90">
                  <XCircle className="w-14 h-14 text-red-400 mb-3" />
                  <p className="text-white font-bold text-lg mb-1">Kamera Tidak Dapat Diakses</p>
                  <p className="text-gray-400 text-sm mb-5">
                    Pastikan browser memiliki izin akses kamera dan tidak sedang digunakan aplikasi lain.
                  </p>
                  <button
                    onClick={retryCamera}
                    className="px-6 py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl flex items-center gap-2 transition-all"
                  >
                    <RefreshCw className="w-5 h-5" /> Coba Lagi
                  </button>
                </div>
              ) : (
                <Webcam
                  key={cameraKey}
                  audio={false}
                  muted
                  mirrored={facingMode === "user"}
                  playsInline
                  ref={webcamRef}
                  onUserMediaError={() => setCameraError(true)}
                  screenshotFormat="image/jpeg"
                  videoConstraints={{ width: 640, height: 480, facingMode }}
                  className="w-full h-full object-cover"
                />
              )}

              <NextImage
                src="/frame-telkom.png"
                alt="Bingkai Foto Kenangan Telkom"
                fill
                unoptimized
                className="object-cover pointer-events-none z-10"
              />

              {/* Overlay Hitung Mundur Timer */}
              <AnimatePresence>
                {countdown !== null && (
                  <motion.div
                    key={countdown}
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 1.4, opacity: 0 }}
                    transition={{ duration: 0.35 }}
                    className="absolute inset-0 z-20 flex items-center justify-center bg-black/30 pointer-events-none"
                  >
                    <span className="text-8xl md:text-9xl font-black text-white drop-shadow-[0_4px_25px_rgba(220,38,38,0.9)]">
                      {countdown}
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Efek Flash Kamera */}
              <AnimatePresence>
                {showFlash && (
                  <motion.div
                    initial={{ opacity: 1 }}
                    animate={{ opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="absolute inset-0 z-30 bg-white pointer-events-none"
                  />
                )}
              </AnimatePresence>
            </>
          ) : (
            <NextImage
              src={photoboothResult}
              alt="Hasil foto kenangan Telkom"
              fill
              unoptimized
              className="object-cover"
            />
          )}
        </div>

        {/* Panel Kontrol & QR Code */}
        <div className="w-full lg:w-[360px] flex flex-col justify-center text-center">
          <div className="mb-2 flex justify-center lg:justify-start">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-semibold text-gray-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Kembali ke Beranda Kiosk
            </Link>
          </div>

          <h1 className="text-3xl font-bold text-white mt-2 mb-3">Foto Kenangan Telkom</h1>
          <p className="text-gray-300 text-sm md:text-base mb-8">
            Abadikan momen kunjungan Anda di Telkom Witel Sulbagteng dan simpan langsung ke ponsel Anda.
          </p>

          {!photoboothResult ? (
            <div className="flex flex-col gap-4">
              <button
                onClick={capturePhoto}
                disabled={countdown !== null || cameraError}
                className="py-5 px-6 bg-red-600 text-white font-bold text-xl md:text-2xl rounded-2xl shadow-lg shadow-red-900/30 hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-3 cursor-pointer"
              >
                <Camera className="w-7 h-7" /> Ambil Foto
              </button>

              <button
                onClick={startTimerCapture}
                disabled={countdown !== null || cameraError}
                className="py-4 px-6 bg-white/10 text-white font-semibold text-lg rounded-2xl hover:bg-white/20 border border-white/15 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-3 cursor-pointer"
              >
                <Timer className="w-5 h-5 text-red-400" />
                {countdown !== null ? `Bersiap... (${countdown})` : "Timer 3 Detik"}
              </button>

              <div className="flex gap-3 mt-1">
                <button
                  onClick={toggleFacingMode}
                  disabled={countdown !== null}
                  className="flex-1 py-3 px-4 bg-black/30 text-gray-300 hover:text-white hover:bg-white/10 text-sm font-semibold rounded-xl border border-white/10 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" /> Ganti Kamera
                </button>
                <button
                  onClick={retryCamera}
                  disabled={countdown !== null}
                  className="py-3 px-4 bg-black/30 text-gray-300 hover:text-white hover:bg-white/10 text-sm font-semibold rounded-xl border border-white/10 transition-all cursor-pointer"
                  title="Muat ulang kamera"
                >
                  Reset Kamera
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-5">
              <div className="p-4 bg-white rounded-2xl shadow-lg w-[232px] h-[232px] flex items-center justify-center">
                {isUploadingPhoto ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="animate-spin w-10 h-10 border-4 border-red-500 border-t-transparent rounded-full" />
                    <span className="text-gray-500 font-semibold text-sm animate-pulse">
                      Menyiapkan kode QR...
                    </span>
                  </div>
                ) : photoboothUrl ? (
                  <QRCodeCanvas value={photoboothUrl} size={200} level="H" />
                ) : (
                  <span className="text-red-500 text-sm font-bold">Gagal memuat QR</span>
                )}
              </div>

              <div className="text-center">
                {isUploadingPhoto ? (
                  <p className="text-sm text-yellow-400 font-semibold">
                    Sedang mengunggah ke server Telkom...
                  </p>
                ) : photoboothUrl ? (
                  <p className="text-sm text-green-400 font-bold">
                    Pindai kode QR di atas untuk menyimpan foto ke ponsel Anda.
                  </p>
                ) : (
                  <p className="text-sm text-red-400">Terjadi kesalahan jaringan saat membuat QR.</p>
                )}
              </div>

              <div className="flex flex-col w-full gap-3 mt-1">
                <a
                  href={photoboothResult}
                  download="foto-kenangan-telkom.jpg"
                  className="w-full py-3.5 bg-green-600 hover:bg-green-500 text-white font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
                >
                  <Download className="w-5 h-5" /> Unduh Foto Langsung
                </a>

                <button
                  onClick={handleReset}
                  disabled={isUploadingPhoto}
                  className={`w-full py-3.5 text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    isUploadingPhoto
                      ? "bg-white/5 text-gray-500 cursor-not-allowed"
                      : "bg-white/10 hover:bg-white/20 border border-white/15"
                  }`}
                >
                  <RefreshCw className="w-4 h-4" /> Foto Ulang
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
