// D-69 S-9 (D-71, D-75): chi guarda la diretta dalla PWA (anche iPhone) con il WebRTC del browser e un elemento
// <video>. Solo ricezione: il browser non chiede microfono né telecamera; niente registrazione. L'audio parte perché
// la diretta si apre con un tocco (Guarda e ascolta), come vogliono Safari e Chrome.
import { createElement, useEffect, useRef } from 'react';
import { LivePanel } from './LivePanel';
import { useLiveViewer, type ViewerPc, type ViewerPlatform } from './liveViewer';

const platform: ViewerPlatform<MediaStream> = {
  makePc: (config) => new RTCPeerConnection(config) as unknown as ViewerPc,
  makeStream: () => new MediaStream(),
  addTrack: (s, track) => {
    s.addTrack(track as MediaStreamTrack);
    return s;
  },
};

function Video({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
    void ref.current?.play().catch(() => undefined);
  });
  return createElement('video', {
    ref,
    autoPlay: true,
    playsInline: true,
    style: { width: '100%', height: '100%', objectFit: 'contain' },
  });
}

export function LiveView({ sosId, liveAt }: { sosId: string; liveAt: string }) {
  const v = useLiveViewer(sosId, liveAt, platform);
  return (
    <LivePanel state={v.state} start={v.start} stop={v.stop} video={v.stream ? <Video stream={v.stream} /> : null} />
  );
}
