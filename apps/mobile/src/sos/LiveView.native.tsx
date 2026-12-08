// D-69 S-9 (D-75): chi guarda la diretta sull'APK (react-native-webrtc, RTCView). Solo ricezione: niente microfono,
// niente telecamera, niente registrazione.
import { MediaStream, RTCPeerConnection, RTCView, type MediaStreamTrack } from 'react-native-webrtc';
import { LivePanel } from './LivePanel';
import { useLiveViewer, type ViewerPc, type ViewerPlatform } from './liveViewer';

const platform: ViewerPlatform<MediaStream> = {
  makePc: (config) => new RTCPeerConnection(config) as unknown as ViewerPc,
  makeStream: () => new MediaStream(),
  addTrack: (s, track) => {
    // un MediaStream nuovo a ogni traccia: RTCView si aggiorna con il nuovo streamURL
    const next = new MediaStream(s.getTracks());
    next.addTrack(track as MediaStreamTrack);
    return next;
  },
};

export function LiveView({ sosId, liveAt }: { sosId: string; liveAt: string }) {
  const v = useLiveViewer(sosId, liveAt, platform);
  return (
    <LivePanel
      state={v.state}
      start={v.start}
      stop={v.stop}
      video={v.stream ? <RTCView streamURL={v.stream.toURL()} objectFit="contain" style={{ flex: 1 }} /> : null}
    />
  );
}
