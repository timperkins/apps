// The new hire's name and how their interview went, kept on this device.
export interface Profile {
  name: string;
  interview: string;
}

const KEY = 'daycare-profile';

export function loadProfile(): Profile | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Profile | null;
    return p?.name ? p : null;
  } catch {
    return null;
  }
}

export function saveProfile(p: Profile): void {
  localStorage.setItem(KEY, JSON.stringify(p));
}
