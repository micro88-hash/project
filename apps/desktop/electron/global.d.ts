export {};

declare global {
  interface Window {
    lolaDesktop?: {
      getConfig(): Promise<{ apiUrl: string; localConfigDirectory: string }>;
      readTextResource(relativePath: string): Promise<string>;
    };
  }
}
