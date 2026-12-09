// AI agent (Gemini free API): turns the model result into a short, simple patient report.
// Only runs when GEMINI_API_KEY is set. GEMINI_MODEL is optional; otherwise the newest "flash" model is used.
const BASE = 'https://generativelanguage.googleapis.com/v1beta';
let cachedModel = null;

async function pickModel(key) {
  if (process.env.GEMINI_MODEL) return process.env.GEMINI_MODEL;
  if (cachedModel) return cachedModel;
  const r = await fetch(`${BASE}/models?pageSize=200&key=${key}`, { signal: AbortSignal.timeout(8000) });
  const { models = [] } = await r.json();
  const ok = models
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace('models/', ''))
    .filter((n) => /flash/.test(n) && !/(lite|image|tts|audio|live|exp|preview|thinking|embed)/.test(n));
  cachedModel = ok.find((n) => n.endsWith('flash-latest')) || ok.sort().reverse()[0] || 'gemini-flash-latest';
  return cachedModel;
}

const NAMES = { cataract: 'Cataract', diabetic_retinopathy: 'Diabetic Retinopathy', glaucoma: 'Glaucoma', normal: 'Normal (no disease detected)' };

export async function generateReport(result) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const prompt = `You are a careful assistant in an eye clinic web app. A deep learning model (VGG19) analysed a patient's retinal fundus image.
Preliminary result: ${NAMES[result.prediction] || result.prediction} (confidence ${(result.confidence * 100).toFixed(1)}%).
All probabilities: ${JSON.stringify(result.probabilities)}.
Write a short, calm report for the patient, in simple Arabic that an Egyptian patient understands, under 120 words, as 3 short paragraphs:
1) what this preliminary result means in plain words,
2) general, safe advice (no medication names, no doses),
3) a clear reminder that this is NOT a final diagnosis and an ophthalmologist will review it.
Plain text only, no markdown.`;
  try {
    const model = await pickModel(key);
    const r = await fetch(`${BASE}/models/${model}:generateContent?key=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      signal: AbortSignal.timeout(25000),
    });
    const data = await r.json();
    if (!r.ok) console.error('Gemini error:', data.error?.message);
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim() || null;
  } catch (e) {
    console.error('Report generation failed:', e.message);
    return null;
  }
}
