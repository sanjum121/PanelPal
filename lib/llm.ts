import Zod from 'zod'

interface LLMOptions {
  system: string
  messages: { role: 'user' | 'assistant'; content: string }[]
  jsonSchema?: Zod.ZodTypeAny
  temperature?: number
}

export async function callLLM({ system, messages, jsonSchema, temperature = 0.7 }: LLMOptions): Promise<any> {
  const apiKey = process.env.LLM_API_KEY
  const model = process.env.LLM_MODEL || 'anthropic/claude-3-haiku'
  const fallbackModel = process.env.LLM_FALLBACK_MODEL || 'openai/gpt-3.5-turbo'

  if (!apiKey) {
    throw new Error('LLM_API_KEY is not configured in environment variables.')
  }

  // OpenRouter or compatible provider endpoint
  const endpoint = 'https://openrouter.ai/api/v1/chat/completions'

  const formattedMessages = [
    { role: 'system', content: system },
    ...messages
  ]

  let response = await fetchWithRetry(endpoint, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://fyp-practicer.local',
      'X-Title': 'FYP Defender'
    },
    body: JSON.stringify({
      model,
      messages: formattedMessages,
      temperature,
      response_format: jsonSchema ? { type: 'json_object' } : undefined
    })
  }, 2, 10000)

  if (!response.ok && fallbackModel && fallbackModel !== model) {
    console.warn(`Primary model ${model} failed, trying fallback model ${fallbackModel}`)
    response = await fetchWithRetry(endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://fyp-practicer.local',
        'X-Title': 'FYP Defender'
      },
      body: JSON.stringify({
        model: fallbackModel,
        messages: formattedMessages,
        temperature,
        response_format: jsonSchema ? { type: 'json_object' } : undefined
      })
    }, 1, 10000)
  }

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`LLM API error: ${response.status} - ${errorText}`)
  }

  const data = await response.json()
  const content = data.choices?.[0]?.message?.content

  if (!content) {
    throw new Error('Empty response from LLM provider')
  }

  if (jsonSchema) {
    try {
      const parsedJson = JSON.parse(content)
      return jsonSchema.parse(parsedJson)
    } catch (err: any) {
      // Retry once if JSON parse or validation fails
      console.warn('JSON parsing or Zod validation failed, retrying once...', err.message)
      const retryResponse = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [
            ...formattedMessages,
            { role: 'assistant', content },
            { role: 'user', content: 'Your previous response was not valid JSON matching the requested schema. Please output strictly valid JSON conforming to the schema.' }
          ],
          temperature: 0.1,
          response_format: { type: 'json_object' }
        })
      })

      if (!retryResponse.ok) {
        throw new Error('Failed to get valid JSON from LLM on retry.')
      }

      const retryData = await retryResponse.json()
      const retryContent = retryData.choices?.[0]?.message?.content
      const parsedRetry = JSON.parse(retryContent)
      return jsonSchema.parse(parsedRetry)
    }
  }

  return content
}

async function fetchWithRetry(url: string, options: RequestInit, retries = 2, timeoutMs = 15000): Promise<Response> {
  for (let i = 0; i <= retries; i++) {
    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

      const res = await fetch(url, {
        ...options,
        signal: controller.signal
      })

      clearTimeout(timeoutId)

      if (res.ok || i === retries) {
        return res
      }
    } catch (err: any) {
      if (i === retries) throw err
    }
    // Exponential backoff
    await new Promise(resolve => setTimeout(resolve, Math.pow(2, i) * 1000))
  }
  throw new Error('Max retries reached for LLM request')
}
