declare global {
  interface Window {
    Twitch?: TwitchEmbed.Namespace;
  }

  namespace TwitchEmbed {
    interface PlayerOptions {
      width?: string | number;
      height?: string | number;
      channel?: string;
      autoplay?: boolean;
      muted?: boolean;
      parent: string[];
    }

    interface Quality {
      group: string;
      name: string;
    }

    interface PlayerInstance {
      play: () => void;
      pause: () => void;
      setMuted: (muted: boolean) => void;
      getMuted: () => boolean;
      setVolume: (volume: number) => void;
      getVolume: () => number;
      setQuality: (quality: string) => void;
      getQuality: () => string;
      getQualities: () => Quality[];
      isPaused: () => boolean;
      getEnded: () => boolean;
      /** Undocumented, so treat it as optional. */
      getPlayerState?: () => { playback?: string } | undefined;
      destroy?: () => void;
      addEventListener: (event: string, callback: () => void) => void;
      removeEventListener: (event: string, callback: () => void) => void;
    }

    interface PlayerConstructor {
      new (element: HTMLElement, options: PlayerOptions): PlayerInstance;
    }

    interface Namespace {
      Player: PlayerConstructor;
    }
  }
}

export {};
