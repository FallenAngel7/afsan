import { api } from './account';

export type AiProviderId = 'openai' | 'gemini' | 'grok';
export type AiProvider = {
  id: AiProviderId;
  name: string;
  nameFa: string;
  isConfigured: boolean;
  supportsText: boolean;
  supportsImage: boolean;
  defaultModel: string;
};

const storageKey = 'afsan.story.aiProvider.v1';

export function readPreferredProvider(): AiProviderId | undefined {
  try {
    const value = localStorage.getItem(storageKey);
    return value === 'openai' || value === 'gemini' || value === 'grok' ? value : undefined;
  } catch {
    return undefined;
  }
}

export function rememberPreferredProvider(id: AiProviderId | undefined) {
  try {
    if (!id) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, id);
  } catch { /* ignore quota */ }
}

export function listAiProviders(signal?: AbortSignal) {
  return api<AiProvider[]>('/ai/providers', { signal });
}

export function pickReadyProvider(providers: AiProvider[], preferred?: AiProviderId) {
  if (preferred) {
    const match = providers.find(item => item.id === preferred && item.isConfigured);
    if (match) return match.id;
  }
  return providers.find(item => item.isConfigured)?.id;
}
