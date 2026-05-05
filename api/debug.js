const https = require('https');

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
};

function callClaude(apiKey, messages) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1000,
      system: 'You are a Supabase RLS expert. Respond only in valid JSON with no markdown.',
      messages,
    });

    const req = https.request(
      {
        hostname: 'api.anthropic.com',
        path: '/v1/messages',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(new Error('Failed to parse Claude response'));
          }
        });
      }
    );

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    return res.end();
  }

  if (req.method !== 'POST') {
    res.writeHead(405, CORS_HEADERS);
    return res.end(JSON.stringify({ error: 'Method not allowed' }));
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.writeHead(500, CORS_HEADERS);
    return res.end(JSON.stringify({ error: 'ANTHROPIC_API_KEY not configured' }));
  }

  const { policy, query, role, context } = req.body || {};

  if (!policy || !query) {
    res.writeHead(400, CORS_HEADERS);
    return res.end(JSON.stringify({ error: 'policy and query are required' }));
  }

  const prompt = `Debug this Supabase RLS policy issue and respond ONLY with a JSON object matching this exact shape:
{
  "explanation": "plain English explanation of the problem",
  "root_cause": "the specific technical root cause",
  "fixed_policy": "the corrected SQL CREATE POLICY statement",
  "changes": ["change 1", "change 2"],
  "tests": ["SELECT ...", "INSERT ..."],
  "confidence": "high" | "medium" | "low"
}

RLS Policy:
${policy}

Failing Query:
${query}

Role: ${role || 'authenticated'}
${context ? `Additional Context:\n${context}` : ''}`;

  try {
    const claudeRes = await callClaude(apiKey, [{ role: 'user', content: prompt }]);

    if (claudeRes.error) {
      res.writeHead(502, CORS_HEADERS);
      return res.end(JSON.stringify({ error: claudeRes.error.message || 'Claude API error' }));
    }

    const text = claudeRes.content?.[0]?.text || '';

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      const match = text.match(/\{[\s\S]*\}/);
      if (match) {
        parsed = JSON.parse(match[0]);
      } else {
        throw new Error('Could not extract JSON from response');
      }
    }

    res.writeHead(200, CORS_HEADERS);
    res.end(JSON.stringify(parsed));
  } catch (err) {
    res.writeHead(500, CORS_HEADERS);
    res.end(JSON.stringify({ error: err.message || 'Internal server error' }));
  }
};
