declare namespace App {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface Locals {}
}

interface ImportMetaEnv {
  readonly ADMIN_PASSWORD: string;
  readonly SESSION_SECRET: string;
  readonly R2_ACCOUNT_ID?: string;
  readonly R2_ACCESS_KEY_ID?: string;
  readonly R2_SECRET_ACCESS_KEY?: string;
  readonly R2_BUCKET_NAME?: string;
  readonly R2_PUBLIC_URL?: string;
}

interface Window {
  theme?: {
    themeValue: string;
    setPreference: () => void;
    reflectPreference: () => void;
    getTheme: () => string;
    setTheme: (val: string) => void;
  };
}
