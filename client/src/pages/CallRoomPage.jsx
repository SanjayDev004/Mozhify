import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  Lightbulb,
  Mic,
  MicOff,
  PhoneOff,
  Shuffle,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Avatar from '../components/Avatar.jsx';
import DiffSentence from '../components/DiffSentence.jsx';
import ReportModal from '../components/ReportModal.jsx';
import VoiceOrbVisualizer from '../components/VoiceOrbVisualizer.jsx';
import AiSuggestionSkeleton from '../components/skeletons/AiSuggestionSkeleton.jsx';
import MatchmakingSkeleton from '../components/skeletons/MatchmakingSkeleton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { AI_AVATAR } from '../lib/avatar.js';
import { ICE_SERVERS } from '../lib/constants.js';
import { getRandomIcebreaker } from '../lib/icebreakers.js';
import { createCallSocket } from '../lib/socket.js';
import {
  cancelSpeechTts,
  isSpeechTtsSupported,
  speakAiUtterance,
} from '../lib/speechTts.js';
import PostCallReviewModal from './PostCallReviewModal.jsx';

const formatDuration = (seconds) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const AI_SPEAKING_BARS = [0.45, 0.9, 0.65, 0.95, 0.5];

export default function CallRoomPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { token, user } = useAuth();

  const requestedMode =
    searchParams.get('mode') === 'ai-demo' ? 'ai-demo' : 'random-peer';
  const requestedTopic = searchParams.get('topic') || 'General';

  const [phase, setPhase] = useState('matching'); // 'matching' | 'connected' | 'ended'
  const [sessionInfo, setSessionInfo] = useState(null);
  const [callError, setCallError] = useState('');
  const [emptyCallNotice, setEmptyCallNotice] = useState('');

  const [elapsedSec, setElapsedSec] = useState(0);
  const [muted, setMuted] = useState(false);
  const [aiVoiceMuted, setAiVoiceMuted] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [micAvailable, setMicAvailable] = useState(true);
  const [micReady, setMicReady] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [interimText, setInterimText] = useState('');
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [partnerReported, setPartnerReported] = useState(false);
  const [icebreakerPrompt, setIcebreakerPrompt] = useState('');
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [expandedTips, setExpandedTips] = useState({});

  const [feedItems, setFeedItems] = useState([]);
  const [endedSummary, setEndedSummary] = useState(null);

  const socketRef = useRef(null);
  const peerConnRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const recognitionRef = useRef(null);
  const restartTimerRef = useRef(null);
  const mutedRef = useRef(false);
  const aiVoiceMutedRef = useRef(false);
  const aiSpeakingRef = useRef(false);
  const phaseRef = useRef('matching');
  const sessionInfoRef = useRef(null);
  const callStartedAtRef = useRef(Date.now());
  const feedEndRef = useRef(null);
  const redirectTimerRef = useRef(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    aiVoiceMutedRef.current = aiVoiceMuted;
  }, [aiVoiceMuted]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    sessionInfoRef.current = sessionInfo;
  }, [sessionInfo]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [feedItems, interimText]);

  // Pre-warm speechSynthesis voices list in supporting browsers
  useEffect(() => {
    if (!isSpeechTtsSupported()) return undefined;
    const handleVoicesChanged = () => {
      window.speechSynthesis.getVoices();
    };
    handleVoicesChanged();
    window.speechSynthesis.addEventListener?.(
      'voiceschanged',
      handleVoicesChanged
    );
    return () => {
      window.speechSynthesis.removeEventListener?.(
        'voiceschanged',
        handleVoicesChanged
      );
    };
  }, []);

  // Call duration timer
  useEffect(() => {
    if (phase !== 'connected') return undefined;
    callStartedAtRef.current = Date.now();
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - callStartedAtRef.current) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [phase]);

  const clearRecognitionRestartTimer = () => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  };

  const pauseRecognition = () => {
    clearRecognitionRestartTimer();
    const recognition = recognitionRef.current;
    if (!recognition) return;
    try {
      recognition.stop();
      setInterimText('');
    } catch {
      // Ignore if already stopped
    }
  };

  const resumeRecognitionIfEligible = () => {
    clearRecognitionRestartTimer();
    const recognition = recognitionRef.current;
    if (
      !recognition ||
      phaseRef.current !== 'connected' ||
      mutedRef.current ||
      aiSpeakingRef.current
    ) {
      return;
    }
    try {
      recognition.start();
    } catch {
      // Ignore if recognition is already running
    }
  };

  const stopMediaAndWebRTC = () => {
    clearRecognitionRestartTimer();
    cancelSpeechTts();
    aiSpeakingRef.current = false;
    setAiSpeaking(false);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already inactive
      }
      recognitionRef.current = null;
    }
    if (peerConnRef.current) {
      peerConnRef.current.close();
      peerConnRef.current = null;
    }
    setRemoteStream(null);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setMicReady(false);
  };

  const ensureLocalMic = async () => {
    if (localStreamRef.current) {
      setMicReady(true);
      return localStreamRef.current;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicAvailable(false);
      setMicReady(false);
      return null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = stream;
      setLocalStream(stream);
      setMicAvailable(true);
      setMicReady(true);
      return stream;
    } catch {
      setMicAvailable(false);
      setMicReady(false);
      return null;
    }
  };

  const createPeerConnection = async (roomId) => {
    if (peerConnRef.current) return peerConnRef.current;

    const pc = new RTCPeerConnection(ICE_SERVERS);
    peerConnRef.current = pc;

    const stream = await ensureLocalMic();
    if (stream) {
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    }

    pc.ontrack = (event) => {
      if (event.streams?.[0]) {
        setRemoteStream(event.streams[0]);
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = event.streams[0];
        }
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit('webrtc:ice-candidate', {
          roomId,
          candidate: event.candidate,
        });
      }
    };

    return pc;
  };

  const flushPendingIceCandidates = async (pc) => {
    while (pendingCandidatesRef.current.length > 0) {
      const candidate = pendingCandidatesRef.current.shift();
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // Ignore stale ICE candidates
      }
    }
  };

  const speakPartnerReply = (replyText) => {
    if (aiVoiceMutedRef.current || !isSpeechTtsSupported()) {
      return;
    }

    speakAiUtterance(replyText, {
      onStart: () => {
        aiSpeakingRef.current = true;
        setAiSpeaking(true);
        pauseRecognition();
      },
      onEnd: () => {
        aiSpeakingRef.current = false;
        setAiSpeaking(false);
        resumeRecognitionIfEligible();
      },
    });
  };

  // Socket connection + Matchmaking + WebRTC + AI Coaching events
  useEffect(() => {
    if (!token) return undefined;

    const socket = createCallSocket(token);
    socketRef.current = socket;

    socket.on('connect', () => {
      setCallError('');
      if (requestedMode === 'ai-demo') {
        socket.emit('mode:demo', { topic: requestedTopic });
      } else {
        socket.emit('queue:join', { topic: requestedTopic });
      }
    });

    socket.on('connect_error', (err) => {
      setCallError(err?.message || 'Unable to connect to real-time call server.');
    });

    socket.on('queue:blocked', (payload) => {
      stopMediaAndWebRTC();
      navigate('/lobby', {
        replace: true,
        state: { queueBlocked: payload, topic: requestedTopic },
      });
    });

    socket.on('match:found', async (payload) => {
      setSessionInfo(payload);
      sessionInfoRef.current = payload;
      setIcebreakerPrompt(
        payload.mode === 'random-peer'
          ? getRandomIcebreaker(payload.topic || requestedTopic)
          : ''
      );

      if (payload.mode === 'random-peer') {
        try {
          const pc = await createPeerConnection(payload.roomId);
          if (payload.isInitiator) {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            socket.emit('webrtc:offer', { roomId: payload.roomId, offer });
          }
        } catch {
          setCallError('Unable to initialize audio connection.');
        }
      } else {
        await ensureLocalMic();
      }

      setTimeout(() => {
        setPhase('connected');
      }, 280);
    });

    socket.on('webrtc:offer', async ({ roomId, offer }) => {
      try {
        const pc = await createPeerConnection(roomId);
        await pc.setRemoteDescription(offer);
        await flushPendingIceCandidates(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { roomId, answer });
      } catch {
        setCallError('WebRTC answer negotiation failed.');
      }
    });

    socket.on('webrtc:answer', async ({ answer }) => {
      try {
        const pc = peerConnRef.current;
        if (pc) {
          await pc.setRemoteDescription(answer);
          await flushPendingIceCandidates(pc);
        }
      } catch {
        setCallError('WebRTC answer application failed.');
      }
    });

    socket.on('webrtc:ice-candidate', async ({ candidate }) => {
      const pc = peerConnRef.current;
      if (!pc || !pc.remoteDescription) {
        pendingCandidatesRef.current.push(candidate);
        return;
      }
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // Ignore ICE errors on closed peer connections
      }
    });

    socket.on('ai:analyzing', ({ turnIndex, originalText }) => {
      setFeedItems((prev) => {
        const exists = prev.some((item) => item.turnIndex === turnIndex);
        if (exists) {
          return prev.map((item) =>
            item.turnIndex === turnIndex ? { ...item, analyzing: true } : item
          );
        }
        return [
          ...prev,
          {
            id: `turn-${turnIndex}`,
            kind: 'user',
            turnIndex,
            text: originalText,
            analyzing: true,
            aiFeedback: null,
          },
        ];
      });
    });

    socket.on('ai:suggestion', (payload) => {
      const { turnIndex, originalText } = payload;
      const aiFeedback = payload.aiFeedback ?? {
        hasMistake: Boolean(payload.hasMistake),
        correctedText: payload.correctedText || '',
        naturalVersion: payload.naturalVersion || '',
        explanation: payload.explanation || '',
        category: payload.category || 'none',
      };

      setFeedItems((prev) => {
        const exists = prev.some((item) => item.turnIndex === turnIndex);
        if (exists) {
          return prev.map((item) =>
            item.turnIndex === turnIndex
              ? { ...item, analyzing: false, aiFeedback }
              : item
          );
        }
        return [
          ...prev,
          {
            id: `turn-${turnIndex}`,
            kind: 'user',
            turnIndex,
            text: originalText,
            analyzing: false,
            aiFeedback,
          },
        ];
      });
    });

    socket.on('utterance:peer', ({ turnIndex, originalText, timestampSec }) => {
      setFeedItems((prev) => [
        ...prev,
        {
          id: `peer-${turnIndex}`,
          kind: 'peer',
          turnIndex,
          text: originalText,
          timestampSec,
          analyzing: false,
          aiFeedback: null,
        },
      ]);
    });

    socket.on('ai:partner-reply', ({ turn }) => {
      if (!turn?.originalText) return;
      setFeedItems((prev) => [
        ...prev,
        {
          id: `ai-reply-${turn.turnIndex}`,
          kind: 'ai-reply',
          turnIndex: turn.turnIndex,
          text: turn.originalText,
          timestampSec: turn.timestampSec,
          analyzing: false,
          aiFeedback: null,
        },
      ]);
      speakPartnerReply(turn.originalText);
    });

    socket.on('call:ended', (summary) => {
      stopMediaAndWebRTC();
      const turns = Array.isArray(summary?.turns) ? summary.turns : [];
      if (turns.length === 0) {
        setEmptyCallNotice('Call ended — no conversation recorded');
        setPhase('ended');
        setEndedSummary(summary);
        redirectTimerRef.current = setTimeout(() => {
          navigate('/lobby', { replace: true });
        }, 1800);
        return;
      }

      setPhase('ended');
      setEndedSummary(summary);
    });

    socket.on('call:error', ({ message }) => {
      if (message) setCallError(message);
    });

    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
      stopMediaAndWebRTC();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, requestedMode, requestedTopic, navigate]);

  const sendUtterance = (rawText) => {
    const text = String(rawText || '').trim();
    const activeInfo = sessionInfoRef.current;
    if (!text || !activeInfo || !socketRef.current) return;

    const timestampSec = Math.max(
      0,
      Math.floor((Date.now() - callStartedAtRef.current) / 1000)
    );
    socketRef.current.emit('utterance:new', {
      roomId: activeInfo.roomId,
      text,
      timestampSec,
    });
  };

  // Browser Web Speech API (SpeechRecognition) started cleanly after getUserMedia resolves
  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechSupported(false);
      return undefined;
    }

    setSpeechSupported(true);

    if (phase !== 'connected' || !micAvailable || !micReady) {
      return undefined;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-IN';
    recognitionRef.current = recognition;

    recognition.onresult = (event) => {
      if (aiSpeakingRef.current) return;

      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result[0]?.transcript || '';
        if (result.isFinal) {
          setInterimText('');
          sendUtterance(transcript);
        } else {
          interim += transcript;
        }
      }
      if (interim) {
        setInterimText(interim.trim());
      }
    };

    recognition.onerror = (event) => {
      const errCode = event?.error;
      if (errCode === 'no-speech' || errCode === 'aborted') {
        return;
      }
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        console.warn('[SpeechRecognition] Permission denied:', errCode);
        setMicAvailable(false);
        return;
      }
      console.warn('[SpeechRecognition] Error:', errCode);
    };

    recognition.onend = () => {
      clearRecognitionRestartTimer();
      if (
        phaseRef.current === 'connected' &&
        !mutedRef.current &&
        !aiSpeakingRef.current &&
        recognitionRef.current === recognition
      ) {
        restartTimerRef.current = setTimeout(() => {
          restartTimerRef.current = null;
          if (
            phaseRef.current === 'connected' &&
            !mutedRef.current &&
            !aiSpeakingRef.current &&
            recognitionRef.current === recognition
          ) {
            try {
              recognition.start();
            } catch {
              // Ignore already-started errors on mobile browsers
            }
          }
        }, 250);
      }
    };

    if (!mutedRef.current && !aiSpeakingRef.current) {
      try {
        recognition.start();
      } catch {
        // Ignore startup errors
      }
    }

    return () => {
      clearRecognitionRestartTimer();
      try {
        recognition.onend = null;
        recognition.stop();
      } catch {
        // Ignore cleanup errors
      }
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
    };
  }, [phase, micAvailable, micReady]);

  const toggleMute = () => {
    const nextMuted = !muted;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);

    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }

    if (nextMuted) {
      pauseRecognition();
    } else {
      resumeRecognitionIfEligible();
    }
  };

  const toggleAiVoice = () => {
    const nextMuted = !aiVoiceMuted;
    setAiVoiceMuted(nextMuted);
    aiVoiceMutedRef.current = nextMuted;

    if (nextMuted) {
      cancelSpeechTts();
      if (aiSpeakingRef.current) {
        aiSpeakingRef.current = false;
        setAiSpeaking(false);
        resumeRecognitionIfEligible();
      }
    }
  };

  const handleCancelQueue = () => {
    socketRef.current?.emit('queue:leave');
    navigate('/lobby');
  };

  const handleEndCall = () => {
    if (socketRef.current && sessionInfo) {
      socketRef.current.emit('call:end', {
        roomId: sessionInfo.roomId,
      });
    } else {
      navigate('/lobby');
    }
  };

  return (
    <div
      className={`mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col px-4 sm:px-6 ${phase === 'matching'
          ? 'overflow-hidden pb-6'
          : 'overflow-y-auto py-4 lg:overflow-hidden lg:py-5'
        }`}
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {callError && (
        <div className="mb-3 shrink-0 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          {callError}
        </div>
      )}

      <AnimatePresence>
        {emptyCallNotice && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mb-3 flex shrink-0 items-center justify-between gap-3 rounded-full border border-[#E5E7EB] bg-white px-5 py-3 text-xs font-bold text-[#0F172A] shadow-pill dark:border-[#1E293B] dark:bg-[#131A26] dark:text-slate-100 sm:text-sm gpu-accelerated"
          >
            <span>{emptyCallNotice}</span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Returning to Lobby...
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {phase === 'matching' && (
          <div
            key="match-skeleton-wrapper"
            className="flex min-h-0 flex-1 items-center justify-center pb-6"
          >
            <MatchmakingSkeleton
              mode={requestedMode}
              onCancel={handleCancelQueue}
            />
          </div>
        )}

        {phase !== 'matching' && sessionInfo && (
          <motion.div
            key="call-workspace"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="flex flex-col gap-3 gpu-accelerated"
          >
            {sessionInfo.mode === 'random-peer' && icebreakerPrompt && (
              <div className="flex items-center justify-between gap-2 rounded-full border border-[#DDD6FE] bg-[#EEF2FF]/90 py-1.5 pl-3.5 pr-1.5 shadow-sm dark:border-[#6C63FF]/30 dark:bg-[#131A26]">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#6C63FF] ring-1 ring-[#DDD6FE] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC] dark:ring-[#6C63FF]/40">
                    Icebreaker
                  </span>
                  <p className="truncate text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                    {icebreakerPrompt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setIcebreakerPrompt((prev) =>
                      getRandomIcebreaker(
                        sessionInfo.topic || requestedTopic,
                        prev
                      )
                    )
                  }
                  title="Next icebreaker prompt"
                  aria-label="Shuffle icebreaker prompt"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[#6C63FF] ring-1 ring-[#DDD6FE] transition-colors hover:bg-[#6C63FF] hover:text-white dark:bg-[#0B0F17] dark:text-[#A5B4FC] dark:ring-[#6C63FF]/40 dark:hover:bg-[#6C63FF] dark:hover:text-white"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-12">
              {/* Left Pane: Audio / WebRTC Controls & Speech Input */}
              <section className="flex flex-col justify-between rounded-[28px] border border-[#E5E7EB] bg-white p-5 shadow-card transition-colors dark:border-[#1E293B] dark:bg-[#131A26] sm:p-6 lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#064E3B] dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]">
                      <span className="h-2 w-2 rounded-full bg-[#4ADD82]" />
                      {sessionInfo.mode === 'ai-demo' ? 'AI Demo' : 'Live Call'}
                    </span>
                    <span className="rounded-full border border-[#E5E7EB] bg-[#F8F9FF] px-3 py-1 font-mono text-xs font-bold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-100">
                      {formatDuration(elapsedSec)}
                    </span>
                  </div>

                  {/* Partner Tile */}
                  <div className="mt-4 flex items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F8F9FF] p-3.5 dark:border-[#1E293B] dark:bg-[#0B0F17]">
                    <Avatar
                      avatarId={
                        sessionInfo.mode === 'ai-demo'
                          ? AI_AVATAR.id
                          : sessionInfo.partnerProfile?.avatar
                      }
                      name={sessionInfo.partnerProfile?.name}
                      isAi={sessionInfo.mode === 'ai-demo'}
                      size="md"
                      className="ring-1 ring-[#E5E7EB] dark:ring-[#1E293B]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate text-sm font-bold text-[#0F172A] dark:text-slate-100 sm:text-base">
                          {sessionInfo.partnerProfile?.name || 'Co-Learner'}
                        </h2>
                        {sessionInfo.mode === 'ai-demo' && aiSpeaking && (
                          <div
                            aria-label="AI Partner speaking"
                            className="flex h-4 items-center gap-0.5"
                          >
                            {AI_SPEAKING_BARS.map((peak, idx) => (
                              <motion.span
                                key={idx}
                                animate={{ scaleY: [0.3, peak, 0.3] }}
                                transition={{
                                  duration: 0.55,
                                  repeat: Infinity,
                                  delay: idx * 0.09,
                                  ease: 'easeInOut',
                                }}
                                className="h-3.5 w-1 origin-center rounded-full bg-[#4ADD82] gpu-accelerated"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                      <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                        {aiSpeaking
                          ? 'Speaking...'
                          : sessionInfo.partnerProfile?.proficiencyLevel ||
                          'Intermediate'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {sessionInfo.mode === 'random-peer' &&
                        sessionInfo.partnerProfile?._id && (
                          <button
                            type="button"
                            onClick={() => setReportModalOpen(true)}
                            disabled={partnerReported}
                            title={
                              partnerReported ? 'Partner reported' : 'Report user'
                            }
                            aria-label="Report user"
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${partnerReported
                                ? 'border-rose-200 bg-rose-50 text-rose-400 dark:border-rose-500/30 dark:bg-rose-500/10'
                                : 'border-[#E5E7EB] bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-[#1E293B] dark:bg-[#131A26] dark:text-slate-400 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-400'
                              }`}
                          >
                            <Flag className="h-3.5 w-3.5" />
                          </button>
                        )}
                      {sessionInfo.mode === 'ai-demo' && (
                        <button
                          type="button"
                          onClick={toggleAiVoice}
                          title={aiVoiceMuted ? 'Unmute AI Voice' : 'Mute AI Voice'}
                          aria-label={
                            aiVoiceMuted ? 'Unmute AI Voice' : 'Mute AI Voice'
                          }
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${aiVoiceMuted
                              ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
                              : 'border-[#4ADD82]/50 bg-[#DCFCE7] text-[#064E3B] hover:bg-[#4ADD82]/30 dark:border-[#4ADD82]/30 dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]'
                            }`}
                        >
                          {aiVoiceMuted ? (
                            <>
                              <VolumeX className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Muted</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Voice</span>
                            </>
                          )}
                        </button>
                      )}
                      <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-bold text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]">
                        {sessionInfo.topic}
                      </span>
                    </div>
                  </div>

                  {/* Fluid Siri-Style Voice Orb Visualizer */}
                  <div className="mt-4 rounded-2xl border border-[#E5E7EB] bg-[#F8F9FF] p-4 dark:border-[#1E293B] dark:bg-[#0B0F17]">
                    <div className="mb-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                        <Volume2 className="h-3.5 w-3.5 text-[#6C63FF] dark:text-[#A5B4FC]" />
                        {muted
                          ? 'Mic Muted'
                          : aiSpeaking
                            ? 'AI Speaking'
                            : 'Voice'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-[#E5E7EB] dark:bg-[#131A26] dark:text-slate-300 dark:ring-[#1E293B]">
                        {speechSupported && micAvailable && !muted && !aiSpeaking && (
                          <motion.span
                            animate={{ opacity: [0.4, 1, 0.4] }}
                            transition={{ duration: 1.2, repeat: Infinity }}
                            className="h-1.5 w-1.5 rounded-full bg-[#4ADD82]"
                          />
                        )}
                        {muted
                          ? 'Mic Muted'
                          : aiSpeaking
                            ? 'AI Speaking'
                            : speechSupported && micAvailable
                              ? 'Listening'
                              : 'Voice Unavailable'}
                      </span>
                    </div>
                    <div className="flex items-center justify-center py-1">
                      <VoiceOrbVisualizer
                        localStream={localStream}
                        remoteStream={remoteStream}
                        muted={muted}
                        aiSpeaking={aiSpeaking}
                        isActive={phase === 'connected'}
                        size={156}
                      />
                    </div>
                  </div>

                  {(!speechSupported || !micAvailable) && (
                    <p className="mt-2.5 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {!speechSupported
                        ? 'Live speech recognition is unsupported in this browser.'
                        : 'Allow microphone access for live speech coaching.'}
                    </p>
                  )}
                </div>

                {/* Voice-Only Call Controls */}
                <div className="mt-6">
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={toggleMute}
                      className={`flex items-center justify-center gap-2 rounded-full border px-4 py-3.5 text-xs font-bold transition-colors sm:text-sm ${muted
                          ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
                          : 'border-[#E5E7EB] bg-white text-[#0F172A] hover:bg-[#EEF2FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-100 dark:hover:bg-[#6C63FF]/20'
                        }`}
                    >
                      {muted ? (
                        <>
                          <MicOff className="h-4 w-4" />
                          Unmute
                        </>
                      ) : (
                        <>
                          <Mic className="h-4 w-4 text-[#064E3B] dark:text-[#4ADD82]" />
                          Mute
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleEndCall}
                      className="flex items-center justify-center gap-2 rounded-full bg-rose-500 px-4 py-3.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-rose-600 sm:text-sm"
                    >
                      <PhoneOff className="h-4 w-4" />
                      End Call
                    </button>
                  </div>
                </div>
              </section>

              {/* Right Pane: Instagram-Style Chat & Live AI Corrections */}
              <section className="flex h-[540px] flex-col rounded-[28px] border border-[#E5E7EB] bg-white shadow-card transition-colors dark:border-[#1E293B] dark:bg-[#131A26] lg:col-span-7 lg:h-[600px]">
                <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5 dark:border-[#1E293B]">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EEF2FF] text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]">
                      <Sparkles className="h-3.5 w-3.5" />
                    </span>
                    <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                      Conversation &amp; AI Coach
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] py-1 pl-1.5 pr-3 text-[11px] font-bold text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]">
                    <Avatar avatarId={user?.avatar} name={user?.name} size="xs" />
                    <span>{user?.name}</span>
                  </span>
                </div>

                <div className="flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-5">
                  {feedItems.length === 0 && !interimText && (
                    <div className="flex h-full flex-col items-center justify-center text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#DCFCE7] text-[#064E3B] dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]">
                        <Mic className="h-5 w-5" />
                      </div>
                      <p className="mt-3 text-sm font-bold text-[#0F172A] dark:text-slate-100">
                        Start speaking
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Live voice bubbles &amp; AI tips appear here
                      </p>
                    </div>
                  )}

                  {feedItems.map((item) => {
                    if (item.kind === 'ai-reply' || item.kind === 'peer') {
                      const isAi = item.kind === 'ai-reply';
                      return (
                        <motion.div
                          key={item.id}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.2 }}
                          className="flex items-end justify-start gap-2 gpu-accelerated"
                        >
                          <Avatar
                            avatarId={
                              isAi
                                ? AI_AVATAR.id
                                : sessionInfo.partnerProfile?.avatar
                            }
                            name={
                              isAi
                                ? AI_AVATAR.label
                                : sessionInfo.partnerProfile?.name
                            }
                            isAi={isAi}
                            size="xs"
                            className="mb-0.5 ring-1 ring-[#E5E7EB] dark:ring-[#1E293B]"
                          />
                          <div className="max-w-[80%] rounded-2xl rounded-bl-sm border border-[#E5E7EB] bg-[#F8F9FF] px-4 py-2.5 shadow-sm dark:border-[#1E293B] dark:bg-[#0B0F17]">
                            <p className="text-sm leading-relaxed text-[#0F172A] dark:text-slate-100">
                              {item.text}
                            </p>
                          </div>
                        </motion.div>
                      );
                    }

                    return (
                      <div key={item.id} className="space-y-2">
                        {/* User Spoken Bubble (Right-aligned Instagram DM style) */}
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="flex justify-end gpu-accelerated"
                        >
                          <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-[#4ADD82] px-4 py-2.5 text-sm font-medium text-[#064E3B] shadow-sm">
                            {item.text}
                          </div>
                        </motion.div>

                        {/* Inline analyzing skeleton aligned LEFT under user bubble */}
                        {item.analyzing && (
                          <div className="flex items-end justify-start gap-2">
                            <Avatar
                              avatarId={AI_AVATAR.id}
                              name={AI_AVATAR.label}
                              isAi
                              size="xs"
                              className="mb-1 ring-1 ring-[#E5E7EB] dark:ring-[#1E293B]"
                            />
                            <div className="max-w-[84%] flex-1">
                              <AiSuggestionSkeleton originalText={item.text} />
                            </div>
                          </div>
                        )}

                        {/* Minimal AI Correction Card aligned LEFT with AI_AVATAR right beneath user bubble */}
                        {!item.analyzing && item.aiFeedback?.hasMistake && (
                          <motion.div
                            initial={{ opacity: 0, x: -12 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.22, ease: 'easeOut' }}
                            className="flex items-end justify-start gap-2 gpu-accelerated"
                          >
                            <Avatar
                              avatarId={AI_AVATAR.id}
                              name={AI_AVATAR.label}
                              isAi
                              size="xs"
                              className="mb-1 ring-1 ring-[#E5E7EB] dark:ring-[#1E293B]"
                            />
                            <div className="max-w-[84%] rounded-2xl rounded-bl-sm border border-[#DDD6FE] bg-[#F8F9FF] px-3.5 py-2.5 shadow-sm dark:border-[#6C63FF]/30 dark:bg-[#0B0F17]">
                              <div className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 dark:border-[#1E293B] dark:bg-[#131A26]">
                                <DiffSentence
                                  originalText={item.text}
                                  correctedText={item.aiFeedback.correctedText}
                                  mode="inline"
                                />
                              </div>

                              {(item.aiFeedback.naturalVersion ||
                                item.aiFeedback.explanation) && (
                                <div className="mt-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedTips((prev) => ({
                                        ...prev,
                                        [item.id]: !prev[item.id],
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 rounded-full border border-[#DDD6FE] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#6C63FF] transition-colors hover:bg-[#EEF2FF] dark:border-[#6C63FF]/40 dark:bg-[#131A26] dark:text-[#A5B4FC] dark:hover:bg-[#6C63FF]/20"
                                  >
                                    {expandedTips[item.id] ? (
                                      <>
                                        <span>Hide</span>
                                        <ChevronUp className="h-3 w-3" />
                                      </>
                                    ) : (
                                      <>
                                        <span>Natural way</span>
                                        <ChevronDown className="h-3 w-3" />
                                      </>
                                    )}
                                  </button>

                                  <AnimatePresence initial={false}>
                                    {expandedTips[item.id] && (
                                      <motion.div
                                        initial={{ opacity: 0, y: -4 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -4 }}
                                        transition={{ duration: 0.16, ease: 'easeOut' }}
                                        className="mt-2 space-y-1 gpu-accelerated"
                                      >
                                        {item.aiFeedback.naturalVersion && (
                                          <p className="rounded-lg bg-[#EEF2FF] px-2.5 py-1.5 text-xs text-[#0F172A] dark:bg-[#6C63FF]/15 dark:text-slate-100">
                                            <span className="font-bold text-[#6C63FF] dark:text-[#A5B4FC]">
                                              Natural:{' '}
                                            </span>
                                            {item.aiFeedback.naturalVersion}
                                          </p>
                                        )}
                                        {item.aiFeedback.explanation && (
                                          <p className="px-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                            {item.aiFeedback.explanation}
                                          </p>
                                        )}
                                      </motion.div>
                                    )}
                                  </AnimatePresence>
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}

                        {!item.analyzing &&
                          item.aiFeedback &&
                          !item.aiFeedback.hasMistake && (
                            <motion.div
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              className="flex justify-end gpu-accelerated"
                            >
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#064E3B] dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]">
                                <CheckCircle2 className="h-3 w-3" />
                                Natural
                              </span>
                            </motion.div>
                          )}
                      </div>
                    );
                  })}

                  {interimText && (
                    <div className="flex justify-end">
                      <div className="max-w-[80%] rounded-2xl rounded-br-sm border border-dashed border-[#4ADD82] bg-[#DCFCE7]/60 px-4 py-2 text-xs italic text-[#064E3B] dark:bg-[#4ADD82]/15 dark:text-[#4ADD82]">
                        {interimText}...
                      </div>
                    </div>
                  )}

                  <div ref={feedEndRef} />
                </div>
              </section>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Post-Call Review & Save Modal (only when turns exist) */}
      {phase === 'ended' &&
        sessionInfo &&
        Array.isArray(endedSummary?.turns) &&
        endedSummary.turns.length > 0 && (
          <PostCallReviewModal
            summary={endedSummary}
            partnerProfile={sessionInfo.partnerProfile}
            currentUserId={user?._id}
          />
        )}

      {/* In-Call Report Modal */}
      <ReportModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        reportedUserId={sessionInfo?.partnerProfile?._id}
        partnerName={sessionInfo?.partnerProfile?.name}
        roomId={sessionInfo?.roomId}
        onReported={() => setPartnerReported(true)}
      />
    </div>
  );
}
