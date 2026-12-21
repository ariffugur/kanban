export const DEMO_USERNAME = "user";
export const DEMO_PASSWORD = "password";
export const SESSION_STORAGE_KEY = "pm-demo-authenticated";

export const isDemoCredentials = (username: string, password: string) =>
  username === DEMO_USERNAME && password === DEMO_PASSWORD;
