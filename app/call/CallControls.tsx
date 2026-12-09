"use client";
import { useEffect, useRef, useState } from "react";

export default function CallControls() {
  const stop = useRef<(() => void) | null>(null);
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState("Start a demo call to book an appointment.");
  const [reference, setReference] = useState("");
  useEffect(() => () => stop.current?.(), []);

  async function start() {
    if (stop.current) return;
    let stream: MediaStream | undefined;
    let socket: WebSocket | undefined;
    let audio: AudioContext | undefined;
    let ended = false;
    let nextAudio = 0;
    const playing = new Set<AudioBufferSourceNode>();
    function finish(message = "Call ended.") {
      if (ended) return;
      ended = true;
      stop.current = null;
      socket?.close();
      stream?.getTracks().forEach(track => track.stop());
      if (audio) void audio.close();
      setActive(false);
      setStatus(message);
    }
    stop.current = finish;
    setReference("");
    setActive(true);
    setStatus("Waiting for microphone access…");
    try {
      audio = new AudioContext({sampleRate:16000});
      await audio.resume();
      if (ended) return;
      stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true}});
      if (ended) { stream.getTracks().forEach(track => track.stop()); return; }
      stream.getAudioTracks()[0].onended = () => finish("Microphone disconnected.");
      await audio.audioWorklet.addModule("/call-microphone.js");
      if (ended) return;
      const mic = new AudioWorkletNode(audio,"careline-microphone",{numberOfOutputs:0});
      audio.createMediaStreamSource(stream).connect(mic);
      setStatus("Connecting to CareLine…");
      const url = new URL("/api/voice", location.href);
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(url);
      socket.binaryType = "arraybuffer";
      socket.onclose = event => finish(event.reason || "Voice connection closed. Please try again.");
      socket.onerror = () => finish("Could not connect to CareLine. Please try again.");
      socket.onmessage = event => {
        if (ended || !audio) return;
        if (typeof event.data === "string") {
          const update = JSON.parse(event.data);
          if (update.ready) {
            setStatus("Connected. Speak when you’re ready.");
            mic.port.onmessage = chunk => {
              if (socket?.readyState === WebSocket.OPEN) socket.send(chunk.data);
            };
          }
          if (update.reference) setReference(update.reference);
          if (update.interrupted) {
            playing.forEach(source => source.stop());
            playing.clear();
            nextAudio = 0;
          }
          return;
        }
        const pcm = new Int16Array(event.data);
        const buffer = audio.createBuffer(1,pcm.length,24000);
        buffer.copyToChannel(Float32Array.from(pcm, value => value / 32768),0);
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.connect(audio.destination);
        playing.add(source);
        source.onended = () => playing.delete(source);
        nextAudio = Math.max(nextAudio,audio.currentTime);
        source.start(nextAudio);
        nextAudio += buffer.duration;
      };
    } catch (error) {
      finish(error instanceof DOMException && error.name === "NotAllowedError"
        ? "Microphone access was denied. Allow it in your browser settings and try again."
        : "Could not start audio. Check your microphone and try again.");
    }
  }
  return <>
    <p role="status">{status}</p>
    {reference && <p>Booking reference <strong>{reference}</strong></p>}
    <button className="primary-action" onClick={() => active ? stop.current?.() : void start()}>
      {active ? "End call" : "Start call"}
    </button>
  </>;
}
