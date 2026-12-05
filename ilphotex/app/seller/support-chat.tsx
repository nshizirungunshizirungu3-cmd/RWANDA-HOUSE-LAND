"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Peer, { type MediaConnection } from "peerjs";

type Participant = "seller" | "agent" | "customer" | "admin";
type ChatAttachment = {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
};
type ChatMessage = {
  id: string;
  authorType: string;
  body: string;
  createdAt: string;
  agent: { name: string } | null;
  admin: { name: string } | null;
  marketplaceUser: { name: string } | null;
  attachments: ChatAttachment[];
};
type CallInfo = {
  id: string;
  callerKey: string;
  calleeKey: string;
  status: "RINGING" | "ACTIVE";
  mediaMode: "AUDIO" | "VIDEO";
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readableTime(value: string) {
  return new Intl.DateTimeFormat("en-RW", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Kigali",
  }).format(new Date(value));
}

function attachmentUrl(
  participant: Participant,
  attachmentId: string,
  threadId: string,
  inline = false,
  transport: "support" | "whatsapp" | "guest" = "support",
) {
  if (transport === "whatsapp") {
    return `/api/whatsapp/attachments/${encodeURIComponent(attachmentId)}${inline ? "?inline=1" : ""}`;
  }
  if (transport === "guest") {
    return `/api/listing-chat/${encodeURIComponent(threadId)}/attachments/${encodeURIComponent(attachmentId)}${inline ? "?inline=1" : ""}`;
  }
  const route = participant === "seller"
    ? `/api/seller/support/attachments/${encodeURIComponent(attachmentId)}`
    : participant === "agent"
      ? `/api/agent/support/attachments/${encodeURIComponent(attachmentId)}`
      : `/api/customer/support/attachments/${encodeURIComponent(attachmentId)}`;
  return `${route}${inline ? "?inline=1" : ""}`;
}

export function StartAgentConversationForm({ agentName }: { agentName: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/seller/agent/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const result: { error?: string; publicId?: string } = await response.json();
      if (!response.ok || !result.publicId) {
        throw new Error(result.error ?? "Unable to start a conversation.");
      }
      router.push(`/seller/records/support/${encodeURIComponent(result.publicId)}?from=agent`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to start a conversation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" onSubmit={(event) => void submit(event)}>
      <h3 className="text-base font-bold text-slate-900">Start a conversation with {agentName}</h3>
      <label className="mt-3 block text-xs font-semibold text-slate-600" htmlFor="agent-first-message">Your first message</label>
      <textarea
        className="mt-1 min-h-24 w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-[#1768ac] focus:ring-2 focus:ring-blue-100"
        id="agent-first-message"
        maxLength={4000}
        onChange={(event) => setMessage(event.currentTarget.value)}
        required
        value={message}
      />
      {error ? <p aria-live="polite" className="mt-2 text-sm text-red-700" role="alert">{error}</p> : null}
      <div className="mt-3 flex justify-end">
        <button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-50" disabled={busy || !message.trim()} type="submit">
          {busy ? "Starting…" : "Start Agent chat"}
        </button>
      </div>
    </form>
  );
}

export default function SellerAgentChat({
  threadId,
  participant,
  participantId,
  peerName,
  resolved = false,
  agentConnected = true,
  transport = "support",
  allowCalls = true,
  allowAttachments = true,
  conversationContext,
  introMessage,
  onGuestAccessLost,
}: {
  threadId: string;
  participant: Participant;
  participantId: string;
  peerName: string;
  resolved?: boolean;
  agentConnected?: boolean;
  transport?: "support" | "whatsapp" | "guest";
  allowCalls?: boolean;
  allowAttachments?: boolean;
  conversationContext?: string;
  introMessage?: string;
  onGuestAccessLost?: () => void;
}) {
  const baseRoute = transport === "whatsapp"
    ? `/api/whatsapp/conversations/${encodeURIComponent(threadId)}`
    : transport === "guest"
      ? `/api/listing-chat/${encodeURIComponent(threadId)}`
    : participant === "seller"
      ? `/api/seller/support/${encodeURIComponent(threadId)}`
      : participant === "agent"
        ? `/api/agent/messages/${encodeURIComponent(threadId)}`
        : `/api/customer/support/${encodeURIComponent(threadId)}`;
  const messagesRoute = `${baseRoute}/messages`;
  const presenceRoute = `${baseRoute}/presence`;
  const callsRoute = `${baseRoute}/calls`;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [threadAttachments, setThreadAttachments] = useState<ChatAttachment[]>([]);
  const [threadStatus, setThreadStatus] = useState(resolved ? "RESOLVED" : "OPEN");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [sendError, setSendError] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [peerOnline, setPeerOnline] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [peerPeerId, setPeerPeerId] = useState<string | null>(null);
  const [peerId, setPeerId] = useState<string | null>(null);
  const [call, setCall] = useState<CallInfo | null>(null);
  const [callStatus, setCallStatus] = useState<"idle" | "connecting" | "connected">("idle");
  const [callError, setCallError] = useState("");
  const [muted, setMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [selectedCallMode, setSelectedCallMode] = useState<"AUDIO" | "VIDEO">("AUDIO");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [hasIncomingOffer, setHasIncomingOffer] = useState(false);
  const endOfMessagesRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const typingRef = useRef(false);
  const typingTimerRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const voiceMeterFrameRef = useRef<number | null>(null);
  const voiceAudioContextRef = useRef<AudioContext | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const mediaConnectionRef = useRef<MediaConnection | null>(null);
  const pendingMediaCallRef = useRef<MediaConnection | null>(null);
  const peerReconnectTimerRef = useRef<number | null>(null);
  const activeCallIdRef = useRef<string | null>(null);
  const ownParticipantKey = `${participant}:${participantId}`;
  const isResolved = resolved || threadStatus === "RESOLVED";

  function stopVoiceMeter() {
    if (voiceMeterFrameRef.current !== null) {
      window.cancelAnimationFrame(voiceMeterFrameRef.current);
      voiceMeterFrameRef.current = null;
    }
    if (voiceAudioContextRef.current) {
      void voiceAudioContextRef.current.close().catch(() => undefined);
      voiceAudioContextRef.current = null;
    }
    setVoiceLevel(0);
  }

  function setTypingState(value: boolean) {
    typingRef.current = value;
    void fetch(presenceRoute, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isTyping: value }),
      keepalive: true,
    }).catch(() => undefined);
  }

  useEffect(() => {
    let active = true;
    async function loadMessages() {
      try {
        const response = await fetch(messagesRoute, { cache: "no-store" });
        const result: { error?: string; status?: string; messages?: ChatMessage[]; threadAttachments?: ChatAttachment[] } = await response.json();
        if (!response.ok) {
          if (transport === "guest" && response.status === 404) onGuestAccessLost?.();
          throw new Error(result.error ?? "Unable to load messages.");
        }
        if (!active) return;
        setMessages(result.messages ?? []);
        setThreadAttachments(result.threadAttachments ?? []);
        setThreadStatus(result.status ?? "OPEN");
        setLoadError("");
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : "Unable to load messages.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadMessages();
    const timer = window.setInterval(() => void loadMessages(), 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [messagesRoute, onGuestAccessLost, transport]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  useEffect(() => {
    if (!agentConnected) return;
    let active = true;
    async function refreshPresence() {
      try {
        const response = await fetch(presenceRoute, { cache: "no-store" });
        if (!response.ok) return;
        const result: { online?: boolean; typing?: boolean; peerId?: string | null } = await response.json();
        if (active) {
          setPeerOnline(result.online === true);
          setPeerTyping(result.typing === true);
          setPeerPeerId(result.online === true && typeof result.peerId === "string" ? result.peerId : null);
        }
      } catch {
        if (active) {
          setPeerOnline(false);
          setPeerTyping(false);
        }
      }
    }
    const heartbeat = () => {
      void fetch(presenceRoute, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isTyping: typingRef.current, peerId }),
        keepalive: true,
      }).catch(() => undefined);
    };
    heartbeat();
    void refreshPresence();
    const timer = window.setInterval(() => {
      heartbeat();
      void refreshPresence();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
      if (recordingTimerRef.current !== null) window.clearInterval(recordingTimerRef.current);
      void fetch(presenceRoute, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isTyping: false, peerId: null }),
        keepalive: true,
      }).catch(() => undefined);
    };
  }, [agentConnected, peerId, presenceRoute]);

  useEffect(() => () => {
    const activeCallId = activeCallIdRef.current;
    activeCallIdRef.current = null;
    mediaConnectionRef.current?.close();
    pendingMediaCallRef.current?.close();
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (voiceMeterFrameRef.current !== null) {
      window.cancelAnimationFrame(voiceMeterFrameRef.current);
    }
    if (voiceAudioContextRef.current?.state !== "closed") {
      void voiceAudioContextRef.current?.close().catch(() => undefined);
    }
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    if (activeCallId) {
      void fetch(callsRoute, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "end", callId: activeCallId }),
        keepalive: true,
      }).catch(() => undefined);
    }
    peerRef.current?.destroy();
  }, [callsRoute]);

  function sendCallAction(body: Record<string, unknown>) {
    return fetch(callsRoute, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(async (response) => {
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(isRecord(result) && typeof result.error === "string" ? result.error : "Voice call request failed.");
      }
      return isRecord(result) ? result : {};
    });
  }

  function closeLocalCall() {
    activeCallIdRef.current = null;
    mediaConnectionRef.current?.close();
    mediaConnectionRef.current = null;
    pendingMediaCallRef.current?.close();
    pendingMediaCallRef.current = null;
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (audioRef.current) audioRef.current.srcObject = null;
    setCall(null);
    setCallStatus("idle");
    setHasIncomingOffer(false);
    setMuted(false);
    setCameraEnabled(true);
  }

  function getCallMedia(mediaMode: CallInfo["mediaMode"]) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Microphone and camera access require a secure browser connection.");
    }
    return navigator.mediaDevices.getUserMedia({
      audio: true,
      video: mediaMode === "VIDEO" ? { facingMode: "user" } : false,
    });
  }

  function attachMediaConnection(connection: MediaConnection, callId: string, mediaMode: CallInfo["mediaMode"]) {
    mediaConnectionRef.current = connection;
    connection.on("stream", (stream) => {
      setRemoteStream(stream);
      if (mediaMode === "AUDIO" && audioRef.current) {
        audioRef.current.srcObject = stream;
        void audioRef.current.play().catch(() => setCallError("Use the audio player to enable sound."));
      }
      setCallStatus("connected");
      setCallError("");
    });
    connection.on("close", () => {
      if (activeCallIdRef.current === callId) {
        void endCallAfterPeerFailure(callId);
      }
    });
    connection.on("error", (error) => {
      void endCallAfterPeerFailure(
        callId,
        `Call connection failed (${error.message || "network error"}). Restricted networks may require TURN.`,
      );
    });
  }

  async function endCallAfterPeerFailure(callId: string, message?: string) {
    if (activeCallIdRef.current !== callId) return;
    activeCallIdRef.current = null;
    if (message) setCallError(message);
    try {
      await sendCallAction({ action: "end", callId });
    } catch (error) {
      setCallError(message
        ? `${message} ${error instanceof Error ? error.message : "The call could not be ended on the server."}`
        : error instanceof Error ? error.message : "The call could not be ended on the server.");
    } finally {
      closeLocalCall();
    }
  }

  async function startCall(mediaMode: CallInfo["mediaMode"] = selectedCallMode) {
    setCallError("");
    const peer = peerRef.current;
    const targetPeerId = peerPeerId;
    if (!peer?.open || !targetPeerId) {
      setCallError("The other participant is offline or not ready for calls.");
      return;
    }
    setCallStatus("connecting");
    try {
      const stream = await getCallMedia(mediaMode);
      localStreamRef.current = stream;
      setLocalStream(stream);
      const presenceResponse = await fetch(presenceRoute, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isTyping: typingRef.current, peerId: peer.id }),
      });
      if (!presenceResponse.ok) {
        throw new Error("Unable to register your call connection. Refresh the conversation and try again.");
      }
      const result = await sendCallAction({ action: "start", mediaMode });
      if (!isRecord(result.call) || typeof result.call.id !== "string" ||
        (result.call.mediaMode !== "AUDIO" && result.call.mediaMode !== "VIDEO")) {
        throw new Error("Unable to start the call.");
      }
      const callId = result.call.id;
      activeCallIdRef.current = callId;
      setCall({
        id: callId,
        callerKey: ownParticipantKey,
        calleeKey: "",
        status: "RINGING",
        mediaMode,
      });
      const connection = peer.call(targetPeerId, stream, {
        metadata: { callId, mediaMode },
      });
      attachMediaConnection(connection, callId, mediaMode);
    } catch (error) {
      let message = error instanceof Error ? error.message : "Unable to start the call.";
      const callId = activeCallIdRef.current;
      if (callId) {
        try {
          await sendCallAction({ action: "end", callId });
        } catch (endError) {
          message = `${message} ${endError instanceof Error ? endError.message : "The call could not be ended."}`;
        }
      }
      closeLocalCall();
      setCallError(message);
    }
  }

  async function acceptCall() {
    const incoming = call;
    const connection = pendingMediaCallRef.current;
    if (!incoming || !connection) return;
    setCallError("");
    setCallStatus("connecting");
    try {
      const stream = await getCallMedia(incoming.mediaMode);
      localStreamRef.current = stream;
      setLocalStream(stream);
      await sendCallAction({ action: "accept", callId: incoming.id });
      attachMediaConnection(connection, incoming.id, incoming.mediaMode);
      connection.answer(stream);
      pendingMediaCallRef.current = null;
      setHasIncomingOffer(false);
    } catch (error) {
      let message = error instanceof Error ? error.message : "Unable to answer the call.";
      try {
        await sendCallAction({ action: "end", callId: incoming.id });
      } catch (endError) {
        message = `${message} ${endError instanceof Error ? endError.message : "The call could not be ended."}`;
      }
      closeLocalCall();
      setCallError(message);
    }
  }

  async function rejectCall() {
    if (!call) return;
    try {
      await sendCallAction({ action: "reject", callId: call.id });
    } catch (error) {
      setCallError(error instanceof Error ? error.message : "Unable to reject the call.");
    } finally {
      closeLocalCall();
    }
  }

  async function endCall() {
    if (!call) return;
    try {
      await sendCallAction({ action: "end", callId: call.id });
    } catch (error) {
      setCallError(error instanceof Error ? error.message : "Unable to end the call.");
    } finally {
      closeLocalCall();
    }
  }

  useEffect(() => {
    if (!agentConnected || !allowCalls) return;
    const peer = new Peer({
      config: {
        iceServers: [{
          urls: process.env.NEXT_PUBLIC_WEBRTC_STUN_URL || "stun:stun.l.google.com:19302",
        }],
      },
    });
    peerRef.current = peer;
    peer.on("open", (id) => {
      setPeerId(id);
      if (peerReconnectTimerRef.current !== null) {
        window.clearTimeout(peerReconnectTimerRef.current);
        peerReconnectTimerRef.current = null;
      }
    });
    peer.on("disconnected", () => {
      setPeerId(null);
      if (peerReconnectTimerRef.current !== null) window.clearTimeout(peerReconnectTimerRef.current);
      peerReconnectTimerRef.current = window.setTimeout(() => {
        if (peer.disconnected && !peer.destroyed) peer.reconnect();
      }, 1000);
    });
    peer.on("error", (error) => {
      setCallError(`PeerJS: ${error.message}`);
    });
    peer.on("call", (connection) => {
      void (async () => {
        const metadata = isRecord(connection.metadata) ? connection.metadata : null;
        if (
          !metadata ||
          typeof metadata.callId !== "string" ||
          (metadata.mediaMode !== "AUDIO" && metadata.mediaMode !== "VIDEO")
        ) {
          connection.close();
          return;
        }
        try {
          const [callResponse, presenceResponse] = await Promise.all([
            fetch(callsRoute, { cache: "no-store" }),
            fetch(presenceRoute, { cache: "no-store" }),
          ]);
          if (!callResponse.ok || !presenceResponse.ok) {
            connection.close();
            return;
          }
          const callResult: { call?: CallInfo | null } = await callResponse.json();
          const presenceResult: { peerId?: string | null } = await presenceResponse.json();
          const incoming = callResult.call;
          if (
            !incoming ||
            incoming.id !== metadata.callId ||
            incoming.calleeKey !== ownParticipantKey ||
            incoming.status !== "RINGING" ||
            incoming.mediaMode !== metadata.mediaMode ||
            connection.peer !== presenceResult.peerId
          ) {
            connection.close();
            return;
          }
          activeCallIdRef.current = incoming.id;
          pendingMediaCallRef.current?.close();
          pendingMediaCallRef.current = connection;
          setCall(incoming);
          setHasIncomingOffer(true);
          setCallStatus("idle");
          setCallError("");
        } catch {
          connection.close();
          setCallError("Unable to verify the incoming call.");
        }
      })();
    });
    return () => {
      if (peerReconnectTimerRef.current !== null) window.clearTimeout(peerReconnectTimerRef.current);
      peer.destroy();
      if (peerRef.current === peer) peerRef.current = null;
    };
  }, [agentConnected, allowCalls, callsRoute, ownParticipantKey, presenceRoute]);

  useEffect(() => {
    if (!agentConnected || !allowCalls) return;
    let active = true;
    async function pollCall() {
      try {
        const response = await fetch(callsRoute, { cache: "no-store" });
        if (!response.ok) return;
        const result: { call?: CallInfo | null } = await response.json();
        const currentCall = result.call ?? null;
        if (!active) return;
        if (!currentCall) {
          if (activeCallIdRef.current) {
            closeLocalCall();
            setCallError("The call has ended.");
          }
          return;
        }
        if (activeCallIdRef.current !== currentCall.id) {
          activeCallIdRef.current = currentCall.id;
        }
        const callSummary: CallInfo = {
          id: currentCall.id,
          callerKey: currentCall.callerKey,
          calleeKey: currentCall.calleeKey,
          status: currentCall.status,
          mediaMode: currentCall.mediaMode,
        };
        setCall((previous) => previous?.id === callSummary.id && previous.status === callSummary.status
          ? previous
          : callSummary);
        setCallStatus((current) => current === "connected"
          ? current
          : currentCall.status === "ACTIVE" || currentCall.callerKey === ownParticipantKey
            ? "connecting"
            : "idle");
      } catch (error) {
        if (active) setCallError(error instanceof Error ? error.message : "Unable to check call status.");
      }
    }
    void pollCall();
    const timer = window.setInterval(() => void pollCall(), 1500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [agentConnected, allowCalls, callsRoute, ownParticipantKey]);

  useEffect(() => {
    if (localVideoRef.current) localVideoRef.current.srcObject = localStream;
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
  }, [remoteStream]);

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData();
    data.set("message", text.trim());
    files.forEach((file) => data.append("attachments", file));
    setBusy(true);
    setSendError("");
    setTypingState(false);
    try {
      const response = await fetch(messagesRoute, { method: "POST", body: data });
      const result: { error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Unable to send your message.");
      setText("");
      setFiles([]);
      setSendError("");
      form.reset();
      const messagesResponse = await fetch(messagesRoute, { cache: "no-store" });
      if (messagesResponse.ok) {
        const latest: { messages?: ChatMessage[]; status?: string } = await messagesResponse.json();
        setMessages(latest.messages ?? []);
        setThreadStatus(latest.status ?? threadStatus);
      }
    } catch (error) {
      setSendError(error instanceof Error ? error.message : "Connection error. Your message was not sent.");
    } finally {
      setBusy(false);
    }
  }

  function onTextChange(value: string) {
    setText(value);
    if (!typingRef.current) setTypingState(true);
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => setTypingState(false), 1800);
  }

  function startVoiceNote() {
    if (!allowAttachments) return;
    if (call) {
      setSendError("End the call before recording a voice note.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setSendError("Voice recording is not supported in this browser.");
      return;
    }
    setSendError("");
    void navigator.mediaDevices.getUserMedia({ audio: true }).then(async (stream) => {
      try {
        const supportedTypes = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"];
        const mimeType = supportedTypes.find((type) => MediaRecorder.isTypeSupported(type));
        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        const audioContext = new AudioContext();
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 512;
        audioContext.createMediaStreamSource(stream).connect(analyser);
        voiceAudioContextRef.current = audioContext;
        await audioContext.resume();
        const samples = new Uint8Array(analyser.fftSize);
        const updateVoiceLevel = () => {
          analyser.getByteTimeDomainData(samples);
          const sumSquares = samples.reduce((sum, sample) => {
            const normalized = (sample - 128) / 128;
            return sum + normalized * normalized;
          }, 0);
          const rms = Math.sqrt(sumSquares / samples.length);
          setVoiceLevel(Math.min(100, Math.round(rms * 300)));
          voiceMeterFrameRef.current = window.requestAnimationFrame(updateVoiceLevel);
        };
        updateVoiceLevel();
        const chunks: BlobPart[] = [];
        recorderRef.current = recorder;
        recordingStreamRef.current = stream;
        recorder.ondataavailable = (event) => {
          if (event.data.size) chunks.push(event.data);
        };
        recorder.onstop = () => {
          if (recordingTimerRef.current !== null) window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
          stopVoiceMeter();
          const type = recorder.mimeType || "audio/webm";
          const extension = type.includes("mp4") ? "mp4" : type.includes("ogg") ? "ogg" : "webm";
          setFiles((current) => {
            if (current.length >= 5) {
              setSendError("You can attach no more than five files to a message.");
              return current;
            }
            return [...current, new File(chunks, `voice-note-${Date.now()}.${extension}`, { type })];
          });
          stream.getTracks().forEach((track) => track.stop());
          recordingStreamRef.current = null;
          setRecording(false);
          setRecordingSeconds(0);
        };
        recorder.start();
        setRecording(true);
        setRecordingSeconds(0);
        const start = Date.now();
        recordingTimerRef.current = window.setInterval(() => {
          const elapsed = Math.floor((Date.now() - start) / 1000);
          setRecordingSeconds(elapsed);
          if (elapsed >= 120 && recorder.state === "recording") recorder.stop();
          if (recorder.state === "inactive" && recordingTimerRef.current !== null) {
            window.clearInterval(recordingTimerRef.current);
            recordingTimerRef.current = null;
          }
        }, 1000);
      } catch {
        stream.getTracks().forEach((track) => track.stop());
        stopVoiceMeter();
        setSendError("Unable to start the microphone level meter. Check microphone permissions and try again.");
      }
    }).catch(() => setSendError("Allow microphone access to record a voice note."));
  }

  function stopVoiceNote() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  function toggleMute() {
    const nextMuted = !muted;
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setMuted(nextMuted);
  }

  function toggleCamera() {
    const nextEnabled = !cameraEnabled;
    localStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = nextEnabled;
    });
    setCameraEnabled(nextEnabled);
  }

  const otherName = peerName || (participant === "agent" ? "Customer" : "Assigned Agent");
  const isCaller = call?.callerKey === ownParticipantKey;
  const callTypeLabel = call?.mediaMode === "VIDEO" ? "Video" : "Voice";
  const callLabel = callStatus === "connected"
    ? `${callTypeLabel} call connected`
    : isCaller
      ? `Calling ${otherName}…`
      : `Incoming ${callTypeLabel.toLowerCase()} call`;
  const canSend = !isResolved && !busy && !recording && (text.trim().length > 0 || files.length > 0);
  const voiceLevelLabel = voiceLevel < 18 ? "Quiet" : voiceLevel < 55 ? "Normal" : "Loud";
  const isWhatsAppTransport = transport !== "support";
  const accentButtonClass = isWhatsAppTransport
    ? "bg-sky-600 hover:bg-sky-700"
    : "bg-[#128c7e] hover:bg-[#0b796d]";
  const ownMessageClass = isWhatsAppTransport ? "bg-sky-100" : "bg-[#d9fdd3]";

  return (
    <section className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${isWhatsAppTransport ? "border-sky-200 shadow-sky-100/70" : "border-slate-200"}`}>
      <header className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 text-slate-900 sm:px-6 ${isWhatsAppTransport ? "border-sky-100 bg-sky-50" : "border-slate-200 bg-[#f0f2f5]"}`}>
        <div className="flex min-w-0 items-center gap-3">
          <div className={`flex size-11 shrink-0 items-center justify-center rounded-full text-lg font-bold text-white ${accentButtonClass}`}>
            {otherName.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold">{otherName}</h2>
            {conversationContext ? <p className="mt-0.5 truncate text-xs text-slate-500">{conversationContext}</p> : null}
            <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
              <span className={`size-2 rounded-full ${!agentConnected ? "bg-amber-500" : peerOnline ? "bg-emerald-500" : "bg-slate-400"}`} />
                {!agentConnected
                  ? participant === "seller"
                    ? "Agent connection required"
                    : participant === "customer"
                      ? "Waiting for an Agent"
                      : "Assignment inactive"
                  : peerTyping ? "Typing…" : peerOnline ? "Online" : "Offline"}
            </p>
          </div>
        </div>
        {allowCalls ? <div className="flex flex-wrap items-center gap-2">
            {!agentConnected && participant === "seller" ? (
            <Link className={`rounded-full px-4 py-2 text-xs font-semibold text-white ${accentButtonClass}`} href="/seller/support?section=create&connectAgent=1">
                Request an Agent
              </Link>
            ) : !agentConnected ? (
              <span className="rounded-full bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-900">Assignment inactive</span>
            ) : call && (callStatus !== "idle" || isCaller) ? (
            <>
            <span className="text-xs text-slate-600">{callLabel}</span>
            <button className="rounded-full border border-slate-300 bg-white px-3 py-2 text-xs font-semibold hover:bg-slate-50" onClick={toggleMute} type="button">
                {muted ? "Unmute" : "Mute"}
              </button>
              {call.mediaMode === "VIDEO" ? (
              <button className="rounded-full border border-slate-300 bg-white px-3 py-2 text-xs font-semibold hover:bg-slate-50" onClick={toggleCamera} type="button">
                  {cameraEnabled ? "Turn camera off" : "Turn camera on"}
                </button>
              ) : null}
            <button className="rounded-full bg-red-500 px-4 py-2 text-xs font-semibold text-white hover:bg-red-600" onClick={() => void endCall()} type="button">
                End call
              </button>
            </>
          ) : call ? (
            <>
            <span className="text-xs text-slate-600">{callLabel}</span>
              {hasIncomingOffer ? (
                <>
                <button className={`rounded-full px-4 py-2 text-xs font-semibold text-white ${accentButtonClass}`} onClick={() => void acceptCall()} type="button">Answer</button>
                <button className="rounded-full bg-red-500 px-4 py-2 text-xs font-semibold text-white hover:bg-red-600" onClick={() => void rejectCall()} type="button">Decline</button>
                </>
              ) : null}
            </>
          ) : (
            <>
              <div aria-label="Call type" className="flex rounded-full border border-slate-300 bg-white p-1" role="group">
                <button
                  aria-pressed={selectedCallMode === "AUDIO"}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${selectedCallMode === "AUDIO" ? (isWhatsAppTransport ? "bg-sky-100 text-sky-900" : "bg-[#d9fdd3] text-slate-800") : "text-slate-600 hover:bg-slate-100"}`}
                  onClick={() => setSelectedCallMode("AUDIO")}
                  type="button"
                >
                  Voice
                </button>
                <button
                  aria-pressed={selectedCallMode === "VIDEO"}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${selectedCallMode === "VIDEO" ? (isWhatsAppTransport ? "bg-sky-100 text-sky-900" : "bg-[#d9fdd3] text-slate-800") : "text-slate-600 hover:bg-slate-100"}`}
                  onClick={() => setSelectedCallMode("VIDEO")}
                  type="button"
                >
                  Video
                </button>
              </div>
              <button
                className={`rounded-full px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${accentButtonClass}`}
                disabled={isResolved || callStatus === "connecting" || recording || !peerOnline || !peerPeerId || !peerId}
                onClick={() => void startCall(selectedCallMode)}
                type="button"
              >
                {callStatus === "connecting" ? "Connecting…" : `Start ${selectedCallMode === "VIDEO" ? "video" : "voice"} call`}
              </button>
            </>
          )}
        </div> : null}
      </header>

      {call?.mediaMode === "VIDEO" && (hasIncomingOffer || callStatus !== "idle") ? (
        <div className="grid gap-3 bg-slate-950 p-3 sm:grid-cols-2 sm:p-4">
          <div className="relative flex min-h-48 items-center justify-center overflow-hidden rounded-xl bg-slate-900">
            {remoteStream ? (
              <video aria-label={`${otherName} video`} autoPlay className="h-full max-h-[360px] min-h-48 w-full object-contain" playsInline ref={remoteVideoRef} />
            ) : (
              <p className="px-4 text-center text-sm text-slate-300">{hasIncomingOffer ? "Incoming video call" : "Waiting for video…"}</p>
            )}
            <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-1 text-xs text-white">{otherName}</span>
          </div>
          <div className="relative flex min-h-48 items-center justify-center overflow-hidden rounded-xl bg-slate-900">
            {localStream?.getVideoTracks().length ? (
              <video aria-label="Your camera preview" autoPlay className="h-full max-h-[360px] min-h-48 w-full object-contain" muted playsInline ref={localVideoRef} />
            ) : (
              <p className="px-4 text-center text-sm text-slate-300">Your camera preview will appear here.</p>
            )}
            <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-1 text-xs text-white">You</span>
          </div>
        </div>
      ) : null}

      <div
        aria-live="polite"
        className="h-[min(60vh,520px)] min-h-72 overflow-y-auto p-4 sm:p-6"
        style={{
          backgroundImage: isWhatsAppTransport
            ? "radial-gradient(ellipse at 8% 8%, rgba(14,165,233,.16), transparent 27%), radial-gradient(ellipse at 92% 18%, rgba(59,130,246,.13), transparent 29%), linear-gradient(160deg, #e0f2fe 0%, #f0f9ff 55%, #dbeafe 100%)"
            : "radial-gradient(ellipse at 8% 8%, rgba(57,92,55,.36), transparent 26%), radial-gradient(ellipse at 90% 15%, rgba(64,101,57,.34), transparent 28%), radial-gradient(ellipse at 85% 92%, rgba(92,119,67,.28), transparent 25%), linear-gradient(165deg, #c8dce3 0%, #e8ece8 53%, #c3cfb1 100%)",
        }}
      >
        {introMessage ? (
          <div className="mb-4 flex justify-start">
            <article className="max-w-[90%] rounded-2xl rounded-bl-md border border-sky-200 bg-white px-4 py-3 text-slate-800 shadow-sm sm:max-w-[78%]">
              <span className="text-xs font-bold text-sky-700">ILS Support</span>
              <p className="mt-2 whitespace-pre-wrap text-sm">{introMessage}</p>
            </article>
          </div>
        ) : null}
        {loading ? <p className="text-center text-sm text-slate-500">Loading conversation…</p> : null}
        {loadError ? <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{loadError}</p> : null}
        {!loading && messages.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">
            {agentConnected
              ? `Start the conversation with ${otherName}.`
              : participant === "customer"
                ? "This conversation is waiting for an Agent assignment."
                : "Request an Agent assignment to start this conversation."}
          </p>
        ) : null}
        <ol className="space-y-4">
          {messages.map((message) => {
            const ownMessage =
              message.authorType ===
              (transport === "guest"
                ? "GUEST"
                : participant === "seller"
                ? "SELLER"
                : participant === "customer"
                  ? "CUSTOMER"
                  : participant === "admin"
                    ? "ADMIN"
                    : "AGENT");
            const author = ownMessage
              ? "You"
              : message.agent?.name ?? message.marketplaceUser?.name ?? message.admin?.name ?? (message.authorType === "ADMIN" ? "ILS Support" : otherName);
            return (
              <li className={`flex ${ownMessage ? "justify-end" : "justify-start"}`} key={message.id}>
                <article className={`max-w-[90%] rounded-2xl px-4 py-3 shadow-sm sm:max-w-[78%] ${ownMessage ? `rounded-br-md ${ownMessageClass} text-slate-800` : "rounded-bl-md border border-slate-200 bg-white text-slate-800"}`}>
                  <div className="flex items-center justify-between gap-5">
                    <span className="text-xs font-bold text-slate-600">{author}</span>
                    <time className="text-[11px] text-slate-400">{readableTime(message.createdAt)}</time>
                  </div>
                  {message.body ? <p className="mt-2 whitespace-pre-wrap break-words text-sm">{message.body}</p> : null}
                  {message.attachments.length ? (
                    <ul className="mt-3 space-y-3">
                      {message.attachments.map((attachment) => {
                        const url = attachmentUrl(participant, attachment.id, threadId, true, transport);
                        return (
                          <li key={attachment.id}>
                            {attachment.mimeType.startsWith("image/") ? (
                              <a className="block overflow-hidden rounded-xl border border-slate-200" href={attachmentUrl(participant, attachment.id, threadId, false, transport)} rel="noreferrer" target="_blank">
                                <Image alt={attachment.fileName} className="max-h-64 w-full object-contain" height={360} src={url} unoptimized width={520} />
                              </a>
                            ) : attachment.mimeType.startsWith("audio/") ? (
                              <audio className="max-w-full" controls preload="none" src={url}>
                                Audio playback is not supported.
                              </audio>
                            ) : null}
                            <a className="mt-1 inline-block text-xs text-[#1768ac] underline" href={attachmentUrl(participant, attachment.id, threadId, false, transport)}>
                              Download {attachment.fileName} · {(attachment.size / 1024).toFixed(0)} KB
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </article>
              </li>
            );
          })}
        </ol>
        {(participant === "agent" || transport === "whatsapp") && threadAttachments.length ? (
          <section className="mt-5 rounded-xl border border-slate-200 bg-white p-3">
            <h3 className="text-xs font-bold text-slate-700">Files shared with this conversation</h3>
            <ul className="mt-2 space-y-2">
              {threadAttachments.map((attachment) => (
                <li className="flex flex-wrap items-center justify-between gap-2 text-xs" key={attachment.id}>
                  <span className="break-all text-slate-600">{attachment.fileName}</span>
                  <a className="font-semibold text-[#1768ac] hover:underline" href={attachmentUrl(participant, attachment.id, threadId, false, transport)}>Download</a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <div ref={endOfMessagesRef} />
      </div>

      {callError ? <p aria-live="polite" className="border-t border-amber-100 bg-amber-50 px-4 py-2 text-sm text-amber-900" role="status">{callError}</p> : null}
      <audio
        className={call?.mediaMode === "AUDIO" && remoteStream ? "w-full border-t border-slate-200 bg-slate-50 px-4 py-2" : "hidden"}
        controls
        ref={audioRef}
        autoPlay
        playsInline
      />

      <form className={`border-t p-4 sm:p-5 ${isWhatsAppTransport ? "border-sky-100 bg-sky-50" : "border-slate-200 bg-[#f0f2f5]"}`} onSubmit={(event) => void submitMessage(event)}>
        {isResolved ? (
          <p className="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">This conversation is resolved and cannot receive new messages.</p>
        ) : !agentConnected && participant === "seller" ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <h3 className="text-sm font-bold text-slate-900">Connect with an Agent to continue</h3>
            <p className="mt-1 text-sm text-slate-600">This conversation remains available to read. To send messages or make voice/video calls, request an active Agent assignment first.</p>
            <Link className="mt-3 inline-flex rounded-lg bg-[#073b70] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href="/seller/support?section=create&connectAgent=1">
              Request an Agent
            </Link>
          </div>
        ) : !agentConnected ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            {participant === "customer"
              ? "An Agent has not been assigned to this conversation yet."
              : "Assignment inactive. This conversation is read-only."}
          </p>
        ) : (
          <>
            <div className="flex items-end gap-2">
              {allowAttachments ? <label aria-label="Add photo or audio" className={`flex size-11 shrink-0 items-center justify-center rounded-full text-slate-600 ${files.length >= 5 ? "cursor-not-allowed opacity-40" : "cursor-pointer hover:bg-slate-200"}`}>
                <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path d="m9 12.5 5.7-5.7a3 3 0 0 1 4.2 4.2l-8.5 8.5a5 5 0 0 1-7.1-7.1l8.5-8.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <input
                  accept="image/jpeg,image/png,image/webp,audio/*"
                  className="sr-only"
                  multiple
                  disabled={files.length >= 5}
                  onChange={(event) => {
                    const chosen = Array.from(event.currentTarget.files ?? []);
                    setFiles((current) => {
                      if (current.length + chosen.length > 5) {
                        setSendError("You can attach no more than five files to a message.");
                        return current;
                      }
                      setSendError("");
                      return [...current, ...chosen];
                    });
                    event.currentTarget.value = "";
                  }}
                  type="file"
                />
              </label> : null}
              <label className="sr-only" htmlFor={`chat-message-${threadId}`}>Write a message</label>
              <textarea
                className={`min-h-11 max-h-32 min-w-0 flex-1 resize-y rounded-3xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition ${isWhatsAppTransport ? "focus:border-sky-500 focus:ring-2 focus:ring-sky-100" : "focus:border-[#128c7e] focus:ring-2 focus:ring-emerald-100"}`}
                id={`chat-message-${threadId}`}
                maxLength={participant === "seller" ? 4000 : 5000}
                onChange={(event) => onTextChange(event.currentTarget.value)}
                placeholder="Type a message"
                rows={1}
                value={text}
              />
              {allowAttachments && recording ? (
                <button aria-label="Stop voice note recording" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-red-600 text-sm font-bold text-white hover:bg-red-700" onClick={stopVoiceNote} type="button">■</button>
              ) : allowAttachments ? (
                <button aria-label="Record voice note" className="flex size-11 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40" disabled={files.length >= 5 || Boolean(call)} onClick={startVoiceNote} type="button">
                  <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><rect height="12" rx="6" width="6" x="9" y="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              ) : null}
              <button aria-label={busy ? "Sending message" : "Send message"} className={`flex size-11 shrink-0 items-center justify-center rounded-full text-white disabled:cursor-not-allowed disabled:opacity-50 ${accentButtonClass}`} disabled={!canSend} type="submit">
                <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path d="m4 4 17 8-17 8 3-8-3-8Zm3 8h14" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            </div>
            {files.length ? (
              <ul className="mt-2 flex flex-wrap gap-2">
                {files.map((file, index) => (
                  <li className="flex max-w-full items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700" key={`${file.name}-${index}`}>
                    <span className="max-w-56 truncate">{file.name}</span>
                    <button aria-label={`Remove ${file.name}`} className="font-bold text-red-600" onClick={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))} type="button">×</button>
                  </li>
                ))}
              </ul>
            ) : null}
            {recording ? (
              <div className="mt-3 rounded-lg border border-red-100 bg-white px-3 py-2">
                <div className="flex items-center justify-between gap-3 text-xs font-semibold text-red-700">
                  <span className="flex items-center gap-2">
                    <span className="size-2 animate-pulse rounded-full bg-red-600" />
                    Recording · {Math.floor(recordingSeconds / 60)}:{String(recordingSeconds % 60).padStart(2, "0")}
                  </span>
                  <span aria-live="polite">Voice level: {voiceLevelLabel}</span>
                </div>
                <div
                  aria-label={`Microphone input level: ${voiceLevelLabel}`}
                  aria-valuemax={100}
                  aria-valuemin={0}
                  aria-valuenow={voiceLevel}
                  className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"
                  role="progressbar"
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-100 ${voiceLevel < 18 ? "bg-amber-500" : voiceLevel < 55 ? "bg-emerald-500" : "bg-red-500"}`}
                    style={{ width: `${voiceLevel}%` }}
                  />
                </div>
              </div>
            ) : null}
            {sendError ? <p aria-live="polite" className="mt-2 text-sm text-red-700" role="alert">{sendError}</p> : null}
            {allowAttachments ? <p className="mt-2 text-[11px] text-slate-500">Attach up to 5 photos/audio files; photos up to 4 MB, audio up to 10 MB each.</p> : null}
          </>
        )}
      </form>
    </section>
  );
}
