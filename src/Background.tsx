import { useEffect, useState } from "react";
import type { User } from "./api";
import { backgroundUrl } from "./theme";

type Video = { url: string; title: string; place: string; poster: string | null };

/** Hintergrund der Seite: eigenes Bild oder zufälliges Video (F-UI-02). */
export function Background({ user }: { user: User }) {
  if (user.backgroundMode === "video") return <RandomVideo />;
  if (!user.background) return null;
  return <div className="backdrop" style={{ backgroundImage: `url(${backgroundUrl(user.background)})` }} />;
}

/** Wählt beim Öffnen ein Video; beim Wechseln der Seiten-Tabs bleibt es dasselbe. */
function RandomVideo() {
  const [video, setVideo] = useState<Video | null>(null);

  useEffect(() => {
    let active = true;
    // Die Bibliothek erst laden, wenn jemand Videos gewählt hat
    import("./backgroundVideos.json")
      .then(({ default: videos }) => {
        if (active) setVideo(videos[Math.floor(Math.random() * videos.length)]!);
      })
      .catch(() => {}); // dann eben ohne Hintergrund
    return () => {
      active = false;
    };
  }, []);

  if (!video) return null;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <video
      className="backdrop"
      src={still && video.poster ? undefined : video.url}
      poster={video.poster ?? undefined}
      autoPlay={!still}
      muted
      loop
      playsInline
      disablePictureInPicture
      disableRemotePlayback
      aria-hidden
      tabIndex={-1}
    />
  );
}
