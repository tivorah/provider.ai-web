/** One display name per advertising channel, whatever spelling a job or candidate record carries ("seek", "SEEK", "careers"…). */
const names: Record<string, string> = {
  seek: "SEEK", indeed: "Indeed", linkedin: "LinkedIn",
  careers: "Provider careers page", direct: "Provider careers page", referral: "Provider careers page",
  "provider careers page": "Provider careers page", "vivaworkbench job board": "VivaWorkbench job board", "provider.ai job board": "VivaWorkbench job board", "supracare job board": "VivaWorkbench job board",
};
export const channelName = (value: string) => names[value.trim().toLowerCase()] ?? value.trim();
export const uniqueChannels = (values: string[]) => Array.from(new Set(values.map(channelName)));
