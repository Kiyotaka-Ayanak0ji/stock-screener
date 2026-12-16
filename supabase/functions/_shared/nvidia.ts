// Decides where NVIDIA NIM requests are sent, so the same code runs on Lovable Cloud and on any other host.
//   NVIDIA_NIM_API_KEY                          direct to NVIDIA with the owner's key (any host)
//   LOVABLE_API_KEY + UDC_NVIDIA_NIM_API_KEY    through the Lovable connector (Lovable Cloud)
// Returns null when no key is configured. Keys are read on the server only and never returned to a caller.
export interface NvidiaRoute { baseUrl: string; headers: Record<string, string> }

export const NVIDIA_DIRECT_URL = 'https://integrate.api.nvidia.com/v1';
export const NVIDIA_CONNECTOR_URL = 'https://connector-gateway.lovable.dev/udc_nvidia_nim/v1';

export function nvidiaRoute(read: (name: string) => string | undefined): NvidiaRoute | null {
  const value = (name: string) => read(name)?.trim() || undefined;
  const directKey = value('NVIDIA_NIM_API_KEY');
  if (directKey) return { baseUrl: NVIDIA_DIRECT_URL, headers: { Authorization: `Bearer ${directKey}` } };
  const gatewayKey = value('LOVABLE_API_KEY'), connectorKey = value('UDC_NVIDIA_NIM_API_KEY');
  if (gatewayKey && connectorKey) return { baseUrl: NVIDIA_CONNECTOR_URL, headers: { Authorization: `Bearer ${gatewayKey}`, 'X-Connection-Api-Key': connectorKey } };
  return null;
}
