// Optional AI agent: turns the model result into a simple patient report (Gemini free API)
export async function generateReport(result) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const prompt = `You are an assistant in an eye clinic app. A deep learning model analysed a patient's fundus (retina) image.
Result: ${result.prediction} (confidence ${(result.confidence * 100).toFixed(1)}%).
All probabilities: ${JSON.stringify(result.probabilities)}.
Write a short, calm report for the patient in simple Arabic (Egyptian-friendly), under 120 words:
1) what the result means in plain words, 2) general advice, 3) a clear note that this is NOT a final diagnosis and they must see an ophthalmologist.
Do not prescribe medication.`;
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      }
    );
    const data = await r.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || null;
  } catch (e) {
    console.error('Report generation failed:', e.message);
    return null;
  }
}
