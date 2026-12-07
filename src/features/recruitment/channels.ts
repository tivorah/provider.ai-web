/** One display name per advertising channel, whatever spelling a job or candidate record carries ("seek", "SEEK", "careers"…). */
const names: Record<string, string> = {
  seek: "SEEK", indeed: "Indeed", linkedin: "LinkedIn",
  careers: "Careers page", direct: "Careers page", referral: "Careers page",
  "careers page": "Careers page", "provider careers page": "Careers page", "vivaworkbench job board": "VivaWorkbench job board", "provider.ai job board": "VivaWorkbench job board", "supracare job board": "VivaWorkbench job board",
};
export const channelName = (value: string) => names[value.trim().toLowerCase()] ?? value.trim();
export const uniqueChannels = (values: string[]) => Array.from(new Set(values.map(channelName)));
