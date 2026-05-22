/// <reference types="vite/client" />

interface Window {
  injectedWeb3?: Record<
    string,
    {
      enable: (originName: string) => Promise<{
        accounts: {
          get: () => Promise<Array<{ address: string; name?: string }>>;
        };
        signer?: unknown;
      }>;
    }
  >;
}
