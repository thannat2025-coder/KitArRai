const TRIAL_CLIENT_ID_KEY = 'kitarrai_trial_client_id_v1';

export function getTrialClientId(): string {
  try {
    const existing = localStorage.getItem(TRIAL_CLIENT_ID_KEY);
    if (existing && /^[a-zA-Z0-9-]{8,64}$/.test(existing)) {
      return existing;
    }
    const nextId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `trial-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(TRIAL_CLIENT_ID_KEY, nextId);
    return nextId;
  } catch {
    return 'anonymous-browser';
  }
}

export function getTrialHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'KitArRai',
    'X-Trial-Client-Id': getTrialClientId(),
  };
}
