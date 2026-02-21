import { createLogger } from '@agents/shared/logger';
import { addTask, updateTask, getTask } from './queue.js';
import { research } from './agents/researcher.js';
import { write } from './agents/writer.js';
import { edit } from './agents/editor.js';
import { optimizeSEO } from './agents/seo.js';

const log = createLogger('coordinator');

const PIPELINE_STAGES = ['research', 'write', 'edit', 'seo'];

export class Coordinator {
  constructor(db) {
    this.db = db;
  }

  async createTask(topic, type, audience) {
    const taskId = addTask(this.db, {
      topic,
      content_type: type,
      audience,
      stage: 'pending',
    });
    log.info(`Created task ${taskId}: "${topic}" (${type})`);
    return taskId;
  }

  async runPipeline(taskId) {
    const task = getTask(this.db, taskId);
    if (!task) throw new Error(`Task ${taskId} not found`);

    let context = {
      topic: task.topic,
      type: task.content_type,
      audience: task.audience,
    };

    for (const stage of PIPELINE_STAGES) {
      log.info(`[${stage}] Starting...`);
      updateTask(this.db, taskId, { stage });

      try {
        context = await this.runStage(stage, context);
        log.info(`[${stage}] Complete`);
      } catch (err) {
        log.error(`[${stage}] Failed: ${err.message}`);
        updateTask(this.db, taskId, { stage: 'failed', error: err.message });
        throw err;
      }
    }

    updateTask(this.db, taskId, { stage: 'completed', result: JSON.stringify(context) });
    return context;
  }

  async runStage(stage, context) {
    switch (stage) {
      case 'research': {
        const researchData = await research(context.topic);
        return { ...context, research: researchData };
      }
      case 'write': {
        const draft = await write(context.research, context.type);
        return { ...context, draft };
      }
      case 'edit': {
        const content = await edit(context.draft, context.audience);
        return { ...context, content };
      }
      case 'seo': {
        const seo = await optimizeSEO(context.content);
        return { ...context, seo };
      }
      default:
        throw new Error(`Unknown stage: ${stage}`);
    }
  }
}
