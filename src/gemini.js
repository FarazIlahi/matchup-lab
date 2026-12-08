function validateAnalysis(analysis) {
  const validWinners = ["Team A", "Team B", "Even"];
  const validAdvantages = ["slight", "moderate", "strong"];

  if (!analysis || typeof analysis !== "object") {
    throw new Error("Gemini returned an invalid response.");
  }

  if (!validWinners.includes(analysis.predictedWinner)) {
    throw new Error("Gemini did not return a valid predicted winner.");
  }

  if (!validAdvantages.includes(analysis.advantage)) {
    throw new Error("Gemini did not return a valid advantage level.");
  }

  if (typeof analysis.summary !== "string" || !Array.isArray(analysis.keyFactors)) {
    throw new Error("Gemini's response is missing its summary or key factors.");
  }

  if (!Array.isArray(analysis.teamAWinConditions) || !Array.isArray(analysis.teamBWinConditions)) {
    throw new Error("Gemini's response is missing the team win conditions.");
  }

  return {
    predictedWinner: analysis.predictedWinner,
    advantage: analysis.advantage,
    summary: analysis.summary.slice(0, 700),
    keyFactors: analysis.keyFactors.filter((item) => typeof item === "string").slice(0, 4),
    teamAWinConditions: analysis.teamAWinConditions.filter((item) => typeof item === "string").slice(0, 3),
    teamBWinConditions: analysis.teamBWinConditions.filter((item) => typeof item === "string").slice(0, 3)
  };
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function sendGeminiRequest(url, body) {
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(40000),
        body: JSON.stringify(body)
      });
    } catch (error) {
      if (attempt < maxAttempts) {
        await wait(800);
        continue;
      }

      const timedOut = error.name === "TimeoutError" || error.name === "AbortError";
      const requestError = new Error(timedOut
        ? "Gemini did not respond within 40 seconds. The app retried once; you can try again."
        : "The app could not reach Gemini after retrying. Check your internet connection and try again.");
      requestError.statusCode = timedOut ? 504 : 502;
      throw requestError;
    }

    const canRetry = response.status === 429 || response.status >= 500;
    if (canRetry && attempt < maxAttempts) {
      const retryAfter = Number(response.headers.get("retry-after"));
      await wait(Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 5000)
        : 800);
      continue;
    }

    return response;
  }

  throw new Error("Gemini could not complete the request. Try again.");
}

async function createGeminiAnalysis(matchup) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;

  if (!apiKey || !model) {
    const error = new Error("Gemini is not configured yet. Add GEMINI_API_KEY and GEMINI_MODEL to .env.");
    error.statusCode = 503;
    throw error;
  }

  const matchupDetails = {
    map: matchup.map,
    teamA: matchup.teamA,
    teamB: matchup.teamB
  };

  const prompt = `Analyze this hypothetical Valorant matchup using only the supplied information. Do not invent match statistics, player history, current patch details, or guaranteed outcomes. If the details do not clearly favor a team, choose Even. Keep the summary to 2 short sentences, give up to 3 concise key factors, and up to 2 practical win conditions per team. Return only JSON matching the requested fields.\n\nMatchup:\n${JSON.stringify(matchupDetails)}`;

  const responseSchema = {
    type: "OBJECT",
    properties: {
      predictedWinner: { type: "STRING", enum: ["Team A", "Team B", "Even"] },
      advantage: { type: "STRING", enum: ["slight", "moderate", "strong"] },
      summary: { type: "STRING" },
      keyFactors: { type: "ARRAY", items: { type: "STRING" } },
      teamAWinConditions: { type: "ARRAY", items: { type: "STRING" } },
      teamBWinConditions: { type: "ARRAY", items: { type: "STRING" } }
    },
    required: [
      "predictedWinner",
      "advantage",
      "summary",
      "keyFactors",
      "teamAWinConditions",
      "teamBWinConditions"
    ]
  };

  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.6-flash";
  const models = [...new Set([model, fallbackModel])];
  let response;
  let responseModel = model;

  for (const [index, candidateModel] of models.entries()) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const generationConfig = {
      responseMimeType: "application/json",
      responseSchema,
      temperature: 0.4
    };

    // Keep reasoning low for this small comparison to reduce wait time.
    if (candidateModel.startsWith("gemini-3.")) {
      generationConfig.thinkingConfig = { thinkingLevel: "LOW" };
    }

    try {
      response = await sendGeminiRequest(url, {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig
      });
    } catch (error) {
      const hasFallback = index < models.length - 1;
      if (hasFallback && error.statusCode === 504) {
        console.warn(`Gemini model ${candidateModel} timed out. Trying fallback model ${models[index + 1]}.`);
        continue;
      }
      throw error;
    }

    const hasFallback = index < models.length - 1;
    if (hasFallback && response.status === 503) {
      console.warn(`Gemini model ${candidateModel} is overloaded. Trying fallback model ${models[index + 1]}.`);
      continue;
    }

    responseModel = candidateModel;
    break;
  }

  if (responseModel !== model && response?.ok) {
    console.info(`Gemini analysis completed with fallback model ${responseModel}.`);
  }

  let responseBody;
  try {
    responseBody = await response.json();
  } catch {
    throw new Error("Gemini returned a response the app could not read. Try again in a moment.");
  }

  if (!response.ok) {
    const detail = responseBody?.error?.message || "No explanation was included by the Gemini API.";
    console.error(`Gemini API request failed (${response.status}): ${detail}`);
    let friendlyMessage = `Gemini API error (${response.status}): ${detail}`;

    if (response.status === 401 || response.status === 403) {
      friendlyMessage = "Gemini rejected the API key. Check that GEMINI_API_KEY is valid and enabled.";
    } else if (response.status === 404) {
      friendlyMessage = `Gemini could not find the model "${responseModel}". Check the model name in .env.`;
    } else if (response.status === 429) {
      friendlyMessage = "Gemini is rate-limiting requests or the API quota is exhausted. Wait a minute, then try again.";
    } else if (response.status >= 500) {
      friendlyMessage = responseModel !== model
        ? "Gemini's primary and backup models are temporarily unavailable. Wait a few minutes, then try again."
        : "Gemini is temporarily unavailable. The app retried once; please try again shortly.";
    }

    const error = new Error(friendlyMessage);
    error.statusCode = response.status === 429 ? 429 : response.status >= 500 ? 503 : 502;
    throw error;
  }

  const responseText = responseBody.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!responseText) {
    const finishReason = responseBody.candidates?.[0]?.finishReason;
    const error = new Error(finishReason
      ? `Gemini stopped before returning the analysis (${finishReason}). Try again.`
      : "Gemini returned an empty analysis. Try again.");
    error.statusCode = 502;
    throw error;
  }

  try {
    return validateAnalysis(JSON.parse(responseText));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error("Gemini returned an analysis that was not valid JSON. Try again.");
    }
    throw error;
  }
}

module.exports = { createGeminiAnalysis };
