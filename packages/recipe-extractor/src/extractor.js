import axios from 'axios';
import * as cheerio from 'cheerio';
import { askJSON } from '@agents/shared/ai';
import { sanitizeHtml } from '@agents/shared/utils';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('recipe-extractor');

export async function extractRecipe(url) {
  const { data: html } = await axios.get(url, {
    headers: { 'User-Agent': 'RecipeExtractor/1.0' },
    timeout: 15000,
  });

  const $ = cheerio.load(html);

  // Try JSON-LD structured data first (most recipe sites use this)
  const jsonLd = extractJsonLd($);
  if (jsonLd) {
    log.info('Extracted via JSON-LD structured data');
    return { ...jsonLd, sourceUrl: url };
  }

  // Fall back to AI extraction from page text
  log.info('No JSON-LD found, falling back to AI extraction');
  const pageText = sanitizeHtml($.html()).slice(0, 5000);
  return extractWithAI(pageText, url);
}

function extractJsonLd($) {
  const scripts = $('script[type="application/ld+json"]');
  for (let i = 0; i < scripts.length; i++) {
    try {
      let data = JSON.parse($(scripts[i]).html());

      // Handle @graph wrapper
      if (data['@graph']) {
        data = data['@graph'].find((item) => item['@type'] === 'Recipe');
        if (!data) continue;
      }

      // Handle array wrapper
      if (Array.isArray(data)) {
        data = data.find((item) => item['@type'] === 'Recipe');
        if (!data) continue;
      }

      if (data['@type'] !== 'Recipe') continue;

      return {
        title: data.name || 'Untitled Recipe',
        ingredients: normalizeIngredients(data.recipeIngredient || []),
        steps: normalizeSteps(data.recipeInstructions || []),
        servings: data.recipeYield?.toString() || null,
        prepTime: data.prepTime || null,
        cookTime: data.cookTime || null,
      };
    } catch {
      continue;
    }
  }
  return null;
}

function normalizeIngredients(ingredients) {
  return ingredients.map((i) => (typeof i === 'string' ? i.trim() : i.text || String(i)));
}

function normalizeSteps(instructions) {
  if (!Array.isArray(instructions)) return [String(instructions)];
  return instructions.map((step) => {
    if (typeof step === 'string') return step.trim();
    if (step.text) return step.text.trim();
    if (step['@type'] === 'HowToStep') return step.text?.trim() || '';
    if (step['@type'] === 'HowToSection') {
      return (step.itemListElement || []).map((s) => s.text?.trim()).filter(Boolean);
    }
    return String(step);
  }).flat().filter(Boolean);
}

async function extractWithAI(pageText, url) {
  const recipe = await askJSON(
    `Extract the recipe from this webpage text. Return a JSON object with these fields:
- title (string)
- ingredients (array of strings)
- steps (array of strings)
- servings (string or null)

Webpage text:
${pageText}`
  );

  return {
    title: recipe.title || 'Untitled Recipe',
    ingredients: recipe.ingredients || [],
    steps: recipe.steps || [],
    servings: recipe.servings || null,
    sourceUrl: url,
  };
}
