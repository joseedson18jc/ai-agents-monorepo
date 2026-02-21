import { resolve } from 'path';
import { openDb, createTable, insert, query, queryOne } from '@agents/shared/db';

const DB_PATH = resolve('data', 'recipes.sqlite');

export function initStore() {
  const db = openDb(DB_PATH);
  createTable(db, 'recipes', {
    id: 'INTEGER PRIMARY KEY AUTOINCREMENT',
    title: 'TEXT NOT NULL',
    ingredients: 'TEXT NOT NULL',
    steps: 'TEXT NOT NULL',
    servings: 'TEXT',
    prep_time: 'TEXT',
    cook_time: 'TEXT',
    source_url: 'TEXT',
    created_at: "TEXT DEFAULT (datetime('now'))",
  });
  return db;
}

export function saveRecipe(db, recipe) {
  return insert(db, 'recipes', {
    title: recipe.title,
    ingredients: JSON.stringify(recipe.ingredients),
    steps: JSON.stringify(recipe.steps),
    servings: recipe.servings,
    prep_time: recipe.prepTime || null,
    cook_time: recipe.cookTime || null,
    source_url: recipe.sourceUrl,
  });
}

export function listRecipes(db) {
  return query(db, 'SELECT id, title, source_url, created_at FROM recipes ORDER BY created_at DESC');
}

export function getRecipe(db, id) {
  return queryOne(db, 'SELECT * FROM recipes WHERE id = ?', [id]);
}

export function searchRecipes(db, ingredient) {
  return query(db, 'SELECT id, title FROM recipes WHERE ingredients LIKE ?', [`%${ingredient}%`]);
}
