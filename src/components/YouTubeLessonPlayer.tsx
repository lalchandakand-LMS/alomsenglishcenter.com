import { useEffect, useRef, useState } from 'react';

interface YouTubePlayerInstance {
  destroy: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
}

interface YouTubePlayerEvent {
  data: number;
}

interface YouTubeApi {
  PlayerState: { ENDED: number };
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      playerVars: Record<string, string | number>;
      events: {
        onStateChange: (event: YouTubePlayerEvent) => void;
        onError: () => void;
      };
    }
  ) => YouTubePlayerInstance;
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let youtubeApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (!youtubeApiPromise) {
    youtubeApiPromise = new Promise((resolve, reject) => {
      const previousReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previousReady?.();
        resolve();
      };
      let script = document.querySelector<HTMLScriptElement>(
        'script[src="https://www.youtube.com/iframe_api"]'
      );
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        script.onerror = () => reject(new Error('Unable to load YouTube player API.'));
        document.head.appendChild(script);
      }
    });
  }
  return youtubeApiPromise;
}

interface YouTubeLessonPlayerProps {
  videoId: string;
  title: string;
}

export function YouTubeLessonPlayer({ videoId, title }: YouTubeLessonPlayerProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const [ended, setEnded] = useState(false);
  const [apiFailed, setApiFailed] = useState(false);

  useEffect(() => {
    let disposed = false;
    setEnded(false);
    setApiFailed(false);
    playerRef.current?.destroy();
    playerRef.current = null;

    loadYouTubeIframeApi()
      .then(() => {
        if (disposed || !mountRef.current || !window.YT?.Player) return;
        playerRef.current = new window.YT.Player(mountRef.current, {
          videoId,
          playerVars: {
            rel: 0,
            iv_load_policy: 3,
            playsinline: 1,
            controls: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onStateChange: (event) => {
              if (event.data === window.YT?.PlayerState.ENDED) setEnded(true);
            },
            onError: () => setApiFailed(true),
          },
        });
      })
      .catch(() => setApiFailed(true));

    return () => {
      disposed = true;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [videoId]);

  const replay = () => {
    playerRef.current?.seekTo(0, true);
    playerRef.current?.pauseVideo();
    setEnded(false);
  };

  return (
    <div className="relative h-full w-full bg-black">
      {apiFailed ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0&iv_load_policy=3&playsinline=1&controls=1`}
          title={title}
          className="absolute inset-0 h-full w-full"
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <div ref={mountRef} className="absolute inset-0 h-full w-full" />
      )}
      {ended && !apiFailed && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950 px-5 text-center text-white">
          <div className="text-2xl font-bold">লেকচার সম্পন্ন</div>
          <p className="max-w-md text-sm text-slate-300">
            এই ক্লাসটি শেষ হয়েছে। পরবর্তী লেকচারটি LMS-এর তালিকা থেকে বেছে নিন।
          </p>
          <button
            type="button"
            onClick={replay}
            className="rounded-full border border-white/30 bg-white/10 px-5 py-2 text-sm font-semibold transition hover:bg-white/20"
          >
            আবার দেখুন
          </button>
        </div>
      )}
    </div>
  );
}
