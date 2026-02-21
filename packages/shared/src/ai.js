import Anthropic from '@anthropic-ai/sdk';

let client = null;

function getClient() {
  if (!client) {
    client = new Anthropic();
  }
  return client;
}

export async function ask(prompt, { model = 'claude-sonnet-4-20250514', maxTokens = 4096 } = {}) {
  const response = await getClient().messages.create({
    model,
    max_tokens: maxTokens,
    messages: [{ role: 'user', content: prompt }],
  });
  return response.content[0].text;
}

export async function askWithSystem(system, prompt, { model = 'claude-sonnet-4-20250514', maxTokens = 4096 } = {}) {
  const response = await getClient().messages.create({
    model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: prompt }],
  });
  return response.content[0].text;
}

export async function summarize(text, { maxLength = 500 } = {}) {
  return ask(
    `Summarize the following text in ${maxLength} characters or less. Return only the summary, no preamble.\n\n${text}`
  );
}

export async function askJSON(prompt, { model = 'claude-sonnet-4-20250514', maxTokens = 4096 } = {}) {
  const response = await ask(
    `${prompt}\n\nRespond with valid JSON only. No markdown, no code fences, no explanation.`,
    { model, maxTokens }
  );
  return JSON.parse(response);
}
