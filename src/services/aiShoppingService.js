import { formatQuantity } from '../utils/unitHelpers';

const GEMINI_KEY_STORAGE = 'dispensa_gemini_api_key';
const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

export function getGeminiApiKey() {
  return localStorage.getItem(GEMINI_KEY_STORAGE) || '';
}

export function saveGeminiApiKey(key) {
  const trimmed = (key || '').trim();
  if (trimmed) {
    localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
  } else {
    localStorage.removeItem(GEMINI_KEY_STORAGE);
  }
  return trimmed;
}

export function removeGeminiApiKey() {
  localStorage.removeItem(GEMINI_KEY_STORAGE);
}

async function callGemini(parts, generationConfig = {}) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('Chiave API Gemini mancante. Inseriscila nelle Impostazioni.');
  }

  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const msg = data?.error?.message || `Errore API Gemini (${response.status})`;
    throw new Error(msg);
  }

  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Nessuna risposta valida ricevuta da Gemini.');
  }
  return text;
}

/**
 * Estrae articoli per la lista della spesa da testo libero e/o immagine usando Gemini.
 */
export async function parseShoppingListWithAI({
  text = '',
  imageBase64 = null,
  imageMimeType = 'image/jpeg',
  categories = [],
  pantryItems = [],
}) {
  if (!text.trim() && !imageBase64) {
    throw new Error('Inserisci un testo o carica un’immagine da analizzare.');
  }

  const categoryNames = categories.map((c) => c.name);
  if (!categoryNames.includes('Altro')) {
    categoryNames.push('Altro');
  }

  const pantrySummary = pantryItems.slice(0, 150).map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    unitType: p.unitType,
  }));

  const prompt = `Sei l'assistente di "Dispensa Smart". Estrai tutti gli articoli da acquistare dal testo o dall'immagine fornita.
Regole:
- Restituisci un array JSON di oggetti.
- "name": nome pulito e leggibile del prodotto in italiano (es. "Latte intero", "Pasta Barilla").
- "quantity": numero intero positivo >= 1. Converti unità come "2 kg" in quantity: 2000, unitType: "g"; "1.5 L" o "1,5 litri" in quantity: 1500, unitType: "ml"; altrimenti usa "unit".
- "unitType": solo uno tra "unit", "g", "ml".
- "category": scegli la categoria più adatta tra queste esistenti: ${JSON.stringify(categoryNames)}. Se nessuna è adatta usa "Altro".
- "pantryItemId": se il prodotto corrisponde chiaramente a uno di quelli già presenti in dispensa (${JSON.stringify(pantrySummary)}), inserisci il suo "id" numerico, altrimenti 0.

Testo utente:
${text.trim() || '(nessun testo, analizza solo l’immagine)'}`;

  const parts = [{ text: prompt }];
  if (imageBase64) {
    parts.push({
      inlineData: {
        mimeType: imageMimeType,
        data: imageBase64,
      },
    });
  }

  const rawJson = await callGemini(parts, {
    temperature: 0.2,
    responseMimeType: 'application/json',
    responseSchema: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          quantity: { type: 'NUMBER' },
          unitType: { type: 'STRING' },
          category: { type: 'STRING' },
          pantryItemId: { type: 'NUMBER' },
        },
        required: ['name', 'quantity', 'unitType', 'category'],
      },
    },
  });

  const parsed = JSON.parse(rawJson);
  if (!Array.isArray(parsed)) {
    throw new Error('Formato risposta AI non valido.');
  }

  const validUnits = new Set(['unit', 'g', 'ml']);
  const validCategories = new Set(categoryNames);
  const pantryIds = new Set(pantryItems.map((p) => p.id));

  return parsed
    .filter((item) => item && typeof item.name === 'string' && item.name.trim())
    .map((item) => ({
      name: item.name.trim(),
      quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
      unitType: validUnits.has(item.unitType) ? item.unitType : 'unit',
      category: validCategories.has(item.category) ? item.category : 'Altro',
      pantryItemId:
        item.pantryItemId && pantryIds.has(Number(item.pantryItemId))
          ? Number(item.pantryItemId)
          : null,
      selected: true,
    }));
}

/**
 * Formatta la lista della spesa attiva usando Gemini per condivisione rapida.
 */
export async function exportShoppingListWithAI({ items = [], mode = 'whatsapp' }) {
  if (!items || items.length === 0) {
    throw new Error('La lista della spesa è vuota.');
  }

  const serialized = items.map((item) => ({
    name: item.name,
    quantity: formatQuantity(item.quantity, item.unitType),
    category: item.category || 'Altro',
  }));

  const styleInstruction =
    mode === 'compact'
      ? 'Crea una checklist compatta e ordinata alfabeticamente per reparto, senza troppe decorazioni, pronta da copiare nelle note.'
      : 'Crea un messaggio pronto per WhatsApp/Telegram ben formattato, raggruppato per reparto del supermercato con una breve intestazione e qualche emoji pertinente per ogni reparto.';

  const prompt = `Sei l'assistente di "Dispensa Smart". Trasforma questa lista della spesa in italiano in un testo pronto da condividere.
${styleInstruction}
Non inventare articoli non presenti e mantieni esattamente le quantità indicate.

Articoli:
${JSON.stringify(serialized)}`;

  const result = await callGemini([{ text: prompt }], {
    temperature: 0.4,
  });

  return result.trim();
}
