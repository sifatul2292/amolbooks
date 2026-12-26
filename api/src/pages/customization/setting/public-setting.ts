// Settings also hold courier, SMS, payment and Meta Ads keys. Visitors get only what the shop reads.
const PUBLIC_FIELDS: Record<string, string[]> = {
  analytics: [
    'analytics.tagManagerId',
    'analytics.facebookPixelId',
    'analytics.IsManageFbPixelByTagManager',
    'analytics.isEnablePixelTestEvent',
    'analytics.facebookPixelTestEventId',
  ],
  googleSearchConsoleToken: ['googleSearchConsoleToken'],
  currency: ['currency'],
  incompleteOrder: ['incompleteOrder'],
};

/** The caller's field list, cut down to the public fields. */
export function publicSettingSelect(select: unknown): string {
  const asked = typeof select === 'string' ? select.split(/\s+/).filter(Boolean) : [];
  const names = asked.filter((name) => name !== '-_id' && name !== '_id');
  const allowed = (names.length ? names : Object.keys(PUBLIC_FIELDS))
    .filter((name) => Object.prototype.hasOwnProperty.call(PUBLIC_FIELDS, name))
    .reduce((fields, name) => fields.concat(PUBLIC_FIELDS[name]), [] as string[]);
  if (!allowed.length) return '_id';
  return allowed.concat(asked.includes('-_id') ? ['-_id'] : []).join(' ');
}
