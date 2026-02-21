#!/usr/bin/env node

import { Command } from 'commander';
import { createLogger } from '@agents/shared/logger';
import { loadConfig } from '@agents/shared/config';
import { z } from 'zod';
import { extractRecipe } from './extractor.js';
import { initStore, saveRecipe, listRecipes, searchRecipes, getRecipe } from './store.js';
import { generateMealPlan } from './planner.js';

const configSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  LOG_LEVEL: z.string().default('info'),
});

const log = createLogger('recipe-extractor');

const program = new Command()
  .name('recipe')
  .description('Extract recipes from URLs and plan meals')
  .version('1.0.0');

program
  .command('extract <url>')
  .description('Extract a recipe from a URL')
  .action(async (url) => {
    loadConfig(configSchema);
    const db = initStore();

    log.info(`Extracting recipe from: ${url}`);
    const recipe = await extractRecipe(url);

    if (!recipe) {
      log.error('Could not extract recipe from this URL');
      process.exit(1);
    }

    saveRecipe(db, recipe);
    log.info(`Saved: ${recipe.title}`);
    console.log(`\n${recipe.title}`);
    console.log(`Servings: ${recipe.servings || 'N/A'}`);
    console.log(`\nIngredients:\n${recipe.ingredients.map((i) => `  - ${i}`).join('\n')}`);
    console.log(`\nSteps:\n${recipe.steps.map((s, i) => `  ${i + 1}. ${s}`).join('\n')}`);
  });

program
  .command('list')
  .description('List all saved recipes')
  .action(() => {
    const db = initStore();
    const recipes = listRecipes(db);
    if (recipes.length === 0) {
      console.log('No recipes saved yet. Use "recipe extract <url>" to add one.');
      return;
    }
    recipes.forEach((r, i) => {
      console.log(`${i + 1}. ${r.title} (${r.source_url})`);
    });
  });

program
  .command('search <ingredient>')
  .description('Search recipes by ingredient')
  .action((ingredient) => {
    const db = initStore();
    const results = searchRecipes(db, ingredient);
    if (results.length === 0) {
      console.log(`No recipes found with "${ingredient}"`);
      return;
    }
    results.forEach((r, i) => {
      console.log(`${i + 1}. ${r.title}`);
    });
  });

program
  .command('plan')
  .description('Generate a weekly meal plan')
  .option('-d, --days <number>', 'Number of days', '7')
  .option('-p, --pantry <items>', 'Comma-separated pantry items')
  .action(async (opts) => {
    loadConfig(configSchema);
    const db = initStore();
    const recipes = listRecipes(db);
    const days = parseInt(opts.days, 10);
    const pantry = opts.pantry ? opts.pantry.split(',').map((i) => i.trim()) : [];

    log.info(`Generating ${days}-day meal plan`);
    const plan = await generateMealPlan(recipes, days, pantry);
    console.log(plan);
  });

program
  .command('show <id>')
  .description('Show a saved recipe by ID')
  .action((id) => {
    const db = initStore();
    const recipe = getRecipe(db, parseInt(id, 10));
    if (!recipe) {
      console.log('Recipe not found');
      return;
    }
    const ingredients = JSON.parse(recipe.ingredients);
    const steps = JSON.parse(recipe.steps);
    console.log(`\n${recipe.title}`);
    console.log(`Source: ${recipe.source_url}`);
    console.log(`\nIngredients:\n${ingredients.map((i) => `  - ${i}`).join('\n')}`);
    console.log(`\nSteps:\n${steps.map((s, i) => `  ${i + 1}. ${s}`).join('\n')}`);
  });

program.parse();
