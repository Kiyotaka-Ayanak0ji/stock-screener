import { describe, expect, it } from 'vitest';
import { NVIDIA_CONNECTOR_URL, NVIDIA_DIRECT_URL, nvidiaRoute } from '../../supabase/functions/_shared/nvidia';

const env = (values: Record<string, string>) => (name: string) => values[name];

describe('where NVIDIA NIM requests are sent', () => {
  it('goes straight to NVIDIA when the owner sets their own key', () => {
    expect(nvidiaRoute(env({ NVIDIA_NIM_API_KEY: 'nv-key' }))).toEqual({ baseUrl: NVIDIA_DIRECT_URL, headers: { Authorization: 'Bearer nv-key' } });
  });
  it('uses the Lovable connector when only its two keys are set', () => {
    expect(nvidiaRoute(env({ LOVABLE_API_KEY: 'gw', UDC_NVIDIA_NIM_API_KEY: 'conn' }))).toEqual({
      baseUrl: NVIDIA_CONNECTOR_URL, headers: { Authorization: 'Bearer gw', 'X-Connection-Api-Key': 'conn' },
    });
  });
  it('reports nothing configured when keys are missing, blank or incomplete', () => {
    expect(nvidiaRoute(env({}))).toBeNull();
    expect(nvidiaRoute(env({ NVIDIA_NIM_API_KEY: '  ' }))).toBeNull();
    expect(nvidiaRoute(env({ LOVABLE_API_KEY: 'gw' }))).toBeNull();
    expect(nvidiaRoute(env({ UDC_NVIDIA_NIM_API_KEY: 'conn' }))).toBeNull();
  });
});
