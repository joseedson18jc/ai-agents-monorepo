#!/usr/bin/env node

import { Command } from 'commander';
import { createReadStream } from 'fs';
import { createInterface } from 'readline';
import { createLogger } from '@agents/shared/logger';
import { loadConfig } from '@agents/shared/config';
import { z } from 'zod';
import { getDevices, getStates } from './devices.js';
import { parseCommand } from './parser.js';
import { callService, getState } from './homeassistant.js';

const configSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  HOME_ASSISTANT_URL: z.string().url(),
  HOME_ASSISTANT_TOKEN: z.string().min(1),
  LOG_LEVEL: z.string().default('info'),
});

const log = createLogger('smart-home');

const program = new Command()
  .name('smarthome')
  .description('Natural language smart home control via Home Assistant')
  .version('1.0.0');

program
  .command('devices')
  .description('List all available devices')
  .option('-t, --type <type>', 'Filter by domain (light, switch, climate, etc.)')
  .action(async (opts) => {
    const config = loadConfig(configSchema);
    const devices = await getDevices(config);

    const filtered = opts.type
      ? devices.filter((d) => d.entity_id.startsWith(opts.type + '.'))
      : devices;

    filtered.forEach((d) => {
      console.log(`  ${d.entity_id}: ${d.attributes?.friendly_name || 'unnamed'} [${d.state}]`);
    });
    console.log(`\n${filtered.length} devices found`);
  });

program
  .command('status <entityId>')
  .description('Get the current status of a device')
  .action(async (entityId) => {
    const config = loadConfig(configSchema);
    const state = await getState(config, entityId);
    console.log(`${state.attributes?.friendly_name || entityId}: ${state.state}`);
    if (state.attributes) {
      const attrs = { ...state.attributes };
      delete attrs.friendly_name;
      if (Object.keys(attrs).length > 0) {
        console.log('Attributes:', JSON.stringify(attrs, null, 2));
      }
    }
  });

program
  .command('run <command...>')
  .description('Execute a natural language command')
  .action(async (commandWords) => {
    const config = loadConfig(configSchema);
    const command = commandWords.join(' ');

    log.info(`Processing: "${command}"`);

    const devices = await getDevices(config);
    const actions = await parseCommand(command, devices);

    if (actions.length === 0) {
      console.log('Could not determine any actions from that command.');
      return;
    }

    console.log('\nPlanned actions:');
    actions.forEach((a, i) => {
      console.log(`  ${i + 1}. ${a.service} → ${a.entity_id} ${a.data ? JSON.stringify(a.data) : ''}`);
    });

    // Execute actions
    for (const action of actions) {
      try {
        await callService(config, action.domain, action.service, action.entity_id, action.data);
        log.info(`Executed: ${action.service} on ${action.entity_id}`);
      } catch (err) {
        log.error(`Failed: ${action.service} on ${action.entity_id}: ${err.message}`);
      }
    }
  });

program
  .command('repl')
  .description('Interactive natural language control')
  .action(async () => {
    const config = loadConfig(configSchema);
    const devices = await getDevices(config);

    console.log(`Connected to Home Assistant. ${devices.length} devices available.`);
    console.log('Type commands in natural language. Type "quit" to exit.\n');

    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const prompt = () => rl.question('> ', async (input) => {
      if (input.toLowerCase() === 'quit') {
        rl.close();
        return;
      }

      try {
        const actions = await parseCommand(input, devices);
        if (actions.length === 0) {
          console.log('Could not determine actions.');
        } else {
          for (const action of actions) {
            await callService(config, action.domain, action.service, action.entity_id, action.data);
            console.log(`  Done: ${action.service} → ${action.entity_id}`);
          }
        }
      } catch (err) {
        console.log(`Error: ${err.message}`);
      }
      prompt();
    });
    prompt();
  });

program.parse();
