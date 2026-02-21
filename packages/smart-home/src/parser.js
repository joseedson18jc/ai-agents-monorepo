import { askJSON } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';
import { formatDeviceList } from './devices.js';

const log = createLogger('parser');

export async function parseCommand(command, devices) {
  const deviceList = formatDeviceList(devices);

  const result = await askJSON(
    `You are a smart home controller. Given a natural language command and a list of available devices, determine the Home Assistant API calls to make.

Available devices:
${deviceList}

User command: "${command}"

Return a JSON array of actions. Each action should have:
- "domain": the HA domain (e.g., "light", "switch", "climate")
- "service": the HA service to call (e.g., "turn_on", "turn_off", "set_temperature")
- "entity_id": the full entity_id from the device list
- "data": optional object with service data (e.g., {"brightness": 255} or {"temperature": 72})

If the command doesn't match any device, return an empty array [].

Examples:
- "turn off the living room lights" → [{"domain":"light","service":"turn_off","entity_id":"light.living_room","data":{}}]
- "set thermostat to 68" → [{"domain":"climate","service":"set_temperature","entity_id":"climate.thermostat","data":{"temperature":68}}]`
  );

  log.debug(`Parsed ${result.length} actions from command`);
  return result;
}
