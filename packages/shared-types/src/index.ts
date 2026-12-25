export type ApiHealth = {
  status: "ok" | "ready";
  service: "setu-api";
};

export type SupportedLocale =
  | "en-IN"
  | "hi-IN"
  | "te-IN"
  | "ta-IN"
  | "kn-IN"
  | "ml-IN"
  | "bn-IN"
  | "mr-IN"
  | "gu-IN"
  | "pa-IN";
