import { askWithSystem } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('meal-planner');

const SYSTEM_PROMPT = `You are a meal planning assistant. Create practical, balanced meal plans based on available recipes and pantry items.

Guidelines:
- Include breakfast, lunch, and dinner for each day
- Reuse ingredients across meals to minimize waste
- Note any additional items needed beyond the pantry
- Format as a clear, readable Markdown schedule
- If few recipes are available, suggest simple complementary meals`;

export async function generateMealPlan(recipes, days = 7, pantryItems = []) {
  const recipeList = recipes.length > 0
    ? recipes.map((r) => `- ${r.title}`).join('\n')
    : 'No saved recipes yet.';

  const pantry = pantryItems.length > 0
    ? `Available pantry items: ${pantryItems.join(', ')}`
    : 'No pantry items specified.';

  log.info(`Planning ${days} days with ${recipes.length} recipes`);

  return askWithSystem(
    SYSTEM_PROMPT,
    `Create a ${days}-day meal plan.

Saved recipes:\n${recipeList}

${pantry}

Generate the meal plan in Markdown format.`
  );
}
