// Типы самого пакета plyr (export = вместе с export default в ESM-пакете) на разных версиях
// TypeScript дают «has no default export», поэтому описываем только то, чем пользуемся.
declare module "plyr" {
  export interface Options {
    controls?: string[];
    iconUrl?: string;
    i18n?: Record<string, string>;
    blankVideo?: string;
    ratio?: string;
    fullscreen?: {
      enabled?: boolean;
      iosNative?: boolean;
      fallback?: boolean | "force";
      container?: string;
    };
    youtube?: Record<string, unknown>;
  }

  export default class Plyr {
    constructor(target: HTMLElement, options?: Options);
    readonly duration: number;
    currentTime: number;
    pause(): void;
    play(): Promise<void> | void;
    togglePlay(toggle?: boolean): boolean;
    on(event: string, callback: (event: unknown) => void): void;
    destroy(): void;
  }
}
