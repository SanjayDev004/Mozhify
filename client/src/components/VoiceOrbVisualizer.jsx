import { useEffect, useRef } from 'react';

const LOBES = [
  {
    color: [74, 221, 130], // Mint Green #4ADD82
    alpha: 0.58,
    edgeAlpha: 0.55,
    speed: 0.9,
    freq1: 2,
    freq2: 3,
    orbit: 0.14,
    phaseOffset: 0,
  },
  {
    color: [108, 99, 255], // Lavender-Periwinkle #6C63FF
    alpha: 0.56,
    edgeAlpha: 0.5,
    speed: -0.78,
    freq1: 3,
    freq2: 2,
    orbit: 0.16,
    phaseOffset: 1.4,
  },
  {
    color: [103, 232, 249], // Cyan/Ice highlight #67E8F9
    alpha: 0.44,
    edgeAlpha: 0.62,
    speed: 1.22,
    freq1: 2,
    freq2: 4,
    orbit: 0.11,
    phaseOffset: 2.7,
  },
  {
    color: [74, 221, 130], // Secondary Mint ribbon
    alpha: 0.38,
    edgeAlpha: 0.4,
    speed: -1.1,
    freq1: 4,
    freq2: 2,
    orbit: 0.13,
    phaseOffset: 4.1,
  },
  {
    color: [251, 113, 133], // Subtle Coral/Rose accent #FB7185
    alpha: 0.2,
    edgeAlpha: 0.24,
    speed: 0.62,
    freq1: 3,
    freq2: 4,
    orbit: 0.17,
    phaseOffset: 5.2,
  },
];

const POINTS = 56;

const measureAnalyserLevel = (analyser, dataArray) => {
  if (!analyser || !dataArray) return 0;
  analyser.getByteFrequencyData(dataArray);
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < dataArray.length; i += 1) {
    const val = dataArray[i];
    sum += val;
    if (val > peak) peak = val;
  }
  const avg = sum / Math.max(1, dataArray.length);
  return Math.min(1, (avg * 0.65 + peak * 0.35) / 145);
};

/**
 * Fluid Siri-style morphing orb driven by live Web Audio FFT volume, AI speech state,
 * or an idle breathing fallback.
 */
export default function VoiceOrbVisualizer({
  localStream = null,
  remoteStream = null,
  muted = false,
  aiSpeaking = false,
  isActive = true,
  size = 168,
}) {
  const canvasRef = useRef(null);
  const audioRef = useRef(null);
  const mutedRef = useRef(muted);
  const aiSpeakingRef = useRef(aiSpeaking);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    aiSpeakingRef.current = aiSpeaking;
  }, [aiSpeaking]);

  // Attach Web Audio AnalyserNodes to active local/remote streams without routing to speakers
  useEffect(() => {
    const hasLocal = Boolean(localStream?.getAudioTracks?.().length);
    const hasRemote = Boolean(remoteStream?.getAudioTracks?.().length);

    if (!hasLocal && !hasRemote) {
      audioRef.current = null;
      return undefined;
    }

    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return undefined;
    }

    let audioCtx;
    try {
      audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      let localAnalyser = null;
      let dataLocal = null;
      if (hasLocal) {
        const localSource = audioCtx.createMediaStreamSource(localStream);
        localAnalyser = audioCtx.createAnalyser();
        localAnalyser.fftSize = 64;
        localAnalyser.smoothingTimeConstant = 0.8;
        localSource.connect(localAnalyser);
        dataLocal = new Uint8Array(localAnalyser.frequencyBinCount);
      }

      let remoteAnalyser = null;
      let dataRemote = null;
      if (hasRemote) {
        const remoteSource = audioCtx.createMediaStreamSource(remoteStream);
        remoteAnalyser = audioCtx.createAnalyser();
        remoteAnalyser.fftSize = 64;
        remoteAnalyser.smoothingTimeConstant = 0.8;
        remoteSource.connect(remoteAnalyser);
        dataRemote = new Uint8Array(remoteAnalyser.frequencyBinCount);
      }

      audioRef.current = {
        audioCtx,
        localAnalyser,
        remoteAnalyser,
        dataLocal,
        dataRemote,
      };
    } catch {
      audioRef.current = null;
    }

    return () => {
      audioRef.current = null;
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    };
  }, [localStream, remoteStream]);

  // Resume suspended AudioContext on call start, Unmute tap, or first mobile user gesture
  useEffect(() => {
    const resumeIfSuspended = () => {
      const ctx = audioRef.current?.audioCtx;
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    };

    if (isActive && !muted) {
      resumeIfSuspended();
    }

    const handleGesture = () => {
      if (!mutedRef.current) {
        resumeIfSuspended();
      }
    };

    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('touchstart', handleGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('touchstart', handleGesture);
    };
  }, [isActive, muted, localStream, remoteStream]);

  // Fluid canvas render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const prefersReducedMotion = Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );

    let rafId = null;
    let smoothedAmp = 0.12;
    const startTime = performance.now();

    const drawFrame = (t) => {
      let targetAmp = 0.08;

      if (!isActive) {
        targetAmp = 0.06;
      } else if (aiSpeakingRef.current) {
        targetAmp = Math.min(
          0.9,
          0.42 +
            0.26 * Math.abs(Math.sin(t * 5.1)) +
            0.14 * Math.sin(t * 11.3 + 0.8)
        );
      } else {
        const audio = audioRef.current;
        const micLevel =
          audio?.localAnalyser && !mutedRef.current
            ? measureAnalyserLevel(audio.localAnalyser, audio.dataLocal)
            : 0;
        const peerLevel = audio?.remoteAnalyser
          ? measureAnalyserLevel(audio.remoteAnalyser, audio.dataRemote)
          : 0;
        const rawLevel = Math.max(micLevel, peerLevel);

        if (rawLevel > 0.04) {
          targetAmp = Math.min(1, 0.22 + rawLevel * 0.92);
        } else {
          targetAmp = 0.09 + 0.05 * (0.5 + 0.5 * Math.sin(t * 1.8));
        }
      }

      smoothedAmp += (targetAmp - smoothedAmp) * 0.16;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const radius = size / 2 - 2;

      // Dark container background + circular clip
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#07090F';
      ctx.fill();
      ctx.clip();

      // Subtle deep backdrop halo
      const bgGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
      bgGrad.addColorStop(0, 'rgba(108, 99, 255, 0.18)');
      bgGrad.addColorStop(0.65, 'rgba(74, 221, 130, 0.08)');
      bgGrad.addColorStop(1, 'rgba(7, 9, 15, 0.95)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, size, size);

      // Additive/screen-blended morphing lobes
      ctx.globalCompositeOperation = 'screen';

      const baseR = radius * (0.5 + smoothedAmp * 0.28);
      const wobbleStrength = 0.12 + smoothedAmp * 0.2;

      for (const lobe of LOBES) {
        const phase = t * lobe.speed + lobe.phaseOffset;
        const ox = cx + Math.cos(phase * 0.9) * radius * lobe.orbit * (0.55 + smoothedAmp);
        const oy = cy + Math.sin(phase * 1.1) * radius * lobe.orbit * (0.55 + smoothedAmp);

        ctx.beginPath();
        for (let i = 0; i <= POINTS; i += 1) {
          const theta = (i / POINTS) * Math.PI * 2;
          const harmonic1 = Math.sin(lobe.freq1 * theta + phase);
          const harmonic2 = Math.cos(lobe.freq2 * theta - phase * 1.3);
          const r =
            baseR *
            (1 + wobbleStrength * harmonic1 + wobbleStrength * 0.65 * harmonic2);

          const px = ox + Math.cos(theta) * r;
          const py = oy + Math.sin(theta) * r * 0.92;
          if (i === 0) {
            ctx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.closePath();

        const [cr, cg, cb] = lobe.color;
        const fillAlpha = Math.min(0.85, lobe.alpha * (0.68 + smoothedAmp * 0.55));
        const grad = ctx.createRadialGradient(ox, oy, 2, ox, oy, baseR * 1.32);
        grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${fillAlpha})`);
        grad.addColorStop(0.65, `rgba(${cr}, ${cg}, ${cb}, ${fillAlpha * 0.42})`);
        grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);

        ctx.fillStyle = grad;
        ctx.fill();

        ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${lobe.edgeAlpha * (0.45 + smoothedAmp * 0.55)})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      // Bright central core glow
      const coreRadius = radius * (0.28 + smoothedAmp * 0.24);
      const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreRadius);
      coreGrad.addColorStop(
        0,
        `rgba(255, 255, 255, ${0.42 + smoothedAmp * 0.45})`
      );
      coreGrad.addColorStop(
        0.4,
        `rgba(103, 232, 249, ${0.28 + smoothedAmp * 0.35})`
      );
      coreGrad.addColorStop(0.75, 'rgba(74, 221, 130, 0.14)');
      coreGrad.addColorStop(1, 'rgba(7, 9, 15, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    if (prefersReducedMotion) {
      drawFrame(0);
      return undefined;
    }

    const renderLoop = (now) => {
      const elapsedSec = (now - startTime) / 1000;
      drawFrame(elapsedSec);
      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);

    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [isActive, size]);

  const rimClass = aiSpeaking
    ? 'ring-2 ring-[#6C63FF]/50 shadow-[0_0_28px_rgba(108,99,255,0.28)]'
    : muted
      ? 'ring-1 ring-white/15'
      : 'ring-2 ring-[#4ADD82]/35 shadow-[0_0_28px_rgba(74,221,130,0.22)]';

  return (
    <div
      className={`relative mx-auto flex items-center justify-center rounded-full bg-[#07090F] transition-shadow duration-300 ${rimClass}`}
      style={{ width: size, height: size }}
      aria-label={
        aiSpeaking
          ? 'AI speaking orb visualizer'
          : muted
            ? 'Muted idle orb visualizer'
            : 'Live voice orb visualizer'
      }
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="block rounded-full"
      />
    </div>
  );
}
