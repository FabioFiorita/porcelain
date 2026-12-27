export type BrowserElement = {
  readonly checkVisibility: (options: {
    checkOpacity: boolean;
    checkVisibilityCSS: boolean;
  }) => boolean;
  readonly getBoundingClientRect: () => {
    readonly width: number;
    readonly height: number;
  };
  readonly querySelectorAll: (selector: string) => Iterable<BrowserElement>;
  readonly textContent: string | null;
  readonly getAttribute: (name: string) => string | null;
};

export type BrowserDocument = {
  readonly body: { readonly innerText: string };
  readonly fonts: { readonly ready: Promise<unknown> };
  readonly querySelectorAll: (selector: string) => Iterable<BrowserElement>;
};
