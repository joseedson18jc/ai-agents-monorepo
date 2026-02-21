import { getAllStates } from './homeassistant.js';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('devices');

let deviceCache = null;

export async function getDevices(config) {
  if (deviceCache) return deviceCache;

  const states = await getAllStates(config);

  // Filter to controllable device domains
  const controllableDomains = [
    'light', 'switch', 'climate', 'cover', 'fan', 'lock',
    'media_player', 'scene', 'script', 'automation', 'vacuum',
  ];

  deviceCache = states.filter((entity) => {
    const domain = entity.entity_id.split('.')[0];
    return controllableDomains.includes(domain);
  });

  log.info(`Found ${deviceCache.length} controllable devices`);
  return deviceCache;
}

export async function getStates(config) {
  return getAllStates(config);
}

export function formatDeviceList(devices) {
  return devices
    .map((d) => `${d.entity_id} (${d.attributes?.friendly_name || 'unnamed'}) [${d.state}]`)
    .join('\n');
}
