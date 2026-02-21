import axios from 'axios';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('homeassistant');

function apiClient(config) {
  return axios.create({
    baseURL: config.HOME_ASSISTANT_URL,
    headers: {
      Authorization: `Bearer ${config.HOME_ASSISTANT_TOKEN}`,
      'Content-Type': 'application/json',
    },
    timeout: 10000,
  });
}

export async function getAllStates(config) {
  const client = apiClient(config);
  const { data } = await client.get('/api/states');
  return data;
}

export async function getState(config, entityId) {
  const client = apiClient(config);
  const { data } = await client.get(`/api/states/${entityId}`);
  return data;
}

export async function callService(config, domain, service, entityId, data = {}) {
  const client = apiClient(config);
  log.debug(`Calling ${domain}/${service} on ${entityId}`);

  const { data: result } = await client.post(`/api/services/${domain}/${service}`, {
    entity_id: entityId,
    ...data,
  });

  return result;
}

export async function checkConnection(config) {
  try {
    const client = apiClient(config);
    const { data } = await client.get('/api/');
    return { connected: true, message: data.message };
  } catch (err) {
    return { connected: false, message: err.message };
  }
}
